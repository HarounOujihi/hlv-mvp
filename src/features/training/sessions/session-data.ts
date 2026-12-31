"use client";

import { useMemo } from "react";
import { appendNotification, commit, newId, type CommitResult } from "@/data/actions";
import { getDB, useDB, values } from "@/data/store";
import { can } from "@/domain/permissions";
import { certificateEligibility, SEAT_STATUSES, statsFor, type Eligibility, type EnrollmentStats } from "@/domain/rules/training";
import type { Attendance, AttendanceStatus, Certificate, Course, DB, Enrollment, Id, Learner, Session, SessionSlot, SessionStatus, User } from "@/domain/types";
import { nowISO, today } from "@/lib/clock";
import { addDays } from "@/lib/dates";
import { notifyLearners, notifyTrainer } from "../shared/actions";
import { certificateNumber, effectiveStatus, hasQuiz, slotHours, verificationCode } from "../shared/lib";

export interface ParticipantRow {
  enrollment: Enrollment;
  learner: Learner | undefined;
  stats: EnrollmentStats;
  eligibility: Eligibility | null;
  certificate: Certificate | undefined;
}

export interface SessionData {
  course: Course | undefined;
  status: SessionStatus;
  slots: SessionSlot[];
  activeSlots: SessionSlot[];
  doneSlots: SessionSlot[];
  enrollments: Enrollment[];
  seated: Enrollment[];
  waitlist: Enrollment[];
  pending: Enrollment[];
  participants: ParticipantRow[];
  attendance: Attendance[];
  attendanceRate: number | null;
  avgProgress: number | null;
  quiz: boolean;
  nextSlot: SessionSlot | undefined;
  hoursPlanned: number;
  hoursDone: number;
}

const chrono = (a: SessionSlot, b: SessionSlot) => (a.date + a.start).localeCompare(b.date + b.start);

export function computeSessionData(db: DB, session: Session, day: string): SessionData {
  const course = db.courses[session.courseId];
  const slots = values(db.slots).filter((s) => s.sessionId === session.id).sort(chrono);
  const activeSlots = slots.filter((s) => s.status !== "cancelled");
  const doneSlots = slots.filter((s) => s.status === "done");
  const enrollments = values(db.enrollments).filter((e) => e.sessionId === session.id).sort((a, b) => a.requestedAt.localeCompare(b.requestedAt));
  const seated = enrollments.filter((e) => SEAT_STATUSES[e.status]);
  const attendance = values(db.attendance).filter((a) => a.sessionId === session.id);
  const quiz = course ? hasQuiz(db, course.id) : false;
  const certs = values(db.certificates);
  const participants = enrollments.map((e) => {
    const stats = statsFor(db, e);
    return {
      enrollment: e,
      learner: db.learners[e.learnerId],
      stats,
      eligibility: course && SEAT_STATUSES[e.status] ? certificateEligibility(course, stats, quiz) : null,
      certificate: e.certificateId ? db.certificates[e.certificateId] : certs.find((c) => c.enrollmentId === e.id),
    };
  });
  const doneIds = new Set(doneSlots.map((s) => s.id));
  const onDone = attendance.filter((a) => doneIds.has(a.slotId));
  const presentish = onDone.filter((a) => a.status === "present" || a.status === "late").length;
  const progress = participants.filter((p) => SEAT_STATUSES[p.enrollment.status]).map((p) => p.stats.progressPct);
  const hours = (list: SessionSlot[]) => list.reduce((h, s) => h + slotHours(s), 0);
  return {
    course,
    status: effectiveStatus(session, day),
    slots,
    activeSlots,
    doneSlots,
    enrollments,
    seated,
    waitlist: enrollments.filter((e) => e.status === "waitlisted"),
    pending: enrollments.filter((e) => e.status === "pending"),
    participants,
    attendance,
    attendanceRate: onDone.length ? presentish / onDone.length : null,
    avgProgress: progress.length ? progress.reduce((a, b) => a + b, 0) / progress.length : null,
    quiz,
    nextSlot: activeSlots.find((s) => s.status !== "done" && s.date >= day),
    hoursPlanned: hours(activeSlots),
    hoursDone: hours(doneSlots),
  };
}

export function useSessionData(session: Session): SessionData {
  const db = useDB();
  const day = today();
  return useMemo(() => computeSessionData(db, session, day), [db, session, day]);
}

// ───────────── Session lifecycle ─────────────
export function transitionSession(user: User, session: Session, to: SessionStatus): CommitResult {
  return commit(user, { perm: "session.manage", action: "session.status", entityType: "session", entityId: session.id, siteId: session.siteId, before: { status: session.status }, after: { status: to } }, (d) => {
    const s = d.sessions[session.id];
    if (!s) return;
    s.status = to;
    s.enrollmentOpen = to === "open";
    if (to === "open") {
      notifyTrainer(d, s.leadTrainerId, { type: "session.open", title: { key: "training.notif.openTitle" }, body: { key: "training.notif.openBody", params: { code: s.code } }, link: "/teach/sessions/" });
    }
  });
}

export function cancelSession(user: User, session: Session, reason: string): CommitResult {
  return commit(user, { perm: "session.manage", action: "session.cancel", entityType: "session", entityId: session.id, siteId: session.siteId, before: { status: session.status }, after: { status: "cancelled" }, reason }, (d) => {
    const s = d.sessions[session.id];
    if (!s) return;
    s.status = "cancelled";
    s.cancellationReason = reason;
    s.enrollmentOpen = false;
    for (const slot of Object.values(d.slots)) {
      if (slot.sessionId === session.id && slot.status === "scheduled") {
        slot.status = "cancelled";
        slot.cancelReason = reason;
      }
    }
    const msg = { type: "session.cancelled", title: { key: "training.notif.sessionCancelledTitle" }, body: { key: "training.notif.sessionCancelledBody", params: { code: s.code } }, link: "/learn/courses/", severity: "warning" as const };
    notifyLearners(d, session.id, msg, true);
    for (const id of new Set([s.leadTrainerId, ...s.coTrainerIds])) notifyTrainer(d, id, { ...msg, link: "/teach/sessions/" });
  });
}

/** Close (plans/06 §B4): completed/failed per rules, certificates for eligible learners, report frozen. */
export function closeSession(user: User, session: Session, data: SessionData): CommitResult {
  const issue = can(user, "certificate.issue", session.siteId);
  const site = getDB().sites[session.siteId];
  const year = today().slice(0, 4);
  const results = data.participants.filter((p) => p.eligibility && p.enrollment.status !== "cancelled" && p.enrollment.status !== "no_show");
  return commit(
    user,
    {
      perm: "session.close",
      action: "session.close",
      entityType: "session",
      entityId: session.id,
      siteId: session.siteId,
      before: { status: session.status },
      after: { status: "closed", completed: results.filter((p) => p.eligibility?.eligible).length, failed: results.filter((p) => !p.eligibility?.eligible).length },
    },
    (d) => {
      const s = d.sessions[session.id];
      if (!s) return;
      s.status = "closed";
      s.closedAt = nowISO();
      s.closedBy = user.id;
      s.enrollmentOpen = false;
      const numbers = Object.values(d.certificates).map((c) => c.number);
      const template = data.course?.certificateTemplateId ?? Object.keys(d.certificateTemplates)[0] ?? "";
      for (const p of results) {
        const e = d.enrollments[p.enrollment.id];
        if (!e) continue;
        const eligible = !!p.eligibility?.eligible;
        e.status = eligible ? "completed" : "failed";
        if (p.stats.bestScore != null) e.finalScore = p.stats.bestScore;
        if (eligible && issue && !p.certificate && site) {
          const id = newId("crt");
          const number = certificateNumber(site.code, year, numbers);
          numbers.push(number);
          d.certificates[id] = { id, enrollmentId: e.id, number, issuedAt: nowISO(), issuedBy: user.id, templateId: template, status: "issued", verificationCode: verificationCode(`${id}|${number}`) };
          e.certificateId = id;
          const userId = d.learners[e.learnerId]?.userId;
          if (userId) appendNotification(d, { userId, type: "certificate.issued", title: { key: "training.notif.certificateTitle" }, body: { key: "training.notif.certificateBody", params: { code: s.code } }, link: `/learn/certificate/?id=${id}` });
        }
      }
    },
  );
}

export function issueCertificate(user: User, session: Session, enrollment: Enrollment): CommitResult {
  const site = getDB().sites[session.siteId];
  return commit(user, { perm: "certificate.issue", action: "certificate.issue", entityType: "enrollment", entityId: enrollment.id, siteId: session.siteId }, (d) => {
    const e = d.enrollments[enrollment.id];
    if (!e || !site) return;
    const id = newId("crt");
    const number = certificateNumber(site.code, today().slice(0, 4), Object.values(d.certificates).map((c) => c.number));
    const course = d.courses[session.courseId];
    d.certificates[id] = { id, enrollmentId: e.id, number, issuedAt: nowISO(), issuedBy: user.id, templateId: course?.certificateTemplateId ?? Object.keys(d.certificateTemplates)[0] ?? "", status: "issued", verificationCode: verificationCode(`${id}|${number}`) };
    e.certificateId = id;
    e.status = "completed";
    const userId = d.learners[e.learnerId]?.userId;
    if (userId) appendNotification(d, { userId, type: "certificate.issued", title: { key: "training.notif.certificateTitle" }, body: { key: "training.notif.certificateBody", params: { code: session.code } }, link: `/learn/certificate/?id=${id}` });
  });
}

// ───────────── Enrolments ─────────────
export function enrollLearners(user: User, session: Session, learnerIds: Id[], source: Enrollment["source"]): CommitResult {
  return commit(user, { perm: "enrollment.manage", action: "enrollment.add", entityType: "session", entityId: session.id, siteId: session.siteId, after: { learners: learnerIds.length, source } }, (d) => {
    const s = d.sessions[session.id];
    if (!s) return;
    let taken = Object.values(d.enrollments).filter((e) => e.sessionId === s.id && SEAT_STATUSES[e.status]).length;
    for (const learnerId of learnerIds) {
      if (Object.values(d.enrollments).some((e) => e.sessionId === s.id && e.learnerId === learnerId && e.status !== "cancelled")) continue;
      const id = newId("enr");
      const seat = taken < s.capacity;
      if (seat) taken++;
      d.enrollments[id] = { id, sessionId: s.id, learnerId, siteId: s.siteId, source, status: seat ? "validated" : "waitlisted", requestedAt: nowISO(), ...(seat ? { validatedAt: nowISO(), validatedBy: user.id } : {}) };
      const userId = d.learners[learnerId]?.userId;
      if (userId) appendNotification(d, { userId, type: "enrollment.validated", title: { key: seat ? "training.notif.enrolledTitle" : "training.notif.waitlistedTitle" }, body: { key: "training.notif.enrolledBody", params: { code: s.code } }, link: "/learn/courses/" });
    }
    if (taken >= s.capacity && s.status === "open") s.status = "full";
  });
}

export function setEnrollmentStatus(user: User, session: Session, enrollment: Enrollment, to: "validated" | "waitlisted" | "cancelled", reason?: string): CommitResult {
  return commit(
    user,
    { perm: "enrollment.manage", action: `enrollment.${to === "validated" ? "validate" : to === "waitlisted" ? "waitlist" : "cancel"}`, entityType: "enrollment", entityId: enrollment.id, siteId: session.siteId, before: { status: enrollment.status }, after: { status: to }, reason },
    (d) => {
      const e = d.enrollments[enrollment.id];
      const s = d.sessions[session.id];
      if (!e || !s) return;
      e.status = to;
      if (to === "validated") {
        e.validatedAt = nowISO();
        e.validatedBy = user.id;
      }
      const taken = Object.values(d.enrollments).filter((x) => x.sessionId === s.id && SEAT_STATUSES[x.status]).length;
      if (taken >= s.capacity && s.status === "open") s.status = "full";
      if (taken < s.capacity && s.status === "full") s.status = "open";
      const userId = d.learners[e.learnerId]?.userId;
      const title = to === "validated" ? "training.notif.enrolledTitle" : to === "waitlisted" ? "training.notif.waitlistedTitle" : "training.notif.enrollmentCancelledTitle";
      if (userId) appendNotification(d, { userId, type: `enrollment.${to}`, title: { key: title }, body: { key: "training.notif.enrolledBody", params: { code: s.code } }, link: "/learn/courses/" });
    },
  );
}

// ───────────── Attendance ─────────────
export function markAttendance(user: User, session: Session, slot: SessionSlot, enrollment: Enrollment, status: AttendanceStatus, reason?: string): CommitResult {
  const closed = !!slot.attendanceClosedAt || session.status === "closed";
  const existing = Object.values(getDB().attendance).find((a) => a.slotId === slot.id && a.enrollmentId === enrollment.id);
  return commit(
    user,
    { perm: closed ? "attendance.correct" : "attendance.mark", action: closed ? "attendance.correct" : "attendance.mark", entityType: "attendance", entityId: existing?.id ?? slot.id, siteId: session.siteId, before: existing ? { status: existing.status } : undefined, after: { status, learnerId: enrollment.learnerId, slotId: slot.id }, reason },
    (d) => {
      const rec = existing ? d.attendance[existing.id] : undefined;
      if (rec) {
        if (closed && reason) rec.corrections.push({ field: "status", before: rec.status, after: status, reason, by: user.id, at: nowISO(), status: "approved", approvedBy: user.id });
        rec.status = status;
        rec.markedBy = user.id;
        rec.markedAt = nowISO();
      } else {
        const id = newId("att");
        d.attendance[id] = {
          id, slotId: slot.id, sessionId: session.id, enrollmentId: enrollment.id, learnerId: enrollment.learnerId, status, method: "manual", markedBy: user.id, markedAt: nowISO(),
          corrections: closed && reason ? [{ field: "status", before: null, after: status, reason, by: user.id, at: nowISO(), status: "approved", approvedBy: user.id }] : [],
        };
      }
    },
  );
}

/** Evaluation window: 7 days after the last slot. */
export const evaluationWindowEnd = (data: SessionData, session: Session) => addDays(data.activeSlots[data.activeSlots.length - 1]?.date ?? session.endDate, 7);
