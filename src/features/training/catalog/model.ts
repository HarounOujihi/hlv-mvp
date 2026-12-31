import type { Course, CourseModule, DB, Id, Lesson, LessonContent, LessonType, Locale, LocalizedText, Quiz } from "@/domain/types";

export interface CourseBundle {
  course: Course;
  modules: CourseModule[];
  lessons: Lesson[];
  quizzes: Record<Id, Quiz>;
}

export function bundleOf(db: DB, course: Course): CourseBundle {
  const modules = Object.values(db.modules).filter((m) => m.courseId === course.id).sort((a, b) => a.order - b.order);
  const lessons = Object.values(db.lessons).filter((l) => l.courseId === course.id).sort((a, b) => a.order - b.order);
  const quizzes: Record<Id, Quiz> = {};
  for (const l of lessons) if (l.content.kind === "quiz") {
    const q = db.quizzes[l.content.quizId];
    if (q) quizzes[q.id] = q;
  }
  return { course, modules, lessons, quizzes };
}

// ───────────── Lesson text fields (FR in `content`, EN/AR in `translations`) ─────────────
type TextField = "markdown" | "note" | "instructions" | "transcript";

const TEXT_FIELD: Partial<Record<LessonType, TextField>> = { article: "markdown", in_person: "note", assignment: "instructions", video: "transcript" };

function read(content: LessonContent | undefined, field: TextField): string | undefined {
  if (!content) return undefined;
  const v = (content as Record<string, unknown>)[field];
  return typeof v === "string" && v ? v : undefined;
}

export function lessonText(lesson: Lesson): LocalizedText | null {
  const field = TEXT_FIELD[lesson.type];
  if (!field) return null;
  return { fr: read(lesson.content, field) ?? "", en: read(lesson.translations?.en, field), ar: read(lesson.translations?.ar, field) };
}

export function withLessonText(lesson: Lesson, text: LocalizedText): Lesson {
  const field = TEXT_FIELD[lesson.type];
  if (!field) return lesson;
  const content = { ...lesson.content, [field]: text.fr } as LessonContent;
  const translations: Lesson["translations"] = {};
  for (const lc of ["en", "ar"] as const) {
    const v = text[lc];
    if (v) translations[lc] = { ...content, [field]: v } as LessonContent;
  }
  return { ...lesson, content, translations: Object.keys(translations).length ? translations : undefined };
}

export function defaultContent(type: LessonType, quizId: Id): LessonContent {
  switch (type) {
    case "video":
      return { kind: "video", url: VIDEO_ASSETS[0] ?? "", posterUrl: POSTER_ASSET };
    case "pdf":
      return { kind: "pdf", url: PDF_ASSETS[0]?.url ?? "", pages: 1 };
    case "article":
      return { kind: "article", markdown: "" };
    case "quiz":
      return { kind: "quiz", quizId };
    case "assignment":
      return { kind: "assignment", instructions: "", dueOffsetDays: 7 };
    case "live":
      return { kind: "live" };
    case "in_person":
      return { kind: "in_person", note: "" };
  }
}

/** Bundled demo assets (public/demo-assets). */
export const VIDEO_ASSETS = ["/demo-assets/lesson-video.mp4"];
export const POSTER_ASSET = "/demo-assets/lesson-poster.svg";
export const PDF_ASSETS = [
  { url: "/demo-assets/haccp-memo.pdf", name: "haccp-memo.pdf" },
  { url: "/demo-assets/service-checklist.pdf", name: "service-checklist.pdf" },
  { url: "/demo-assets/excel-guide.pdf", name: "excel-guide.pdf" },
];

// ───────────── Language coverage & publish rules ─────────────
const has = (t: LocalizedText | undefined, lc: Locale) => !!t && !!(lc === "fr" ? t.fr : t[lc]);

function quizTexts(q: Quiz): LocalizedText[] {
  return [q.title, ...q.questions.flatMap((x) => [x.prompt, ...x.options.map((o) => o.label), ...(x.explanation ? [x.explanation] : [])])];
}

/** Share of translatable texts available per language (course, modules, lessons, quizzes). */
export function languageCoverage(b: CourseBundle): Record<Locale, number> {
  const texts: LocalizedText[] = [b.course.title, b.course.description, b.course.targetAudience, ...b.course.objectives];
  if (b.course.prerequisites?.fr) texts.push(b.course.prerequisites);
  for (const m of b.modules) texts.push(m.title);
  for (const l of b.lessons) {
    texts.push(l.title);
    const body = lessonText(l);
    if (body?.fr) texts.push(body);
    if (l.content.kind === "quiz") {
      const q = b.quizzes[l.content.quizId];
      if (q) texts.push(...quizTexts(q));
    }
  }
  const share = (lc: Locale) => (texts.length ? texts.filter((t) => has(t, lc)).length / texts.length : 0);
  return { fr: share("fr"), en: share("en"), ar: share("ar") };
}

/** A language is offered once every required lesson (title, body, quiz) exists in it. */
export function contentLocalesOf(b: CourseBundle): Locale[] {
  const out: Locale[] = ["fr"];
  for (const lc of ["en", "ar"] as const) {
    const ok = has(b.course.title, lc) && b.lessons.filter((l) => l.required).every((l) => {
      if (!has(l.title, lc)) return false;
      const body = lessonText(l);
      if (body?.fr && !has(body, lc)) return false;
      if (l.content.kind === "quiz") {
        const q = b.quizzes[l.content.quizId];
        if (q && !quizTexts(q).every((t) => has(t, lc))) return false;
      }
      return true;
    });
    if (ok) out.push(lc);
  }
  return out;
}

export type PublishIssue = "noModule" | "quizNoQuestions" | "quizNoPassing" | "noTitle" | "emptyModule";

/** plans/06 §A2: ≥ 1 module, every required quiz has questions, every quiz has a passing score. */
export function publishIssues(b: CourseBundle): PublishIssue[] {
  const out = new Set<PublishIssue>();
  if (!b.course.title.fr.trim()) out.add("noTitle");
  if (b.modules.length === 0) out.add("noModule");
  for (const m of b.modules) if (!b.lessons.some((l) => l.moduleId === m.id)) out.add("emptyModule");
  for (const l of b.lessons) {
    if (l.content.kind !== "quiz") continue;
    const q = b.quizzes[l.content.quizId];
    if (l.required && (!q || q.questions.length === 0)) out.add("quizNoQuestions");
    if (!q || !(q.passingScore > 0)) out.add("quizNoPassing");
  }
  return [...out];
}

export function totalMinutes(lessons: Lesson[]): number {
  return lessons.reduce((m, l) => m + l.durationMin, 0);
}
