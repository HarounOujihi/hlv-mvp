"use client";

import { commit, newId, type CommitResult } from "@/data/actions";
import { getDB } from "@/data/store";
import type { Course, CourseStatus, Id, Lesson, Quiz, User } from "@/domain/types";
import { bundleOf, contentLocalesOf, type CourseBundle } from "./model";

/** Replace the course and its whole programme (modules, lessons, quizzes) atomically. */
export function saveBundle(user: User, b: CourseBundle, isNew: boolean): CommitResult {
  const course: Course = { ...b.course, contentLocales: contentLocalesOf(b) };
  return commit(user, { perm: "catalog.manage", action: isNew ? "course.create" : "course.update", entityType: "course", entityId: course.id, after: { code: course.code, modules: b.modules.length, lessons: b.lessons.length } }, (d) => {
    d.courses[course.id] = course;
    const keepModules = new Set(b.modules.map((m) => m.id));
    const keepLessons = new Set(b.lessons.map((l) => l.id));
    for (const m of Object.values(d.modules)) if (m.courseId === course.id && !keepModules.has(m.id)) delete d.modules[m.id];
    for (const l of Object.values(d.lessons)) {
      if (l.courseId !== course.id || keepLessons.has(l.id)) continue;
      if (l.content.kind === "quiz" && !b.quizzes[l.content.quizId]) delete d.quizzes[l.content.quizId];
      delete d.lessons[l.id];
    }
    b.modules.forEach((m, i) => (d.modules[m.id] = { ...m, order: i + 1 }));
    const orderInModule = new Map<Id, number>();
    for (const l of b.lessons) {
      const n = (orderInModule.get(l.moduleId) ?? 0) + 1;
      orderInModule.set(l.moduleId, n);
      d.lessons[l.id] = { ...l, order: n };
    }
    for (const q of Object.values(b.quizzes)) d.quizzes[q.id] = q;
  });
}

export function setCourseStatus(user: User, course: Course, status: CourseStatus): CommitResult {
  return commit(user, { perm: "catalog.manage", action: "course.status", entityType: "course", entityId: course.id, before: { status: course.status }, after: { status } }, (d) => {
    const c = d.courses[course.id];
    if (c) c.status = status;
  });
}

/** Deep copy (modules, lessons, quizzes) as a new draft; returns the new course id. */
export function duplicateCourse(user: User, course: Course): Id | null {
  const db = getDB();
  const src = bundleOf(db, course);
  const id = newId("crs");
  const codes = new Set(Object.values(db.courses).map((c) => c.code));
  let n = 2;
  while (codes.has(`${course.code}-${n}`)) n++;
  const moduleIds = new Map(src.modules.map((m) => [m.id, newId("mod")]));
  const quizzes: Record<Id, Quiz> = {};
  const lessons: Lesson[] = src.lessons.map((l) => {
    const lessonId = newId("les");
    if (l.content.kind !== "quiz") return { ...l, id: lessonId, courseId: id, moduleId: moduleIds.get(l.moduleId) ?? l.moduleId };
    const q = src.quizzes[l.content.quizId];
    const quizId = newId("quz");
    if (q) quizzes[quizId] = { ...structuredClone(q), id: quizId, courseId: id };
    return { ...l, id: lessonId, courseId: id, moduleId: moduleIds.get(l.moduleId) ?? l.moduleId, content: { kind: "quiz", quizId } };
  });
  const bundle: CourseBundle = {
    course: { ...structuredClone(course), id, code: `${course.code}-${n}`, status: "draft", ownerUserId: user.id },
    modules: src.modules.map((m) => ({ ...m, id: moduleIds.get(m.id) ?? m.id, courseId: id })),
    lessons,
    quizzes,
  };
  const res = commit(user, { perm: "catalog.manage", action: "course.duplicate", entityType: "course", entityId: id, meta: { from: course.id } }, (d) => {
    d.courses[id] = bundle.course;
    for (const m of bundle.modules) d.modules[m.id] = m;
    for (const l of bundle.lessons) d.lessons[l.id] = l;
    for (const q of Object.values(bundle.quizzes)) d.quizzes[q.id] = q;
  });
  return res.ok ? id : null;
}
