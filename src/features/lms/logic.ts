// Pure LMS / trainer-portal logic (no React, no store access).
import { SEAT_STATUSES, verifyAttendanceCode } from "@/domain/rules/training";
import type {
  Attendance, Course, DB, Enrollment, HHmm, Id, ISODate, Lesson, LessonContent, Locale, LocalizedText, Quiz, Room, Session, SessionSlot, Trainer,
} from "@/domain/types";
import { atLocal, minutesOf, overlaps, weekday } from "@/lib/dates";

// ───────────── Slots ─────────────

/** Minutes after the slot start, beyond the grace period → late. */
export function lateness(slot: Pick<SessionSlot, "date" | "start">, atMs: number, graceMinutes: number): { late: boolean; minutesLate: number } {
  const minutes = Math.floor((atMs - Date.parse(atLocal(slot.date, slot.start))) / 60_000);
  return minutes > graceMinutes ? { late: true, minutesLate: minutes } : { late: false, minutesLate: 0 };
}

export function slotContext(db: Pick<DB, "sessions" | "courses" | "rooms">, slot: SessionSlot): { session?: Session; course?: Course; room?: Room } {
  const session = db.sessions[slot.sessionId];
  return { session, course: session ? db.courses[session.courseId] : undefined, room: slot.roomId ? db.rooms[slot.roomId] : undefined };
}

/** Enrolments that hold a seat in a session (roll-call roster). */
export function rosterOf(enrollments: readonly Enrollment[], sessionId: Id): Enrollment[] {
  return enrollments.filter((e) => e.sessionId === sessionId && SEAT_STATUSES[e.status]);
}

/** Enrolment statuses that let a learner follow the course and check in. */
export const ACTIVE_ENROLLMENT: Record<Enrollment["status"], boolean> = {
  pending: false, waitlisted: false, cancelled: false, no_show: false,
  validated: true, in_progress: true, completed: true, failed: true,
};

export type CheckInError = "invalidCode" | "notEnrolled" | "notInProgress" | "closed" | "unknownSlot";

export type CheckInResult =
  | { ok: true; slot: SessionSlot; enrollment: Enrollment; existing?: Attendance }
  | { ok: false; error: CheckInError };

/**
 * Learner check-in validation (plans/06 §D2): validated enrolment, slot in progress, attendance open,
 * code valid for the current or previous 30 s window. With no slot id (typed code), every
 * open slot of the learner is tried.
 */
export function validateCheckIn(
  db: Pick<DB, "slots" | "enrollments" | "attendance">,
  learnerId: Id,
  code: string,
  window: number,
  slotId?: Id,
): CheckInResult {
  const mine = Object.values(db.enrollments).filter((e) => e.learnerId === learnerId && ACTIVE_ENROLLMENT[e.status]);
  const bySession = new Map(mine.map((e) => [e.sessionId, e]));
  if (slotId) {
    const slot = db.slots[slotId];
    if (!slot) return { ok: false, error: "unknownSlot" };
    const enrollment = bySession.get(slot.sessionId);
    if (!enrollment) return { ok: false, error: "notEnrolled" };
    if (slot.status !== "in_progress" || !slot.attendanceSecret) return { ok: false, error: "notInProgress" };
    if (slot.attendanceClosedAt) return { ok: false, error: "closed" };
    if (!verifyAttendanceCode(code, slot.attendanceSecret, slot.id, window)) return { ok: false, error: "invalidCode" };
    return { ok: true, slot, enrollment, existing: attendanceOf(db, slot.id, enrollment.id) };
  }
  const open = Object.values(db.slots).filter((s) => bySession.has(s.sessionId) && s.status === "in_progress" && s.attendanceSecret && !s.attendanceClosedAt);
  if (open.length === 0) return { ok: false, error: "notInProgress" };
  for (const slot of open) {
    if (slot.attendanceSecret && verifyAttendanceCode(code, slot.attendanceSecret, slot.id, window)) {
      const enrollment = bySession.get(slot.sessionId);
      if (enrollment) return { ok: true, slot, enrollment, existing: attendanceOf(db, slot.id, enrollment.id) };
    }
  }
  return { ok: false, error: "invalidCode" };
}

export function attendanceOf(db: Pick<DB, "attendance">, slotId: Id, enrollmentId: Id): Attendance | undefined {
  return Object.values(db.attendance).find((a) => a.slotId === slotId && a.enrollmentId === enrollmentId);
}

// ───────────── Content language ─────────────

/** Lesson content in the UI language when translated, else French with a fallback flag. */
export function lessonContentFor(lesson: Lesson, locale: Locale): { content: LessonContent; fallback: boolean } {
  if (locale === "fr") return { content: lesson.content, fallback: false };
  const tr = lesson.translations?.[locale];
  return tr ? { content: tr, fallback: false } : { content: lesson.content, fallback: true };
}

export function isTranslated(text: LocalizedText | undefined, locale: Locale): boolean {
  return !text || locale === "fr" || !!text[locale];
}

// ───────────── Quiz ─────────────

export function sameSet(a: readonly Id[], b: readonly Id[]): boolean {
  if (a.length !== b.length) return false;
  const s = new Set(a);
  return b.every((x) => s.has(x));
}

/** Score 0–100 on option ids (language independent); a question scores only when exactly right. */
export function scoreQuiz(quiz: Quiz, answers: Record<Id, Id[]>): { score: number; passed: boolean; earned: number; total: number } {
  let earned = 0;
  let total = 0;
  for (const q of quiz.questions) {
    total += q.points;
    if (sameSet(answers[q.id] ?? [], q.correct)) earned += q.points;
  }
  const score = total > 0 ? Math.round((earned / total) * 100) : 0;
  return { score, passed: score >= quiz.passingScore, earned, total };
}

// ───────────── Availability ─────────────

export type AvailabilityCollision = { slot: SessionSlot; reason: "unavailable" | "outside" };

/** Scheduled future slots that clash with a trainer's availability template or unavailability periods. */
export function availabilityCollisions(
  trainer: Pick<Trainer, "availability" | "unavailability">,
  slots: readonly SessionSlot[],
  fromDate: ISODate,
): AvailabilityCollision[] {
  const out: AvailabilityCollision[] = [];
  for (const slot of slots) {
    if (slot.status !== "scheduled" || slot.date < fromDate) continue;
    if (trainer.unavailability.some((u) => slot.date >= u.from && slot.date <= u.to)) {
      out.push({ slot, reason: "unavailable" });
      continue;
    }
    if (trainer.availability.length === 0) continue;
    const wd = weekday(slot.date);
    const covered = trainer.availability.some((a) => a.weekday === wd && minutesOf(a.start) <= minutesOf(slot.start) && minutesOf(a.end) >= minutesOf(slot.end));
    if (!covered) out.push({ slot, reason: "outside" });
  }
  return out.sort((a, b) => a.slot.date.localeCompare(b.slot.date) || a.slot.start.localeCompare(b.slot.start));
}

/** Overlapping ranges within one weekday of the availability template. */
export function hasOverlap(ranges: readonly { start: HHmm; end: HHmm }[]): boolean {
  for (let i = 0; i < ranges.length; i++) {
    for (let j = i + 1; j < ranges.length; j++) {
      const a = ranges[i];
      const b = ranges[j];
      if (a && b && overlaps(a.start, a.end, b.start, b.end)) return true;
    }
  }
  return false;
}

// ───────────── Certificate ─────────────

export function fillTemplate(body: string, values: Record<string, string>): string {
  return body.replace(/\{\{(\w+)\}\}/g, (m, k: string) => values[k] ?? m);
}
