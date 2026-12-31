import { produce } from "immer";
import { describe, expect, it } from "vitest";
import { applyDiff, baseline, diffDB, rebase } from "@/data/persist";

describe("diff persistence", () => {
  it("an untouched seed persists as an empty diff, far below the 5 MiB localStorage cap", () => {
    const base = baseline();
    const diff = diffDB(base, base);
    expect(diff.upserts).toEqual({});
    expect(diff.deletes).toEqual({});
    // UTF-16 worst case (WebKit): 2 bytes per char must stay well under 5 MiB.
    expect(JSON.stringify(diff).length * 2).toBeLessThan(50_000);
  });

  it("round-trips changes, additions and deletions", () => {
    const base = baseline();
    const sessionId = Object.keys(base.sessions)[0] ?? "";
    const auditId = Object.keys(base.audit)[0] ?? "";
    const next = produce(base, (d) => {
      const s = d.sessions[sessionId];
      if (s) s.capacity = 99;
      d.notifications.ntf_test = { id: "ntf_test", userId: "u", type: "t", title: { key: "k" }, body: { key: "k" }, link: "/", read: false, at: "2027-01-15T10:00:00+01:00", severity: "info" };
      delete d.audit[auditId];
    });
    const diff = diffDB(base, next);
    expect(Object.keys(diff.upserts.sessions ?? {})).toEqual([sessionId]);
    expect(diff.deletes.audit).toEqual([auditId]);

    const restored = applyDiff(base, JSON.parse(JSON.stringify(diff)));
    expect(restored.sessions[sessionId]?.capacity).toBe(99);
    expect(restored.notifications.ntf_test?.userId).toBe("u");
    expect(restored.audit[auditId]).toBeUndefined();
    // Untouched collections keep the baseline references (cheap re-diff on the next save).
    expect(restored.employees).toBe(base.employees);
  });

  it("a restored JSON backup persists only its real changes", () => {
    const base = baseline();
    const sessionId = Object.keys(base.sessions)[0] ?? "";
    const edited = produce(base, (d) => {
      const s = d.sessions[sessionId];
      if (s) s.capacity = 42;
    });
    const fromFile = JSON.parse(JSON.stringify(edited)) as typeof base; // shares no references
    const diff = diffDB(base, rebase(base, fromFile));
    expect(Object.keys(diff.upserts)).toEqual(["sessions"]);
    expect(Object.keys(diff.upserts.sessions ?? {})).toEqual([sessionId]);
  });
});
