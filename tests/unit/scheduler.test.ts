import { beforeEach, describe, expect, it } from "vitest";
import { baseline } from "@/data/persist";
import { useDBStore } from "@/data/store";
import { recipients } from "@/domain/rules/audience";
import { runScheduler } from "@/features/comms/scheduler";

// Node has no Web Storage: the persist layer only needs get/set/remove.
const mem = new Map<string, string>();
globalThis.localStorage = {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => void mem.set(k, v),
  removeItem: (k: string) => void mem.delete(k),
  clear: () => mem.clear(),
  key: () => null,
  length: 0,
} as Storage;

function at(iso: string) {
  const db = baseline();
  useDBStore.setState({ db: { ...db, meta: { ...db.meta, demoAnchor: { demoTime: Date.parse(iso), realTime: Date.now() } } }, hydrated: true });
}

const notifCount = () => Object.keys(useDBStore.getState().db?.notifications ?? {}).length;

describe("scheduler (demo clock)", () => {
  beforeEach(() => mem.clear());

  it("publishes the 10:00 announcement once and notifies its audience", () => {
    const scheduled = Object.values(baseline().announcements).find((a) => a.status === "scheduled");
    expect(scheduled).toBeDefined();
    if (!scheduled) return;

    at("2027-01-15T09:59:00+01:00");
    runScheduler();
    expect(useDBStore.getState().db?.announcements[scheduled.id]?.status).toBe("scheduled");

    at("2027-01-15T10:00:30+01:00");
    const before = notifCount();
    runScheduler();
    const db = useDBStore.getState().db;
    expect(db?.announcements[scheduled.id]?.status).toBe("published");
    const fanOut = recipients(baseline(), scheduled.audience).filter((u) => u.id !== scheduled.authorId).length;
    const announced = Object.values(db?.notifications ?? {}).filter((n) => n.link === `/news/view/?id=${scheduled.id}`).length;
    expect(announced).toBe(fanOut);

    const afterFirst = notifCount();
    expect(afterFirst).toBeGreaterThan(before);
    runScheduler();
    expect(notifCount()).toBe(afterFirst);
  });

  it("reminds each trainer once, within 60 minutes before a scheduled slot", () => {
    at("2027-01-15T13:10:00+01:00");
    const db = baseline();
    const upcoming = Object.values(db.slots).filter((s) => s.date === "2027-01-15" && s.status === "scheduled" && s.start > "13:10" && s.start <= "14:10");
    expect(upcoming.length).toBeGreaterThan(0);

    runScheduler();
    const reminders = () => Object.values(useDBStore.getState().db?.notifications ?? {}).filter((n) => n.dedupeKey?.startsWith("slot-reminder:"));
    expect(reminders().map((n) => n.dedupeKey).sort()).toEqual(upcoming.map((s) => `slot-reminder:${s.id}`).sort());
    runScheduler();
    expect(reminders()).toHaveLength(upcoming.length);
  });

  it("nudges approvers of leave requests pending for 48 h or more", () => {
    at("2027-01-15T11:00:00+01:00");
    runScheduler();
    const stale = Object.values(useDBStore.getState().db?.notifications ?? {}).filter((n) => n.type === "leave.stale");
    const pending = Object.values(baseline().leaveRequests).filter((l) => (l.status === "submitted" || l.status === "manager_approved") && l.submittedAt && l.submittedAt.slice(0, 10) <= "2027-01-13");
    expect(pending.length > 0).toBe(stale.length > 0);
  });
});
