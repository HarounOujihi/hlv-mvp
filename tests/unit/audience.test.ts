import { produce } from "immer";
import { describe, expect, it } from "vitest";
import { buildSeed } from "@/data/seed";
import { rolesOf } from "@/domain/permissions";
import { canSee, canTarget, inAudience, recipients } from "@/domain/rules/audience";
import type { Announcement, Audience, DB, User } from "@/domain/types";
import { publishInDraft } from "@/features/comms/publish";

const db: DB = buildSeed();
const NOW = Date.parse("2027-01-15T09:30:00+01:00");

function account(code: string): User {
  const u = Object.values(db.users).find((x) => x.testAccountCode === code);
  if (!u) throw new Error(`missing test account ${code}`);
  return u;
}

function ann(audience: Audience, over: Partial<Announcement> = {}): Announcement {
  return {
    id: "ann_test",
    title: { fr: "Test" },
    body: { fr: "Corps" },
    category: "info",
    priority: "normal",
    pinned: false,
    audience,
    authorId: account("A1").id,
    siteId: audience.sites === "all" ? null : (audience.sites[0] ?? null),
    status: "published",
    publishedAt: "2027-01-15T08:00:00.000Z",
    requireAck: false,
    reads: {},
    acks: {},
    reactions: {},
    createdAt: "2027-01-15T08:00:00.000Z",
    ...over,
  };
}

const HM_ONLY: Audience = { sites: ["site_hm"], roles: "all" };

describe("audience resolution", () => {
  it("site filter: Hammamet manager is in, Sousse manager is out", () => {
    expect(inAudience(db, account("A3"), HM_ONLY)).toBe(true);
    expect(inAudience(db, account("A4"), HM_ONLY)).toBe(false);
    const ids = recipients(db, HM_ONLY).map((u) => u.id);
    expect(ids).toContain(account("A3").id);
    expect(ids).not.toContain(account("A4").id);
  });

  it("excludes disabled accounts even when everything is targeted", () => {
    const all = recipients(db, { sites: "all", roles: "all" });
    expect(all.every((u) => u.active)).toBe(true);
    expect(all.map((u) => u.id)).not.toContain(account("A16").id);
    expect(all).toHaveLength(Object.values(db.users).filter((u) => u.active).length);
  });

  it("role filter keeps only holders of the roles (learners and trainers)", () => {
    const list = recipients(db, { sites: "all", roles: ["learner", "trainer"] });
    expect(list.length).toBeGreaterThan(0);
    expect(list.every((u) => rolesOf(u).some((r) => r === "learner" || r === "trainer"))).toBe(true);
    const ids = list.map((u) => u.id);
    expect(ids).toEqual(expect.arrayContaining([account("A10").id, account("A13").id]));
    expect(ids).not.toContain(account("A12").id);
  });

  it("trainers reach a site through their trainer sites", () => {
    const trainer = account("A10");
    const trn = trainer.trainerId ? db.trainers[trainer.trainerId] : undefined;
    const site = trn?.siteIds[0];
    expect(site).toBeDefined();
    expect(inAudience(db, trainer, { sites: [site ?? ""], roles: ["trainer"] })).toBe(true);
  });

  it("department filter keeps only employees of those departments", () => {
    const list = recipients(db, { sites: "all", roles: "all", departmentKinds: ["restauration"] });
    expect(list.length).toBeGreaterThan(0);
    for (const u of list) {
      const emp = u.employeeId ? db.employees[u.employeeId] : undefined;
      expect(emp && db.departments[emp.departmentId]?.kind).toBe("restauration");
    }
  });
});

describe("publisher scope guard", () => {
  it("all-sites publishers may target the whole group", () => {
    expect(canTarget(account("A1"), { sites: "all", roles: "all" })).toBe(true);
    expect(canTarget(account("A2"), { sites: ["site_ss"], roles: ["employee"] })).toBe(true);
  });

  it("site-scoped publishers only target their own sites", () => {
    expect(canTarget(account("A3"), HM_ONLY)).toBe(true);
    expect(canTarget(account("A3"), { sites: ["site_ss"], roles: "all" })).toBe(false);
    expect(canTarget(account("A3"), { sites: ["site_hm", "site_ss"], roles: "all" })).toBe(false);
    expect(canTarget(account("A3"), { sites: "all", roles: "all" })).toBe(false);
    expect(canTarget(account("A3"), { sites: [], roles: "all" })).toBe(false);
  });

  it("non-publishers cannot target anything", () => {
    expect(canTarget(account("A12"), HM_ONLY)).toBe(false);
    expect(canTarget(account("A13"), HM_ONLY)).toBe(false);
  });
});

describe("feed visibility", () => {
  it("a live HM-only post is visible to HM accounts and hidden from Sousse ones", () => {
    const a = ann(HM_ONLY);
    expect(canSee(db, account("A3"), a, NOW)).toBe(true);
    expect(canSee(db, account("A4"), a, NOW)).toBe(false);
  });

  it("drafts, scheduled and expired posts are only visible to their managers", () => {
    const member = recipients(db, HM_ONLY).find((u) => !canTarget(u, HM_ONLY));
    expect(member).toBeDefined();
    for (const a of [ann(HM_ONLY, { status: "draft", publishedAt: undefined }), ann(HM_ONLY, { status: "scheduled" }), ann(HM_ONLY, { expiresAt: "2027-01-14T10:00:00.000Z" })]) {
      expect(canSee(db, account("A1"), a, NOW)).toBe(true);
      expect(canSee(db, account("A3"), a, NOW)).toBe(true); // publisher in scope
      if (member) expect(canSee(db, member, a, NOW)).toBe(false);
    }
  });

  it("the author always sees their own post", () => {
    const a = ann({ sites: ["site_ss"], roles: ["learner"] }, { authorId: account("A4").id, status: "draft" });
    expect(canSee(db, account("A4"), a, NOW)).toBe(true);
  });
});

describe("publish fan-out", () => {
  it("creates exactly one notification per recipient, author excluded", () => {
    const a = ann(HM_ONLY, { status: "draft", publishedAt: undefined });
    const expected = recipients(db, HM_ONLY).filter((u) => u.id !== a.authorId);
    let count = -1;
    const next = produce(db, (d) => {
      d.announcements[a.id] = a;
      count = publishInDraft(d, a.id, "2027-01-15T09:00:00.000Z");
    });
    const created = Object.values(next.notifications).filter((n) => !db.notifications[n.id]);
    expect(count).toBe(expected.length);
    expect(created).toHaveLength(expected.length);
    expect(new Set(created.map((n) => n.userId))).toEqual(new Set(expected.map((u) => u.id)));
    expect(created.every((n) => n.link === `/news/view/?id=${a.id}`)).toBe(true);
    expect(created.map((n) => n.userId)).not.toContain(account("A4").id);
    expect(next.announcements[a.id]?.status).toBe("published");
    expect(db.announcements[a.id]).toBeUndefined();
  });

  it("urgent posts notify with critical severity", () => {
    const a = ann(HM_ONLY, { status: "draft", category: "urgent", priority: "important" });
    const next = produce(db, (d) => {
      d.announcements[a.id] = a;
      publishInDraft(d, a.id, "2027-01-15T09:00:00.000Z");
    });
    const created = Object.values(next.notifications).filter((n) => !db.notifications[n.id]);
    expect(created.length).toBeGreaterThan(0);
    expect(created.every((n) => n.severity === "critical")).toBe(true);
  });
});
