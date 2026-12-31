"use client";

import { useMemo } from "react";
import { useScopedList } from "@/data/scoped";
import { useDB } from "@/data/store";
import { lessonsOfCourse, statsFor, type EnrollmentStats } from "@/domain/rules/training";
import type { Course, DB, Enrollment, Lesson, LessonProgress, Session, SessionSlot } from "@/domain/types";
import { now } from "@/lib/clock";
import { localParts } from "@/lib/dates";
import { progressSite, useMyEnrollments } from "../hooks";
import { ACTIVE_ENROLLMENT } from "../logic";

export interface EnrollmentView {
  enrollment: Enrollment;
  session: Session;
  course: Course;
  stats: EnrollmentStats;
  slots: SessionSlot[];
  nextSlot?: SessionSlot;
  lastSlot?: SessionSlot;
  lessons: Lesson[];
}

export type Bucket = "progress" | "upcoming" | "done" | "pending";

/** Bucket used by "Mes formations". */
export function bucketOf(v: EnrollmentView): Bucket {
  const s = v.enrollment.status;
  if (s === "completed" || s === "failed" || v.session.status === "closed" || v.session.status === "completed") return "done";
  if (s === "pending" || s === "waitlisted") return "pending";
  return v.slots.some((x) => x.status === "done" || x.status === "in_progress") || v.stats.progressPct > 0 ? "progress" : "upcoming";
}

/** Upcoming or running slots (not cancelled, not ended) at demo time. */
export function futureSlots(slots: SessionSlot[], at: number): SessionSlot[] {
  const { date, time } = localParts(at);
  return slots.filter((s) => s.status !== "cancelled" && s.status !== "done" && (s.date > date || (s.date === date && s.end > time)));
}

export function buildView(db: DB, enrollment: Enrollment, at: number): EnrollmentView | null {
  const session = db.sessions[enrollment.sessionId];
  const course = session ? db.courses[session.courseId] : undefined;
  if (!session || !course) return null;
  const slots = Object.values(db.slots)
    .filter((s) => s.sessionId === session.id)
    .sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));
  const live = slots.filter((s) => s.status !== "cancelled");
  return {
    enrollment,
    session,
    course,
    stats: statsFor(db, enrollment),
    slots,
    nextSlot: futureSlots(slots, at)[0],
    lastSlot: live[live.length - 1],
    lessons: lessonsOfCourse(db, course.id),
  };
}

/** Learner's enrolments with their course, session, stats and next slot. */
export function useMyViews(): EnrollmentView[] {
  const db = useDB();
  const mine = useMyEnrollments();
  return useMemo(() => {
    const at = now();
    return mine
      .filter((e) => e.status !== "cancelled")
      .map((e) => buildView(db, e, at))
      .filter((v): v is EnrollmentView => v !== null)
      .sort((a, b) => a.session.startDate.localeCompare(b.session.startDate));
  }, [db, mine]);
}

/** Progress records of the learner, keyed `${enrollmentId}|${lessonId}`. */
export function useMyProgress(): Map<string, LessonProgress> {
  const mine = useMyEnrollments();
  const progress = useScopedList("lessonProgress", "lms.learn", progressSite);
  return useMemo(() => {
    const ids = new Set(mine.map((e) => e.id));
    return new Map(progress.filter((p) => ids.has(p.enrollmentId)).map((p) => [`${p.enrollmentId}|${p.lessonId}`, p]));
  }, [mine, progress]);
}

/** Evaluation unlocks once the last slot has ended (or the session is over). */
export function evaluationOpen(v: EnrollmentView, at: number): boolean {
  if (!ACTIVE_ENROLLMENT[v.enrollment.status]) return false;
  if (v.session.status === "completed" || v.session.status === "closed") return true;
  const last = v.lastSlot;
  if (!last) return false;
  const { date, time } = localParts(at);
  return last.date < date || (last.date === date && last.end <= time);
}
