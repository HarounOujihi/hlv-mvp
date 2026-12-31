"use client";

import { useEffect, useMemo, useRef } from "react";
import { recordAudit } from "@/data/actions";
import { useUser } from "@/data/auth";
import { useScopedList, useScopedRecord, type SiteOf } from "@/data/scoped";
import { useCollection } from "@/data/store";
import type { Certificate, Enrollment, Id, Learner, SessionSlot, Trainer } from "@/domain/types";

/** Certificates carry no site: they belong to their enrolment's site. */
export const certificateSite: SiteOf<"certificates"> = (c, db) => db.enrollments[c.enrollmentId]?.siteId;

export const attendanceSite: SiteOf<"attendance"> = (a, db) => db.slots[a.slotId]?.siteId;
export const progressSite: SiteOf<"lessonProgress"> = (p, db) => db.enrollments[p.enrollmentId]?.siteId;
export const attemptSite: SiteOf<"quizAttempts"> = (q, db) => db.enrollments[q.enrollmentId]?.siteId;
export const evaluationSite: SiteOf<"evaluations"> = (e, db) => db.sessions[e.sessionId]?.siteId;

/** Trainer profile linked to the signed-in account. */
export function useMyTrainer(): Trainer | null {
  const user = useUser();
  const trainers = useCollection("trainers");
  return user.trainerId ? (trainers[user.trainerId] ?? null) : null;
}

/** Learner profile linked to the signed-in account. */
export function useMyLearner(): Learner | null {
  const user = useUser();
  const learners = useCollection("learners");
  return user.learnerId ? (learners[user.learnerId] ?? null) : null;
}

/** Slots taught by the signed-in trainer (site scope + ownership). */
export function useMySlots(): SessionSlot[] {
  const user = useUser();
  const slots = useScopedList("slots", "slot.teach");
  return useMemo(
    () => (user.trainerId ? slots.filter((s) => s.trainerId === user.trainerId).sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start)) : []),
    [slots, user.trainerId],
  );
}

/** Enrolments of the signed-in learner (site scope + ownership). */
export function useMyEnrollments(): Enrollment[] {
  const user = useUser();
  const enrollments = useScopedList("enrollments", "lms.learn");
  return useMemo(() => (user.learnerId ? enrollments.filter((e) => e.learnerId === user.learnerId) : []), [enrollments, user.learnerId]);
}

export function useMyCertificates(): Certificate[] {
  const mine = useMyEnrollments();
  const certs = useScopedList("certificates", "lms.learn", certificateSite);
  return useMemo(() => {
    const ids = new Set(mine.map((e) => e.id));
    return certs.filter((c) => ids.has(c.enrollmentId)).sort((a, b) => b.issuedAt.localeCompare(a.issuedAt));
  }, [certs, mine]);
}

/** Audits once when a deep link targets a record owned by someone else. */
export function useOwnershipAudit(denied: boolean, entityType: string, id: Id | null | undefined, siteId?: Id): void {
  const user = useUser();
  const logged = useRef<string | null>(null);
  useEffect(() => {
    if (denied && id && logged.current !== id) {
      logged.current = id;
      recordAudit(user, { action: "access.denied", entityType, entityId: id, siteId, meta: { reason: "not_owner" } });
    }
  }, [denied, entityType, id, siteId, user]);
}

export type Owned<T> = { status: "ok"; record: T } | { status: "forbidden" } | { status: "missing" };

/** Learner's own enrolment from a deep link (scope + ownership). */
export function useOwnEnrollment(id: Id | null): Owned<Enrollment> {
  const user = useUser();
  const res = useScopedRecord("enrollments", id, "lms.learn");
  const notMine = res.status === "ok" && res.record.learnerId !== user.learnerId;
  useOwnershipAudit(notMine, "enrollments", id, res.status === "ok" ? res.record.siteId : undefined);
  if (res.status !== "ok") return res;
  return notMine ? { status: "forbidden" } : res;
}

/** Trainer's own slot from a deep link (scope + ownership). */
export function useOwnSlot(id: Id | null): Owned<SessionSlot> {
  const user = useUser();
  const res = useScopedRecord("slots", id, "slot.teach");
  const notMine = res.status === "ok" && res.record.trainerId !== user.trainerId;
  useOwnershipAudit(notMine, "slots", id, res.status === "ok" ? res.record.siteId : undefined);
  if (res.status !== "ok") return res;
  return notMine ? { status: "forbidden" } : res;
}
