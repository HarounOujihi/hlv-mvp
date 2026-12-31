import { describe, expect, it } from "vitest";
import {
  allConflicts, detectConflicts, isOverridden, learnerOverlaps, suggestNextFree, weeklyHours,
  type ConflictContext, type PlannedSlot,
} from "../../src/domain/rules/conflicts";
import type { Room, Trainer } from "../../src/domain/types";

const trainer = (id: string, over: Partial<Trainer> = {}): Trainer => ({
  id, userId: `u_${id}`, type: "external", firstName: id, lastName: "T", email: "", phone: "",
  specialtyCategoryIds: [], siteIds: ["site_hm", "site_ss"], bio: { fr: "" }, maxHoursPerWeek: 30,
  availability: [], unavailability: [], avatarColor: "#000", ...over,
});

const room = (id: string, siteId: string | null, capacity: number, kind: Room["kind"] = "classroom"): Room => ({
  id, siteId, name: { fr: id }, capacity, equipment: [], kind, active: true,
});

let seq = 0;
const slot = (over: Partial<PlannedSlot>): PlannedSlot => ({
  id: `s${++seq}`, sessionId: "ses_a", siteId: "site_hm", date: "2027-01-20", start: "09:00", end: "12:00",
  roomId: "room_a", trainerId: "tr_1", status: "scheduled", ...over,
});

function ctx(slots: PlannedSlot[], over: Partial<ConflictContext> = {}): ConflictContext {
  return {
    slots,
    sessions: {
      ses_a: { id: "ses_a", capacity: 12, startDate: "2027-01-01", endDate: "2027-02-28" },
      ses_b: { id: "ses_b", capacity: 20, startDate: "2027-01-01", endDate: "2027-02-28" },
    },
    trainers: { tr_1: trainer("tr_1"), tr_2: trainer("tr_2") },
    rooms: { room_a: room("room_a", "site_hm", 20), room_b: room("room_b", "site_hm", 16), room_ss: room("room_ss", "site_ss", 18), virt: room("virt", null, 50, "virtual") },
    holidays: [],
    ...over,
  };
}

const rules = (list: { rule: string }[]) => list.map((c) => c.rule).sort();

describe("conflict engine", () => {
  it("flags trainer overlap and travel between sites (C1)", () => {
    const a = slot({ start: "14:00", end: "17:00", roomId: "room_a" });
    const b = slot({ siteId: "site_ss", start: "15:00", end: "18:00", roomId: "room_ss" });
    const out = allConflicts(ctx([a, b]));
    expect(rules(out)).toEqual(["trainer_overlap", "trainer_travel"]);
    const overlap = out.find((c) => c.rule === "trainer_overlap");
    expect(overlap?.severity).toBe("error");
    expect(overlap?.slotIds).toEqual([a.id, b.id]);
  });

  it("warns on travel only when the gap is under travelMinutes", () => {
    const a = slot({ start: "09:00", end: "12:00" });
    const near = slot({ siteId: "site_ss", roomId: "room_ss", start: "12:30", end: "15:00" });
    expect(rules(allConflicts(ctx([a, near])))).toEqual(["trainer_travel"]);
    const far = slot({ siteId: "site_ss", roomId: "room_ss", start: "13:00", end: "15:00" });
    expect(allConflicts(ctx([a, far]))).toEqual([]);
    expect(rules(allConflicts(ctx([a, far], { travelMinutes: 90 })))).toEqual(["trainer_travel"]);
  });

  it("flags a physical room double-booking but never a virtual room (C2)", () => {
    const a = slot({ roomId: "room_b", trainerId: "tr_1" });
    const b = slot({ roomId: "room_b", trainerId: "tr_2", start: "10:00", end: "11:00" });
    expect(rules(allConflicts(ctx([a, b])))).toEqual(["room_overlap"]);
    const v1 = slot({ roomId: "virt", trainerId: "tr_1" });
    const v2 = slot({ roomId: "virt", trainerId: "tr_2" });
    expect(allConflicts(ctx([v1, v2]))).toEqual([]);
  });

  it("does not flag adjacent slots or cancelled slots", () => {
    const a = slot({ start: "09:00", end: "12:00" });
    const b = slot({ start: "12:00", end: "13:00" });
    const c = slot({ start: "10:00", end: "11:00", status: "cancelled" });
    expect(allConflicts(ctx([a, b, c]))).toEqual([]);
  });

  it("errors on trainer unavailability and warns outside declared availability (C3)", () => {
    const off = trainer("tr_1", { unavailability: [{ id: "u1", from: "2027-01-18", to: "2027-01-22", reason: "congé" }] });
    const s = slot({ date: "2027-01-20" });
    const out = allConflicts(ctx([s], { trainers: { tr_1: off } }));
    expect(out.map((c) => [c.rule, c.severity])).toEqual([["trainer_unavailable", "error"]]);

    const partTime = trainer("tr_1", { availability: [{ weekday: 3, start: "08:00", end: "11:00" }] });
    const late = slot({ date: "2027-01-20", start: "09:00", end: "12:00" }); // Wednesday
    const out2 = allConflicts(ctx([late], { trainers: { tr_1: partTime } }));
    expect(out2.map((c) => [c.rule, c.severity])).toEqual([["outside_availability", "warning"]]);
    const fits = slot({ date: "2027-01-20", start: "08:00", end: "11:00" });
    expect(allConflicts(ctx([fits], { trainers: { tr_1: partTime } }))).toEqual([]);
  });

  it("warns once per session × room over capacity (C4)", () => {
    const a = slot({ sessionId: "ses_b", roomId: "room_b", date: "2027-01-20" });
    const b = slot({ sessionId: "ses_b", roomId: "room_b", date: "2027-01-21" });
    const out = allConflicts(ctx([a, b]));
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ rule: "room_capacity", severity: "warning", slotIds: [a.id, b.id], params: { capacity: 20, roomCapacity: 16 } });
    expect(allConflicts(ctx([slot({ sessionId: "ses_b", roomId: "virt" })]))).toEqual([]);
  });

  it("warns when weekly hours exceed maxHoursPerWeek", () => {
    const tight = { tr_1: trainer("tr_1", { maxHoursPerWeek: 8 }) };
    const mon = slot({ date: "2027-01-18", start: "08:00", end: "12:00" });
    const tue = slot({ date: "2027-01-19", start: "08:00", end: "12:00" });
    expect(allConflicts(ctx([mon, tue], { trainers: tight }))).toEqual([]);
    const wed = slot({ date: "2027-01-20", start: "08:00", end: "09:00" });
    const out = allConflicts(ctx([mon, tue, wed], { trainers: tight }));
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ rule: "trainer_overload", params: { hours: 9, max: 8, week: "2027-01-18" } });
    expect(weeklyHours([mon, tue, wed], "tr_1", "2027-01-24")).toBe(9);
  });

  it("warns on national and site-local holidays only for the right site", () => {
    const s = slot({ date: "2027-01-14" });
    expect(rules(allConflicts(ctx([s], { holidays: [{ date: "2027-01-14" }] })))).toEqual(["holiday"]);
    expect(allConflicts(ctx([s], { holidays: [{ date: "2027-01-14", siteId: "site_ss" }] }))).toEqual([]);
    expect(rules(allConflicts(ctx([s], { holidays: [{ date: "2027-01-14", siteId: "site_hm" }] })))).toEqual(["holiday"]);
  });

  it("errors on slots outside the session dates", () => {
    const s = slot({ date: "2027-03-02" });
    const out = allConflicts(ctx([s]));
    expect(out.map((c) => [c.rule, c.severity])).toEqual([["outside_session_dates", "error"]]);
  });

  it("checks candidates against existing slots and replaces edited ones", () => {
    const existing = slot({ start: "09:00", end: "12:00" });
    const candidate = slot({ sessionId: "ses_b", roomId: "virt", trainerId: "tr_1", start: "11:00", end: "13:00" });
    const c = ctx([existing]);
    expect(rules(detectConflicts([candidate], c))).toEqual(["trainer_overlap"]);
    // Rescheduling the existing slot itself never conflicts with its old position.
    expect(detectConflicts([{ ...existing, start: "10:00", end: "13:00" }], c)).toEqual([]);
  });

  it("suggests the next free time for trainer and room", () => {
    const a = slot({ start: "09:00", end: "12:00" });
    const b = slot({ trainerId: "tr_1", roomId: "room_b", start: "10:00", end: "12:00" });
    const out = allConflicts(ctx([a, b], { workDay: { start: "08:00", end: "18:00" } }));
    const overlap = out.find((c) => c.rule === "trainer_overlap");
    expect(overlap?.suggestion).toEqual({ slotId: b.id, date: "2027-01-20", start: "12:00", end: "14:00" });

    const off = trainer("tr_1", { unavailability: [{ id: "u1", from: "2027-01-20", to: "2027-01-21", reason: "x" }] });
    const lone = slot({ date: "2027-01-20" });
    const next = suggestNextFree(lone, ctx([lone], { trainers: { tr_1: off }, notBefore: "2027-01-20" }));
    expect(next).toEqual({ date: "2027-01-22", start: "08:00", end: "11:00" });

    // Never in the past: on `notBefore` the search starts at `nowTime`.
    const busy = slot({ date: "2027-01-15", start: "08:00", end: "11:00" });
    const clash = slot({ date: "2027-01-15", start: "09:00", end: "12:00", roomId: "room_b" });
    const later = suggestNextFree(clash, ctx([busy, clash], { notBefore: "2027-01-15", nowTime: "09:40" }));
    expect(later).toEqual({ date: "2027-01-15", start: "11:00", end: "14:00" });
  });

  it("flags learner double-booking across sessions", () => {
    const mine = slot({ sessionId: "ses_a" });
    const other = slot({ sessionId: "ses_b", trainerId: "tr_2", roomId: "room_b", start: "11:00", end: "13:00" });
    const out = learnerOverlaps([mine], [other], "lrn_1");
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ rule: "learner_overlap", severity: "warning" });
  });

  it("treats a confirmed warning as overridden", () => {
    const a = slot({ sessionId: "ses_b", roomId: "room_b" });
    const [warning] = allConflicts(ctx([a]));
    expect(warning).toBeDefined();
    if (!warning) return;
    expect(isOverridden(warning, { [a.id]: { conflictOverrides: [warning.key] } })).toBe(true);
    expect(isOverridden(warning, { [a.id]: {} })).toBe(false);
  });
});
