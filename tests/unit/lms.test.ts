import { describe, expect, it } from "vitest";
import { attendanceCode } from "@/domain/rules/training";
import type { DB, Enrollment, Quiz, SessionSlot } from "@/domain/types";
import { availabilityCollisions, lateness, scoreQuiz, validateCheckIn } from "@/features/lms/logic";

const slot = (over: Partial<SessionSlot> = {}): SessionSlot => ({
  id: "slot1", sessionId: "ses1", siteId: "site_hm", date: "2027-01-15", start: "09:00", end: "12:00",
  trainerId: "trn1", lessonIds: [], topic: { fr: "x" }, status: "in_progress", attendanceSecret: "s3cret", ...over,
});
const enr = (over: Partial<Enrollment> = {}): Enrollment => ({
  id: "enr1", sessionId: "ses1", learnerId: "lrn1", siteId: "site_hm", source: "admin", status: "in_progress", requestedAt: "2027-01-01T09:00:00+01:00", ...over,
});
const db = (s: SessionSlot, e: Enrollment): Pick<DB, "slots" | "enrollments" | "attendance"> => ({ slots: { [s.id]: s }, enrollments: { [e.id]: e }, attendance: {} });

describe("validateCheckIn", () => {
  const W = 1000;
  it("accepts the previous 30 s window but not older ones", () => {
    const s = slot();
    expect(validateCheckIn(db(s, enr()), "lrn1", attendanceCode("s3cret", s.id, W - 1), W).ok).toBe(true);
    expect(validateCheckIn(db(s, enr()), "lrn1", attendanceCode("s3cret", s.id, W - 2), W)).toEqual({ ok: false, error: "invalidCode" });
  });
  it("finds the slot from a typed code alone, case-insensitive", () => {
    const s = slot();
    const res = validateCheckIn(db(s, enr()), "lrn1", attendanceCode("s3cret", s.id, W).toLowerCase(), W);
    expect(res.ok && res.slot.id).toBe("slot1");
  });
  it("refuses pending enrolments, closed attendance and slots not started", () => {
    const code = attendanceCode("s3cret", "slot1", W);
    expect(validateCheckIn(db(slot(), enr({ status: "pending" })), "lrn1", code, W, "slot1")).toEqual({ ok: false, error: "notEnrolled" });
    expect(validateCheckIn(db(slot({ attendanceClosedAt: "2027-01-15T12:00:00+01:00" }), enr()), "lrn1", code, W, "slot1")).toEqual({ ok: false, error: "closed" });
    expect(validateCheckIn(db(slot({ status: "scheduled" }), enr()), "lrn1", code, W, "slot1")).toEqual({ ok: false, error: "notInProgress" });
  });
});

describe("lateness", () => {
  const start = Date.parse("2027-01-15T09:00:00+01:00");
  it("is on time up to the grace period inclusive", () => {
    expect(lateness(slot(), start + 10 * 60_000, 10)).toEqual({ late: false, minutesLate: 0 });
    expect(lateness(slot(), start + 11 * 60_000, 10)).toEqual({ late: true, minutesLate: 11 });
  });
});

describe("scoreQuiz", () => {
  const quiz: Quiz = {
    id: "q", courseId: "c", title: { fr: "q" }, passingScore: 70, attemptsAllowed: 3,
    questions: [
      { id: "a", type: "single", prompt: { fr: "" }, options: [], correct: ["x"], points: 1 },
      { id: "b", type: "multiple", prompt: { fr: "" }, options: [], correct: ["x", "y"], points: 1 },
      { id: "c", type: "true_false", prompt: { fr: "" }, options: [], correct: ["t"], points: 1 },
    ],
  };
  it("requires the exact option set for multiple-answer questions", () => {
    expect(scoreQuiz(quiz, { a: ["x"], b: ["x"], c: ["t"] }).score).toBe(67);
    expect(scoreQuiz(quiz, { a: ["x"], b: ["y", "x"], c: ["t"] })).toMatchObject({ score: 100, passed: true });
  });
  it("passes at exactly the passing score", () => {
    expect(scoreQuiz({ ...quiz, passingScore: 67 }, { a: ["x"], b: [], c: ["t"] }).passed).toBe(true);
  });
});

describe("availabilityCollisions", () => {
  it("flags scheduled future slots outside the template or inside an absence", () => {
    const slots = [slot({ id: "fri", status: "scheduled" }), slot({ id: "past", date: "2027-01-08", status: "scheduled" }), slot({ id: "mon", date: "2027-01-18", status: "scheduled" })];
    const res = availabilityCollisions(
      { availability: [{ weekday: 5, start: "08:00", end: "17:00" }], unavailability: [{ id: "u", from: "2027-01-18", to: "2027-01-18", reason: "x" }] },
      slots,
      "2027-01-15",
    );
    expect(res.map((c) => [c.slot.id, c.reason])).toEqual([["mon", "unavailable"]]);
  });
});
