import type { ISODate, Lesson, LessonProgress, Quiz, QuizAttempt } from "@/domain/types";
import { addDays, minutesOf, toHHmm } from "@/lib/dates";
import type { Rng } from "@/lib/rng";
import { DEMO_TODAY, at, pad, type SeedCtx } from "./ctx";
import type { TrainingPlan } from "./sessions";

const PERSONAS = ["lrn_hm_001", "lrn_ss_001"];
const YESTERDAY = addDays(DEMO_TODAY, -1);

/** Answers reaching exactly `correctCount` right questions. */
function answer(rng: Rng, quiz: Quiz, correctCount: number): QuizAttempt["answers"] {
  const right = new Set(rng.shuffle(quiz.questions.map((q) => q.id)).slice(0, correctCount));
  const out: QuizAttempt["answers"] = {};
  for (const q of quiz.questions) {
    if (right.has(q.id)) out[q.id] = [...q.correct];
    else out[q.id] = [rng.pick(q.options.filter((o) => !q.correct.includes(o.id))).id];
  }
  return out;
}

export function buildLearning(ctx: SeedCtx, plan: TrainingPlan): void {
  const { db, rng } = ctx;
  const lessonsByCourse = new Map<string, Lesson[]>();
  for (const l of Object.values(db.lessons)) lessonsByCourse.set(l.courseId, [...(lessonsByCourse.get(l.courseId) ?? []), l]);
  // First slot date covering each lesson, per session.
  const lessonDate = new Map<string, ISODate>();
  const slotCount = new Map<string, { total: number; done: number }>();
  for (const s of Object.values(db.slots)) {
    const c = slotCount.get(s.sessionId) ?? { total: 0, done: 0 };
    c.total++;
    if (s.status === "done") c.done++;
    slotCount.set(s.sessionId, c);
    for (const lid of s.lessonIds) {
      const k = `${s.sessionId}|${lid}`;
      const prev = lessonDate.get(k);
      if (!prev || s.date < prev) lessonDate.set(k, s.date);
    }
  }

  for (const e of Object.values(db.enrollments)) {
    if (e.status !== "in_progress") continue;
    const session = db.sessions[e.sessionId]!;
    const lessons = lessonsByCourse.get(session.courseId) ?? [];
    if (!lessons.length) continue;
    const finished = session.status === "completed" || session.status === "closed";
    const persona = PERSONAS.includes(e.learnerId);
    let completed: Lesson[];
    let current: Lesson | undefined;
    if (e.learnerId === "lrn_hm_001" && session.courseId === "crs_hyg100") {
      // Rami: 5/8 lessons (62 %), intro video paused mid-way, final quiz pending.
      completed = lessons.slice(1, 6);
      current = lessons[0];
    } else if (finished) {
      const skip = !persona && rng.chance(0.35) ? rng.pick(lessons.filter((l) => l.type !== "quiz")) : undefined;
      completed = lessons.filter((l) => l !== skip);
    } else {
      const c = slotCount.get(session.id) ?? { total: 1, done: 0 };
      const pct = Math.min(0.8, Math.max(0.1, c.done / c.total + (rng.next() - 0.5) * 0.3));
      const k = Math.max(1, Math.round(pct * lessons.length));
      completed = lessons.slice(0, k);
      current = lessons[k];
    }

    const enrKey = e.id.slice(4);
    const lessonNo = (l: Lesson) => pad(lessons.indexOf(l) + 1, 2);
    const dateOf = (l: Lesson): ISODate => {
      const d = lessonDate.get(`${session.id}|${l.id}`) ?? session.startDate;
      return d > YESTERDAY ? YESTERDAY : d;
    };
    for (const l of completed) {
      const d = dateOf(l);
      const doneAt = at(d, toHHmm(rng.int(17 * 60, 22 * 60)));
      const lp: LessonProgress = { id: `lp_${enrKey}_${lessonNo(l)}`, enrollmentId: e.id, lessonId: l.id, status: "completed" };
      // Timestamps are kept for current sessions only (localStorage budget).
      if (!finished) lp.completedAt = doneAt;
      db.lessonProgress[lp.id] = lp;
      if (l.content.kind !== "quiz") continue;
      const quiz = db.quizzes[l.content.quizId]!;
      const n = quiz.questions.length;
      const passMin = Math.ceil((quiz.passingScore / 100) * n);
      const profile = plan.profiles.get(e.id) ?? "good";
      const firstFail = !persona && rng.chance(profile === "good" ? 0.08 : 0.25);
      const attempts: number[] = [];
      if (firstFail) {
        attempts.push(rng.int(Math.max(0, passMin - 3), passMin - 1));
        attempts.push(rng.chance(0.9) ? rng.int(passMin, n) : passMin - 1);
      } else {
        attempts.push(rng.int(passMin, n));
        if (!persona && rng.chance(0.12) && attempts[0]! < n) attempts.push(rng.int(attempts[0]!, n));
      }
      let best = 0;
      attempts.forEach((correct, i) => {
        const day = addDays(d, i) > YESTERDAY ? YESTERDAY : addDays(d, i);
        const startMin = minutesOf(doneAt.slice(11, 16)) - 15;
        const score = Math.round((correct / n) * 100);
        best = Math.max(best, score);
        const qa: QuizAttempt = {
          id: `qa_${enrKey}_${quiz.id.split("_").pop()}_${i + 1}`,
          enrollmentId: e.id,
          quizId: quiz.id,
          startedAt: at(day, toHHmm(startMin)),
          submittedAt: at(day, toHHmm(startMin + rng.int(6, 14))),
          answers: answer(rng, quiz, correct),
          score,
          passed: score >= quiz.passingScore,
        };
        db.quizAttempts[qa.id] = qa;
      });
      if (quiz.id.endsWith("_final")) e.finalScore = best;
    }
    if (current) {
      const lp: LessonProgress = {
        id: `lp_${enrKey}_${lessonNo(current)}`,
        enrollmentId: e.id,
        lessonId: current.id,
        status: "in_progress",
        startedAt: at(YESTERDAY, toHHmm(rng.int(18 * 60, 21 * 60))),
      };
      // The bundled demo video lasts 8 s: resume points stay inside it.
      if (current.type === "video") lp.lastPositionSec = rng.int(2, 6);
      db.lessonProgress[lp.id] = lp;
    }
  }
}
