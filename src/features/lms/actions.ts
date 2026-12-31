"use client";

// Write paths of the trainer portal, learner LMS and client view. Audited writes go through `commit`;
// only `touchLesson` (lesson opened / video position) uses `mutateDB` without an audit entry.
import { appendNotification, commit, newId, usersWith, type CommitResult } from "@/data/actions";
import { getDB, mutateDB } from "@/data/store";
import { can } from "@/domain/permissions";
import type {
  Attendance, AttendanceStatus, Enrollment, Evaluation, Id, Learner, LessonProgress, Quiz, QuizAttempt, Session, SessionSlot, Trainer, User,
} from "@/domain/types";
import { now, nowISO, today } from "@/lib/clock";
import { attendanceOf, availabilityCollisions, lateness, scoreQuiz, type CheckInResult } from "./logic";

// ───────────── Trainer: slot lifecycle ─────────────

export function startSlot(user: User, slot: SessionSlot): CommitResult {
  return commit(
    user,
    { perm: "slot.teach", action: "slot.start", entityType: "slot", entityId: slot.id, siteId: slot.siteId, before: { status: slot.status }, after: { status: "in_progress" } },
    (d) => {
      const s = d.slots[slot.id];
      if (!s) return;
      s.status = "in_progress";
      s.trainerCheckInAt = nowISO();
      // Not a security boundary in the MVP (plans/06 §D2): a random per-slot salt for the rotating code.
      s.attendanceSecret ??= Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10);
    },
  );
}

function writeAttendance(
  d: { attendance: Record<Id, Attendance> },
  slot: SessionSlot,
  enrollment: Enrollment,
  status: AttendanceStatus,
  method: Attendance["method"],
  by: Id,
  minutesLate?: number,
): void {
  const existing = Object.values(d.attendance).find((a) => a.slotId === slot.id && a.enrollmentId === enrollment.id);
  const at = nowISO();
  if (existing) {
    existing.status = status;
    existing.method = method;
    existing.markedBy = by;
    existing.markedAt = at;
    if (status === "late") existing.minutesLate = minutesLate ?? 0;
    else delete existing.minutesLate;
    return;
  }
  const id = newId("att");
  const rec: Attendance = { id, slotId: slot.id, sessionId: slot.sessionId, enrollmentId: enrollment.id, learnerId: enrollment.learnerId, status, method, markedBy: by, markedAt: at, corrections: [] };
  if (status === "late") rec.minutesLate = minutesLate ?? 0;
  d.attendance[id] = rec;
}

export function markAttendance(user: User, slot: SessionSlot, enrollment: Enrollment, status: AttendanceStatus): CommitResult {
  const before = attendanceOf(getDB(), slot.id, enrollment.id);
  const minutesLate = status === "late" ? Math.max(0, lateness(slot, now(), 0).minutesLate) : undefined;
  return commit(
    user,
    {
      perm: "attendance.mark", action: "attendance.mark", entityType: "attendance", entityId: before?.id, siteId: slot.siteId,
      before: before ? { status: before.status } : null, after: { status }, meta: { slotId: slot.id, learnerId: enrollment.learnerId },
    },
    (d) => writeAttendance(d, slot, enrollment, status, "manual", user.id, minutesLate),
  );
}

/** "Tous présents": marks every learner without a record as present. */
export function markAllPresent(user: User, slot: SessionSlot, roster: Enrollment[]): CommitResult {
  const db = getDB();
  const todo = roster.filter((e) => !attendanceOf(db, slot.id, e.id));
  return commit(
    user,
    { perm: "attendance.mark", action: "attendance.mark_all", entityType: "slot", entityId: slot.id, siteId: slot.siteId, meta: { count: todo.length } },
    (d) => {
      for (const e of todo) writeAttendance(d, slot, e, "present", "manual", user.id);
    },
  );
}

/** Close: unmarked learners become absent, attendance is locked, the slot is done. */
export function closeSlot(user: User, slot: SessionSlot, roster: Enrollment[]): CommitResult {
  const db = getDB();
  const unmarked = roster.filter((e) => !attendanceOf(db, slot.id, e.id));
  return commit(
    user,
    {
      perm: "slot.teach", action: "slot.close", entityType: "slot", entityId: slot.id, siteId: slot.siteId,
      before: { status: slot.status }, after: { status: "done" }, meta: { autoAbsent: unmarked.length },
    },
    (d) => {
      for (const e of unmarked) writeAttendance(d, slot, e, "absent", "manual", user.id);
      const s = d.slots[slot.id];
      if (!s) return;
      const at = nowISO();
      s.status = "done";
      s.attendanceClosedAt = at;
      s.trainerCheckOutAt = at;
      for (const e of roster) {
        const en = d.enrollments[e.id];
        if (en?.status === "validated") en.status = "in_progress";
      }
    },
  );
}

export function saveSlotNotes(user: User, slot: SessionSlot, notes: string): CommitResult {
  return commit(
    user,
    { perm: "slot.teach", action: "slot.notes", entityType: "slot", entityId: slot.id, siteId: slot.siteId, before: slot.notes ?? null, after: notes },
    (d) => {
      const s = d.slots[slot.id];
      if (s) s.notes = notes || undefined;
    },
  );
}

/** Adds an unplanned lesson to the slot programme. */
export function addLessonToSlot(user: User, slot: SessionSlot, lessonId: Id): CommitResult {
  return commit(
    user,
    { perm: "slot.teach", action: "slot.lesson_add", entityType: "slot", entityId: slot.id, siteId: slot.siteId, after: { lessonId } },
    (d) => {
      const s = d.slots[slot.id];
      if (s && !s.lessonIds.includes(lessonId)) s.lessonIds.push(lessonId);
    },
  );
}

function upsertProgressDraft(d: { lessonProgress: Record<Id, LessonProgress> }, enrollmentId: Id, lessonId: Id, patch: { complete?: boolean; lastPositionSec?: number }): void {
  const at = nowISO();
  let p = Object.values(d.lessonProgress).find((x) => x.enrollmentId === enrollmentId && x.lessonId === lessonId);
  if (!p) {
    const id = newId("lp");
    p = { id, enrollmentId, lessonId, status: "in_progress", startedAt: at };
    d.lessonProgress[id] = p;
  }
  if (patch.lastPositionSec != null) p.lastPositionSec = patch.lastPositionSec;
  if (patch.complete && p.status !== "completed") {
    p.status = "completed";
    p.completedAt = at;
  }
}

/** In-person / live lesson covered: completes it for the learners present in this slot. */
export function coverLesson(user: User, slot: SessionSlot, lessonId: Id, enrollmentIds: Id[]): CommitResult {
  return commit(
    user,
    { perm: "slot.teach", action: "slot.lesson_covered", entityType: "slot", entityId: slot.id, siteId: slot.siteId, after: { lessonId, learners: enrollmentIds.length } },
    (d) => {
      const s = d.slots[slot.id];
      if (s && !s.lessonIds.includes(lessonId)) s.lessonIds.push(lessonId);
      for (const id of enrollmentIds) upsertProgressDraft(d, id, lessonId, { complete: true });
    },
  );
}

// ───────────── Trainer: availability ─────────────

export function updateAvailability(
  user: User,
  trainer: Trainer,
  next: Pick<Trainer, "availability" | "unavailability">,
  action: "trainer.availability" | "trainer.unavailability_add" | "trainer.unavailability_remove",
): { result: CommitResult; collisions: number } {
  const db = getDB();
  const mine = Object.values(db.slots).filter((s) => s.trainerId === trainer.id);
  const from = today();
  const beforeIds = new Set(availabilityCollisions(trainer, mine, from).map((c) => c.slot.id));
  const fresh = availabilityCollisions(next, mine, from).filter((c) => !beforeIds.has(c.slot.id));
  const bySite = new Map<Id, SessionSlot[]>();
  for (const c of fresh) bySite.set(c.slot.siteId, [...(bySite.get(c.slot.siteId) ?? []), c.slot]);
  const recipients = [...bySite.entries()].flatMap(([siteId, slots]) => usersWith("trainer.manage", siteId).filter((u) => u.id !== user.id).map((u) => ({ u, slots })));
  const trainerName = `${trainer.firstName} ${trainer.lastName}`;
  const result = commit(
    user,
    {
      perm: "trainer.availability_self", action, entityType: "trainer", entityId: trainer.id, siteId: trainer.siteIds[0],
      before: { availability: trainer.availability, unavailability: trainer.unavailability }, after: next, meta: { collisions: fresh.length },
    },
    (d) => {
      const t = d.trainers[trainer.id];
      if (!t) return;
      t.availability = next.availability;
      t.unavailability = next.unavailability;
      const seen = new Set<Id>();
      for (const { u, slots } of recipients) {
        if (seen.has(u.id)) continue;
        seen.add(u.id);
        const first = slots[0];
        appendNotification(d, {
          userId: u.id,
          type: "trainer.availability_conflict",
          title: { key: "lms.notif.availabilityConflictTitle", params: { trainer: trainerName } },
          body: { key: "lms.notif.availabilityConflictBody", params: { trainer: trainerName, count: slots.length, date: first?.date ?? "" } },
          link: `/training/trainer/?id=${trainer.id}`,
          severity: "warning",
        });
      }
    },
  );
  return { result, collisions: fresh.length };
}

// ───────────── Learner ─────────────

/** Writes the learner's own attendance after a successful code / QR validation. */
export function checkIn(user: User, res: Extract<CheckInResult, { ok: true }>, method: "qr" | "code"): { result: CommitResult; status: "present" | "late"; minutesLate: number } {
  const db = getDB();
  const grace = db.sites[res.slot.siteId]?.settings.attendanceGraceMinutes ?? 10;
  const { late, minutesLate } = lateness(res.slot, now(), grace);
  const status = late ? "late" : "present";
  const result = commit(
    user,
    {
      perm: "lms.learn", action: "attendance.check_in", entityType: "attendance", entityId: res.existing?.id, siteId: res.slot.siteId,
      before: res.existing ? { status: res.existing.status } : null, after: { status, method }, meta: { slotId: res.slot.id },
    },
    (d) => writeAttendance(d, res.slot, res.enrollment, status, method, user.id, minutesLate),
  );
  return { result, status, minutesLate };
}

/** Lesson completion: audited. */
export function completeLesson(user: User, enrollment: Enrollment, lessonId: Id): CommitResult {
  return commit(
    user,
    { perm: "lms.learn", action: "lms.lesson_complete", entityType: "lessonProgress", siteId: enrollment.siteId, meta: { enrollmentId: enrollment.id, lessonId } },
    (d) => upsertProgressDraft(d, enrollment.id, lessonId, { complete: true }),
  );
}

/**
 * High-frequency, non-sensitive progress (lesson opened, video position): written without an
 * audit entry so the log and the persisted diff are not flooded. Still limited to the learner's own site scope.
 */
export function touchLesson(user: User, enrollment: Enrollment, lessonId: Id, lastPositionSec?: number): void {
  if (!can(user, "lms.learn", enrollment.siteId) || enrollment.learnerId !== user.learnerId) return;
  mutateDB((d) => upsertProgressDraft(d, enrollment.id, lessonId, { lastPositionSec }));
}

export function submitQuiz(user: User, enrollment: Enrollment, quiz: Quiz, lessonId: Id, answers: Record<Id, Id[]>, startedAt: string): { result: CommitResult; attempt: QuizAttempt } {
  const { score, passed } = scoreQuiz(quiz, answers);
  const attempt: QuizAttempt = { id: newId("qa"), enrollmentId: enrollment.id, quizId: quiz.id, startedAt, submittedAt: nowISO(), answers, score, passed };
  const result = commit(
    user,
    { perm: "lms.learn", action: "lms.quiz_submit", entityType: "quizAttempt", entityId: attempt.id, siteId: enrollment.siteId, after: { score, passed } },
    (d) => {
      d.quizAttempts[attempt.id] = attempt;
      upsertProgressDraft(d, enrollment.id, lessonId, { complete: passed });
    },
  );
  return { result, attempt };
}

export function requestEnrollment(user: User, learner: Learner, session: Session): CommitResult {
  const managers = usersWith("enrollment.manage", session.siteId);
  const name = `${learner.firstName} ${learner.lastName}`;
  const id = newId("enr");
  return commit(
    user,
    { perm: "enrollment.self", action: "enrollment.request", entityType: "enrollment", entityId: id, siteId: session.siteId, after: { sessionId: session.id, status: "pending" } },
    (d) => {
      d.enrollments[id] = { id, sessionId: session.id, learnerId: learner.id, siteId: session.siteId, source: "online", status: "pending", requestedAt: nowISO() };
      for (const m of managers) {
        appendNotification(d, {
          userId: m.id,
          type: "enrollment.requested",
          title: { key: "lms.notif.enrollRequestTitle" },
          body: { key: "lms.notif.enrollRequestBody", params: { learner: name, session: session.code } },
          link: `/training/session/?id=${session.id}`,
        });
      }
    },
  );
}

export function submitEvaluation(user: User, enrollment: Enrollment, ratings: Evaluation["ratings"], comment: string): CommitResult {
  const id = newId("evl");
  return commit(
    user,
    { perm: "lms.learn", action: "evaluation.submit", entityType: "evaluation", entityId: id, siteId: enrollment.siteId, after: ratings },
    (d) => {
      if (Object.values(d.evaluations).some((e) => e.enrollmentId === enrollment.id)) return;
      const ev: Evaluation = { id, sessionId: enrollment.sessionId, enrollmentId: enrollment.id, ratings, submittedAt: nowISO() };
      if (comment.trim()) ev.comment = comment.trim();
      d.evaluations[id] = ev;
    },
  );
}
