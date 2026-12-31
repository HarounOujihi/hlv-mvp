// Shared training/LMS rules used by the back-office, trainer and learner portals.
import { encodeCode, cyrb53 } from "@/lib/hash";
import type { Attendance, Course, DB, Enrollment, Id, Lesson, LessonProgress, QuizAttempt, Session, SessionSlot } from "../types";

/** Seats taken: enrolments that hold a place. */
export const SEAT_STATUSES: Record<Enrollment["status"], boolean> = {
  pending: false, waitlisted: false, cancelled: false,
  validated: true, in_progress: true, completed: true, failed: true, no_show: true,
};

export interface EnrollmentStats {
  /** (present+late) / done slots of the session — a done slot without a record counts as absent; null when no slot is done. */
  attendancePct: number | null;
  /** completed required lessons / required lessons. */
  progressPct: number;
  bestScore: number | null;
  doneSlots: number;
}

export function lessonsOfCourse(db: DB, courseId: Id): Lesson[] {
  return Object.values(db.lessons)
    .filter((l) => l.courseId === courseId)
    .sort((a, b) => (db.modules[a.moduleId]?.order ?? 0) - (db.modules[b.moduleId]?.order ?? 0) || a.order - b.order);
}

export function enrollmentStats(
  enrollment: Enrollment,
  ctx: { attendance: Attendance[]; progress: LessonProgress[]; attempts: QuizAttempt[]; requiredLessonIds: Id[]; doneSlotIds: ReadonlySet<Id> },
): EnrollmentStats {
  const att = ctx.attendance.filter((a) => a.enrollmentId === enrollment.id && ctx.doneSlotIds.has(a.slotId));
  const presentish = att.filter((a) => a.status === "present" || a.status === "late").length;
  const done = new Set(ctx.progress.filter((p) => p.enrollmentId === enrollment.id && p.status === "completed").map((p) => p.lessonId));
  const required = ctx.requiredLessonIds;
  const scores = ctx.attempts.filter((q) => q.enrollmentId === enrollment.id).map((q) => q.score);
  return {
    attendancePct: ctx.doneSlotIds.size ? presentish / ctx.doneSlotIds.size : null,
    progressPct: required.length ? required.filter((id) => done.has(id)).length / required.length : 0,
    bestScore: scores.length ? Math.max(...scores) : null,
    doneSlots: ctx.doneSlotIds.size,
  };
}

/** Convenience: compute stats for one enrolment straight from the DB. */
export function statsFor(db: DB, enrollment: Enrollment): EnrollmentStats {
  const session = db.sessions[enrollment.sessionId];
  const required = session ? lessonsOfCourse(db, session.courseId).filter((l) => l.required).map((l) => l.id) : [];
  const doneSlotIds = new Set(Object.values(db.slots).filter((s) => s.sessionId === enrollment.sessionId && s.status === "done").map((s) => s.id));
  return enrollmentStats(enrollment, {
    attendance: Object.values(db.attendance).filter((a) => a.enrollmentId === enrollment.id),
    progress: Object.values(db.lessonProgress).filter((p) => p.enrollmentId === enrollment.id),
    attempts: Object.values(db.quizAttempts).filter((q) => q.enrollmentId === enrollment.id),
    requiredLessonIds: required,
    doneSlotIds,
  });
}

export interface Eligibility {
  eligible: boolean;
  reasons: ("attendance" | "score" | "lessons")[];
}

/** plans/06 §E1: attendance ≥ min, best quiz score ≥ passing (if a final quiz exists), required lessons done. */
export function certificateEligibility(course: Course, stats: EnrollmentStats, hasQuiz: boolean): Eligibility {
  const reasons: Eligibility["reasons"] = [];
  if (stats.attendancePct != null && stats.attendancePct < course.minAttendancePct / 100) reasons.push("attendance");
  if (hasQuiz && course.passingScore != null && (stats.bestScore ?? 0) < course.passingScore) reasons.push("score");
  if (stats.progressPct < 1) reasons.push("lessons");
  return { eligible: reasons.length === 0, reasons };
}

export function seatsTaken(enrollments: Enrollment[], sessionId: Id): number {
  return enrollments.filter((e) => e.sessionId === sessionId && SEAT_STATUSES[e.status]).length;
}

export function fillRate(session: Session, enrollments: Enrollment[]): number {
  return session.capacity > 0 ? seatsTaken(enrollments, session.id) / session.capacity : 0;
}

export function slotMinutes(slot: Pick<SessionSlot, "start" | "end">): number {
  const m = (t: string) => +t.slice(0, 2) * 60 + +t.slice(3, 5);
  return Math.max(0, m(slot.end) - m(slot.start));
}

/** Rotating 6-char attendance code (plans/06 §D2). Pure + synchronous (no crypto.subtle). */
export function attendanceCode(secret: string, slotId: Id, window: number): string {
  return encodeCode(cyrb53(`${secret}|${slotId}|${window}`));
}

/** Accept the current and previous 30 s window (clock-skew tolerance). */
export function verifyAttendanceCode(code: string, secret: string, slotId: Id, window: number): boolean {
  const c = code.trim().toUpperCase();
  return c === attendanceCode(secret, slotId, window) || c === attendanceCode(secret, slotId, window - 1);
}

/** QR payload shown by the trainer: `HLV|slotId|code`. */
export function qrPayload(slotId: Id, code: string): string {
  return `HLV|${slotId}|${code}`;
}

export function parseQrPayload(raw: string): { slotId: Id; code: string } | null {
  const [tag, slotId, code] = raw.split("|");
  return tag === "HLV" && slotId && code ? { slotId, code } : null;
}
