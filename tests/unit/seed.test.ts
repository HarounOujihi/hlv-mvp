import { describe, expect, it } from "vitest";
import { buildSeed, TEST_ACCOUNTS, TEST_PASSWORD } from "@/data/seed";
import type { CollectionKey, DB, RoleKey } from "@/domain/types";
import { canTarget, recipients } from "@/domain/rules/audience";
import { hashPassword } from "@/lib/hash";
import ar from "@/messages/ar/notifications.json";
import en from "@/messages/en/notifications.json";
import fr from "@/messages/fr/notifications.json";

const db: DB = buildSeed();

type Ref = [collection: CollectionKey, pick: (r: never) => unknown, target: CollectionKey];
const ids = (v: unknown): string[] => (v == null ? [] : Array.isArray(v) ? v.flatMap(ids) : typeof v === "string" ? [v] : []);
const ref = <K extends CollectionKey>(c: K, pick: (r: DB[K][string]) => unknown, target: CollectionKey): Ref => [c, pick as (r: never) => unknown, target];

const REFS: Ref[] = [
  ref("departments", (r) => r.siteId, "sites"),
  ref("departments", (r) => r.managerUserId, "users"),
  ref("sites", (r) => r.settings.workScheduleId, "workSchedules"),
  ref("users", (r) => r.employeeId, "employees"),
  ref("users", (r) => r.trainerId, "trainers"),
  ref("users", (r) => r.learnerId, "learners"),
  ref("users", (r) => r.companyId, "companies"),
  ref("users", (r) => r.roleAssignments.map((a) => (a.scope.sites === "all" ? [] : a.scope.sites)), "sites"),
  ref("users", (r) => r.roleAssignments.map((a) => a.scope.companyId), "companies"),
  ref("employees", (r) => r.siteId, "sites"),
  ref("employees", (r) => r.departmentId, "departments"),
  ref("employees", (r) => r.currentContractId, "contracts"),
  ref("employees", (r) => r.managerEmployeeId, "employees"),
  ref("employees", (r) => r.workScheduleId, "workSchedules"),
  ref("contracts", (r) => r.employeeId, "employees"),
  ref("timeEntries", (r) => r.employeeId, "employees"),
  ref("timeEntries", (r) => r.siteId, "sites"),
  ref("timeEntries", (r) => r.corrections.map((c) => [c.by, c.approvedBy]), "users"),
  ref("timeImports", (r) => r.importedBy, "users"),
  ref("leaveRequests", (r) => r.employeeId, "employees"),
  ref("leaveRequests", (r) => r.typeId, "leaveTypes"),
  ref("leaveRequests", (r) => r.approvals.map((a) => a.actorId), "users"),
  ref("leaveBalances", (r) => r.employeeId, "employees"),
  ref("leaveBalances", (r) => r.typeId, "leaveTypes"),
  ref("payrollPeriods", (r) => r.transitions.map((t) => t.by), "users"),
  ref("payrollLines", (r) => r.periodId, "payrollPeriods"),
  ref("payrollLines", (r) => r.employeeId, "employees"),
  ref("payrollLines", (r) => r.sourceLeaveIds, "leaveRequests"),
  ref("courses", (r) => r.categoryId, "categories"),
  ref("courses", (r) => r.ownerUserId, "users"),
  ref("courses", (r) => r.siteIds, "sites"),
  ref("courses", (r) => r.certificateTemplateId, "certificateTemplates"),
  ref("modules", (r) => r.courseId, "courses"),
  ref("lessons", (r) => r.moduleId, "modules"),
  ref("lessons", (r) => r.courseId, "courses"),
  ref("lessons", (r) => (r.content.kind === "quiz" ? r.content.quizId : undefined), "quizzes"),
  ref("quizzes", (r) => r.courseId, "courses"),
  ref("rooms", (r) => r.siteId, "sites"),
  ref("trainers", (r) => r.userId, "users"),
  ref("trainers", (r) => r.employeeId, "employees"),
  ref("trainers", (r) => r.siteIds, "sites"),
  ref("trainers", (r) => r.specialtyCategoryIds, "categories"),
  ref("learners", (r) => r.userId, "users"),
  ref("learners", (r) => r.companyId, "companies"),
  ref("learners", (r) => r.siteId, "sites"),
  ref("sessions", (r) => r.courseId, "courses"),
  ref("sessions", (r) => r.siteId, "sites"),
  ref("sessions", (r) => r.defaultRoomId, "rooms"),
  ref("sessions", (r) => [r.leadTrainerId, r.coTrainerIds], "trainers"),
  ref("sessions", (r) => r.b2bRequestId, "b2bRequests"),
  ref("sessions", (r) => r.companyId, "companies"),
  ref("sessions", (r) => r.closedBy, "users"),
  ref("slots", (r) => r.sessionId, "sessions"),
  ref("slots", (r) => r.roomId, "rooms"),
  ref("slots", (r) => r.trainerId, "trainers"),
  ref("slots", (r) => r.lessonIds, "lessons"),
  ref("enrollments", (r) => r.sessionId, "sessions"),
  ref("enrollments", (r) => r.learnerId, "learners"),
  ref("enrollments", (r) => r.certificateId, "certificates"),
  ref("enrollments", (r) => r.validatedBy, "users"),
  ref("attendance", (r) => r.slotId, "slots"),
  ref("attendance", (r) => r.sessionId, "sessions"),
  ref("attendance", (r) => r.enrollmentId, "enrollments"),
  ref("attendance", (r) => r.learnerId, "learners"),
  ref("attendance", (r) => r.markedBy, "users"),
  ref("lessonProgress", (r) => r.enrollmentId, "enrollments"),
  ref("lessonProgress", (r) => r.lessonId, "lessons"),
  ref("quizAttempts", (r) => r.enrollmentId, "enrollments"),
  ref("quizAttempts", (r) => r.quizId, "quizzes"),
  ref("evaluations", (r) => r.enrollmentId, "enrollments"),
  ref("evaluations", (r) => r.sessionId, "sessions"),
  ref("certificates", (r) => r.enrollmentId, "enrollments"),
  ref("certificates", (r) => r.templateId, "certificateTemplates"),
  ref("certificates", (r) => r.issuedBy, "users"),
  ref("companies", (r) => r.siteId, "sites"),
  ref("companies", (r) => r.contacts.map((c) => c.userId), "users"),
  ref("b2bRequests", (r) => r.companyId, "companies"),
  ref("b2bRequests", (r) => r.ownerUserId, "users"),
  ref("b2bRequests", (r) => r.sessionIds, "sessions"),
  ref("b2bRequests", (r) => r.courseIds, "courses"),
  ref("targets", (r) => r.siteId, "sites"),
  ref("targets", (r) => r.kpiKey, "kpiDefinitions"),
  ref("budgetLines", (r) => r.siteId, "sites"),
  ref("audit", (r) => r.actorId, "users"),
  ref("audit", (r) => r.siteId, "sites"),
  ref("notifications", (r) => r.userId, "users"),
  ref("announcements", (r) => r.authorId, "users"),
  ref("announcements", (r) => [r.siteId, r.audience.sites === "all" ? [] : r.audience.sites], "sites"),
  ref("announcements", (r) => [Object.keys(r.reads), Object.keys(r.acks), Object.keys(r.reactions)], "users"),
];

const ALL_ROLES: Record<RoleKey, true> = {
  group_admin: true, executive: true, site_manager: true, hr_manager: true, training_manager: true,
  finance_manager: true, employee: true, trainer: true, learner: true, company_contact: true,
};

describe("demo seed", () => {
  it("is deterministic", () => {
    expect(buildSeed()).toStrictEqual(db);
  });

  it("stays within the localStorage budget", () => {
    expect(JSON.stringify(db).length).toBeLessThan(3_500_000);
  });

  it("stores each record under its own id", () => {
    for (const [key, coll] of Object.entries(db)) {
      if (key === "meta") continue;
      for (const [id, rec] of Object.entries(coll as Record<string, { id?: string; key?: string }>)) expect(rec.id ?? rec.key).toBe(id);
    }
  });

  it("resolves every foreign key", () => {
    const broken: string[] = [];
    for (const [collection, pick, target] of REFS) {
      for (const rec of Object.values(db[collection]) as never[]) {
        for (const id of ids(pick(rec))) if (!db[target][id]) broken.push(`${collection}→${target}: ${id}`);
      }
    }
    expect(broken).toEqual([]);
  });

  it("links notifications to existing records", () => {
    const all = new Set(Object.entries(db).flatMap(([k, c]) => (k === "meta" ? [] : Object.keys(c))));
    for (const n of Object.values(db.notifications)) {
      const params = new URLSearchParams(n.link.split("?")[1] ?? "");
      for (const v of params.values()) expect(all.has(v), `${n.id} ${n.link}`).toBe(true);
    }
  });

  it("gives every role at least one active user", () => {
    for (const role of Object.keys(ALL_ROLES) as RoleKey[]) {
      expect(Object.values(db.users).some((u) => u.active && u.roleAssignments.some((a) => a.role === role)), role).toBe(true);
    }
  });

  it("seeds the 17 test accounts of plans/04 §1a", () => {
    expect(TEST_ACCOUNTS.map((a) => a.email)).toEqual([
      "admin@hlv.tn", "dg@hlv.tn", "site.hammamet@hlv.tn", "site.sousse@hlv.tn", "rh@hlv.tn", "rh.sousse@hlv.tn",
      "formation@hlv.tn", "formation.sousse@hlv.tn", "finance@hlv.tn", "yosra.hammami@hlv.tn", "mehdi.chaabane@hlv.tn",
      "ines.khelifi@hlv.tn", "rami.ferchichi@hlv.tn", "salma.dridi@hlv.tn", "walid.sassi@jasminbleu.tn",
      "ancien.compte@hlv.tn", "admin.rh@hlv.tn",
    ]);
    const seeded = Object.values(db.users).filter((u) => u.testAccountCode);
    expect(seeded).toHaveLength(17);
    for (const a of TEST_ACCOUNTS) {
      const u = db.users[a.userId]!;
      expect(u.email).toBe(a.email);
      expect(u.testAccountCode).toBe(a.code);
      expect(u.active).toBe(a.code !== "A16");
      expect(u.passwordHash).toBe(hashPassword(TEST_PASSWORD, u.passwordSalt));
    }
    expect(db.users.usr_faten!.roleAssignments[0]!.delegatedDomains).toEqual(["hr"]);
    expect(new Set(Object.values(db.users).map((u) => u.email.toLowerCase())).size).toBe(Object.keys(db.users).length);
  });

  it("schedules exactly the six demo slots on 2027-01-15", () => {
    const today = Object.values(db.slots)
      .filter((s) => s.date === "2027-01-15")
      .map((s) => `${db.courses[db.sessions[s.sessionId]!.courseId]!.code} ${s.siteId} ${s.start}-${s.end} ${s.status}`)
      .sort();
    expect(today).toEqual([
      "BUR-100 site_ss 14:00-17:00 scheduled",
      "CUI-101 site_hm 09:00-13:00 in_progress",
      "HOT-101 site_hm 09:00-12:00 scheduled",
      "HYG-100 site_hm 14:00-17:00 scheduled",
      "LNG-110 site_ss 10:00-12:00 scheduled",
      "SOF-100 site_ss 14:00-16:00 scheduled",
    ]);
    const hot = Object.values(db.slots).find((s) => s.date === "2027-01-15" && s.start === "09:00" && s.trainerId === "trn_hm_01")!;
    expect(Object.values(db.attendance).some((a) => a.slotId === hot.id)).toBe(false);
    expect(Object.values(db.enrollments).some((e) => e.sessionId === hot.sessionId && e.learnerId === "lrn_hm_001" && e.status === "in_progress")).toBe(true);
  });

  it("keeps the Sousse import gap and the January anomalies", () => {
    const entries = Object.values(db.timeEntries);
    expect(entries.some((e) => e.siteId === "site_ss" && e.date === "2027-01-12")).toBe(false);
    const open = entries.filter((e) => e.status === "anomaly" && e.date >= "2027-01-01");
    expect(open.filter((e) => e.siteId === "site_hm")).toHaveLength(7);
    expect(open.filter((e) => e.siteId === "site_ss")).toHaveLength(4);
    expect(entries.some((e) => e.date === "2027-01-14")).toBe(false);
  });

  it("seeds announcements read only by their audience, with the live scheduled post", () => {
    const anns = Object.values(db.announcements);
    for (const a of anns) {
      const audience = new Set(recipients(db, a.audience).map((u) => u.id));
      for (const id of [...Object.keys(a.reads), ...Object.keys(a.acks), ...Object.keys(a.reactions)]) expect(audience.has(id), `${a.id} ${id}`).toBe(true);
      for (const id of Object.keys(a.acks)) expect(a.reads[id]).toBeDefined();
      expect(canTarget(db.users[a.authorId]!, a.audience), a.id).toBe(true);
      if (a.publishedAt) expect(a.publishedAt <= "2027-01-15T09:30:00+01:00").toBe(true);
    }
    expect(new Set(anns.map((a) => a.category)).size).toBe(6);
    expect(anns.find((a) => a.status === "scheduled")?.scheduledFor).toBe("2027-01-15T10:00:00+01:00");
  });

  it("uses identical notification keys in fr, en and ar", () => {
    const keys = Object.keys(fr).sort();
    expect(Object.keys(en).sort()).toEqual(keys);
    expect(Object.keys(ar).sort()).toEqual(keys);
    for (const n of Object.values(db.notifications)) {
      if (!n.title.key.startsWith("notifications.")) continue;
      expect(keys).toContain(n.title.key.replace("notifications.", ""));
      expect(keys).toContain(n.body.key.replace("notifications.", ""));
    }
    const perUser = new Map<string, number>();
    for (const n of Object.values(db.notifications)) perUser.set(n.userId, (perUser.get(n.userId) ?? 0) + 1);
    for (const a of TEST_ACCOUNTS) expect(perUser.get(a.userId) ?? 0).toBeGreaterThanOrEqual(3);
  });
});
