import type {
  Category, CertificateTemplate, Course, CourseModule, Lesson, LessonContent, LessonType, LocalizedText, Question, Quiz,
} from "@/domain/types";
import { L, U, type SeedCtx } from "./ctx";
import { QUESTION_BANKS } from "./content/banks";
import { COURSE_SPECS, type CourseSpec } from "./content/courses";
import { HOT_ARTICLES } from "./content/hot101";
import { HYG_ARTICLES, HYG_IN_PERSON, HYG_QUESTIONS, HYG_VIDEO_TRANSCRIPT } from "./content/hyg100";
import type { FrQuestion, Trilingual, TrilingualQuestion } from "./content/shared";
import { SOF_ARTICLES, SOF_QUESTIONS, SOF_VIDEO_TRANSCRIPT } from "./content/sof100";

export const VIDEO_URL = "/demo-assets/lesson-video.mp4";
export const POSTER_URL = "/demo-assets/lesson-poster.svg";
const PDF = {
  haccp: "/demo-assets/haccp-memo.pdf",
  checklist: "/demo-assets/service-checklist.pdf",
  excel: "/demo-assets/excel-guide.pdf",
};

const TYPE_OF: Record<string, LessonType> = { v: "video", p: "pdf", a: "article", q: "quiz", as: "assignment", l: "live", ip: "in_person" };
const DURATION: Record<LessonType, number> = { video: 12, pdf: 10, article: 15, quiz: 15, assignment: 30, live: 90, in_person: 180 };
const OPTION_IDS = ["a", "b", "c", "d"];

function buildCategories(ctx: SeedCtx): void {
  const cats: Category[] = [
    { id: "cat_hot", name: L("Hôtellerie", "Hospitality", "الفندقة"), icon: "concierge-bell", color: "#0f766e" },
    { id: "cat_cui", name: L("Cuisine", "Cooking", "الطبخ"), icon: "chef-hat", color: "#ea580c" },
    { id: "cat_hyg", name: L("Hygiène & sécurité", "Hygiene & safety", "النظافة والسلامة"), icon: "shield-check", color: "#16a34a" },
    { id: "cat_lng", name: L("Langues", "Languages", "اللغات"), icon: "languages", color: "#2563eb" },
    { id: "cat_bur", name: L("Bureautique", "Office software", "البرمجيات المكتبية"), icon: "table", color: "#0891b2" },
    { id: "cat_mgt", name: L("Management", "Management", "الإدارة والتسيير"), icon: "users", color: "#7c3aed" },
    { id: "cat_sof", name: L("Soft skills", "Soft skills", "المهارات السلوكية"), icon: "handshake", color: "#db2777" },
  ];
  for (const c of cats) ctx.db.categories[c.id] = c;

  const templates: CertificateTemplate[] = [
    {
      id: "ct_training",
      name: L("Attestation de formation", "Training certificate", "شهادة تكوين"),
      body: L(
        "Nous attestons que {{learner}} a suivi avec succès la formation « {{course}} » ({{hours}} heures), du {{dates}}, au sein de {{site}}.",
        "We certify that {{learner}} successfully completed the course \"{{course}}\" ({{hours}} hours), {{dates}}, at {{site}}.",
        "نشهد بأن {{learner}} قد أتمّ بنجاح التكوين «{{course}}» ({{hours}} ساعة)، {{dates}}، بـ{{site}}.",
      ),
      signatoryName: "Hichem Bouazizi",
      signatoryTitle: L("Responsable formation", "Training manager", "مسؤول التكوين"),
    },
    {
      id: "ct_participation",
      name: L("Attestation de participation", "Certificate of attendance", "شهادة مشاركة"),
      body: L(
        "Nous attestons que {{learner}} a participé à la formation « {{course}} » ({{hours}} heures), du {{dates}}, au sein de {{site}}.",
        "We certify that {{learner}} attended the course \"{{course}}\" ({{hours}} hours), {{dates}}, at {{site}}.",
        "نشهد بأن {{learner}} قد شارك في التكوين «{{course}}» ({{hours}} ساعة)، {{dates}}، بـ{{site}}.",
      ),
      signatoryName: "Hichem Bouazizi",
      signatoryTitle: L("Responsable formation", "Training manager", "مسؤول التكوين"),
    },
  ];
  for (const t of templates) ctx.db.certificateTemplates[t.id] = t;
}

const lt = (t: Trilingual): LocalizedText => ({ fr: t.fr, en: t.en, ar: t.ar });

function triQuestion(q: TrilingualQuestion, i: number): Question {
  return {
    id: `q${i + 1}`,
    type: q.options.length === 2 && q.options[0]!.fr === "Vrai" ? "true_false" : q.correct.length > 1 ? "multiple" : "single",
    prompt: lt(q.prompt),
    options: q.options.map((o, j) => ({ id: OPTION_IDS[j]!, label: lt(o) })),
    correct: q.correct.map((c) => OPTION_IDS[c]!),
    points: 1,
    explanation: lt(q.explanation),
  };
}

function frQuestion([prompt, options, correct, explanation]: FrQuestion, i: number): Question {
  return {
    id: `q${i + 1}`,
    type: options.length === 2 && options[0] === "Vrai" ? "true_false" : correct.length > 1 ? "multiple" : "single",
    prompt: { fr: prompt },
    options: options.map((o, j) => ({ id: OPTION_IDS[j]!, label: { fr: o } })),
    correct: correct.map((c) => OPTION_IDS[c]!),
    points: 1,
    explanation: { fr: explanation },
  };
}

function fillerArticle(course: string, module: string, lesson: string): string {
  return `## ${lesson}

Cette leçon fait partie du module « ${module} » de la formation « ${course} ». Elle présente les notions essentielles, illustrées par des exemples tirés du quotidien des établissements hôteliers.

### Points clés
- Comprendre les enjeux du sujet pour le client et pour l'équipe.
- Appliquer la méthode présentée, étape par étape.
- Repérer les erreurs fréquentes et savoir les corriger.

### Pour aller plus loin
Préparez deux questions à poser au formateur lors de la prochaine séance.`;
}

function pdfFor(spec: CourseSpec): string {
  if (spec.categoryId === "cat_cui" || spec.categoryId === "cat_hyg") return PDF.haccp;
  if (spec.categoryId === "cat_bur") return PDF.excel;
  return PDF.checklist;
}

interface LessonDraft {
  title: LocalizedText;
  type: LessonType;
  content: LessonContent;
  translations?: Lesson["translations"];
  quiz?: { title: LocalizedText; questions: Question[]; final: boolean };
}

function genericLessons(spec: CourseSpec): [LocalizedText, LessonDraft[]][] {
  const bank = QUESTION_BANKS[spec.key] ?? [];
  const quizTotal = spec.modules.reduce((n, [, ls]) => n + ls.filter((l) => l.startsWith("q:")).length, 0);
  let quizIdx = 0;
  return spec.modules.map(([moduleTitle, lessons]) => [
    { fr: moduleTitle },
    lessons.map((raw): LessonDraft => {
      const sep = raw.indexOf(":");
      const [title, contentKey] = raw.slice(sep + 1).split("#") as [string, string | undefined];
      const type = TYPE_OF[raw.slice(0, sep)]!;
      const base = { title: { fr: title }, type };
      switch (type) {
        case "video":
          return { ...base, content: { kind: "video", url: VIDEO_URL, posterUrl: POSTER_URL } };
        case "pdf":
          return { ...base, content: { kind: "pdf", url: pdfFor(spec), pages: 4 } };
        case "article": {
          const markdown =
            spec.key === "hot101" && contentKey ? HOT_ARTICLES[contentKey as keyof typeof HOT_ARTICLES] : fillerArticle(spec.title.fr, moduleTitle, title);
          return { ...base, content: { kind: "article", markdown } };
        }
        case "assignment":
          return { ...base, content: { kind: "assignment", instructions: `${title} — rédigez une réponse argumentée d'une page et déposez-la avant la date limite.`, dueOffsetDays: 7 } };
        case "live":
          return { ...base, content: { kind: "live", meetingUrl: "https://meet.hlv.tn/classe-virtuelle" } };
        case "in_person":
          return { ...base, content: { kind: "in_person", note: `${title} : séance pratique en présentiel avec le formateur. Tenue professionnelle exigée.` } };
        case "quiz": {
          const final = quizIdx === quizTotal - 1;
          const questions = final ? bank : Array.from({ length: 5 }, (_, i) => bank[(quizIdx + i) % bank.length]!);
          quizIdx++;
          return { ...base, content: { kind: "quiz", quizId: "" }, quiz: { title: { fr: title }, questions: questions.map(frQuestion), final } };
        }
      }
    }),
  ]);
}

function triArticle(a: Trilingual): Pick<LessonDraft, "content" | "translations"> {
  return {
    content: { kind: "article", markdown: a.fr },
    translations: { en: { kind: "article", markdown: a.en }, ar: { kind: "article", markdown: a.ar } },
  };
}

function triVideo(t: Trilingual): Pick<LessonDraft, "content" | "translations"> {
  const v = (transcript: string): LessonContent => ({ kind: "video", url: VIDEO_URL, posterUrl: POSTER_URL, transcript });
  return { content: v(t.fr), translations: { en: v(t.en), ar: v(t.ar) } };
}

function triPdf(url: string): Pick<LessonDraft, "content" | "translations"> {
  const c: LessonContent = { kind: "pdf", url, pages: 2 };
  return { content: c, translations: { en: c, ar: c } };
}

const QUIZ_PLACEHOLDER: Pick<LessonDraft, "content" | "translations"> = {
  content: { kind: "quiz", quizId: "" },
  translations: { en: { kind: "quiz", quizId: "" }, ar: { kind: "quiz", quizId: "" } },
};

function hygLessons(): [LocalizedText, LessonDraft[]][] {
  return [
    [
      L("Les bases de l'hygiène alimentaire", "Food hygiene basics", "أساسيات النظافة الغذائية"),
      [
        { title: L("Pourquoi l'hygiène alimentaire ?", "Why food hygiene?", "لماذا النظافة الغذائية؟"), type: "video", ...triVideo(HYG_VIDEO_TRANSCRIPT) },
        { title: L("Les dangers alimentaires", "Food hazards", "المخاطر الغذائية"), type: "article", ...triArticle(HYG_ARTICLES.dangers) },
        { title: L("Mémo HACCP à afficher", "HACCP memo to display", "مذكّرة HACCP للتعليق"), type: "pdf", ...triPdf(PDF.haccp) },
      ],
    ],
    [
      L("La méthode HACCP", "The HACCP method", "منهجية HACCP"),
      [
        { title: L("Les 7 principes HACCP", "The 7 HACCP principles", "المبادئ السبعة لمنهجية HACCP"), type: "article", ...triArticle(HYG_ARTICLES.principles) },
        { title: L("Températures et chaîne du froid", "Temperatures and the cold chain", "درجات الحرارة وسلسلة التبريد"), type: "article", ...triArticle(HYG_ARTICLES.cold) },
        {
          title: L("Atelier : relevés de température", "Workshop: temperature readings", "ورشة: قراءة درجات الحرارة"),
          type: "in_person",
          content: { kind: "in_person", note: HYG_IN_PERSON.fr },
          translations: { en: { kind: "in_person", note: HYG_IN_PERSON.en }, ar: { kind: "in_person", note: HYG_IN_PERSON.ar } },
        },
      ],
    ],
    [
      L("Bonnes pratiques et évaluation", "Good practice and assessment", "الممارسات الجيدة والتقييم"),
      [
        { title: L("Hygiène du personnel et nettoyage", "Staff hygiene and cleaning", "نظافة العاملين والتنظيف"), type: "article", ...triArticle(HYG_ARTICLES.staff) },
        {
          title: L("Évaluation finale HACCP", "Final HACCP assessment", "التقييم النهائي لمنهجية HACCP"),
          type: "quiz",
          ...QUIZ_PLACEHOLDER,
          quiz: { title: L("Évaluation finale HACCP", "Final HACCP assessment", "التقييم النهائي لمنهجية HACCP"), questions: HYG_QUESTIONS.map(triQuestion), final: true },
        },
      ],
    ],
  ];
}

function sofLessons(): [LocalizedText, LessonDraft[]][] {
  return [
    [
      L("Les fondamentaux de la relation client", "Customer relations fundamentals", "أساسيات العلاقة مع الحرفاء"),
      [
        { title: L("Les attentes du client en hôtellerie", "Guest expectations in hospitality", "انتظارات الحريف في الفندقة"), type: "article", ...triArticle(SOF_ARTICLES.expectations) },
        { title: L("L'écoute active", "Active listening", "الإصغاء الفعّال"), type: "video", ...triVideo(SOF_VIDEO_TRANSCRIPT) },
        { title: L("Le langage positif", "Positive language", "اللغة الإيجابية"), type: "article", ...triArticle(SOF_ARTICLES.positive) },
      ],
    ],
    [
      L("Gérer les réclamations", "Handling complaints", "معالجة الشكاوى"),
      [
        { title: L("Traiter une réclamation en 5 étapes", "Handling a complaint in 5 steps", "معالجة شكوى في 5 مراحل"), type: "article", ...triArticle(SOF_ARTICLES.method) },
        { title: L("Check-list de service", "Service checklist", "قائمة مراجعة الخدمة"), type: "pdf", ...triPdf(PDF.checklist) },
        {
          title: L("Quiz — relation client", "Quiz — customer relations", "اختبار — العلاقة مع الحرفاء"),
          type: "quiz",
          ...QUIZ_PLACEHOLDER,
          quiz: { title: L("Quiz — relation client", "Quiz — customer relations", "اختبار — العلاقة مع الحرفاء"), questions: SOF_QUESTIONS.map(triQuestion), final: true },
        },
      ],
    ],
  ];
}

export function buildCatalog(ctx: SeedCtx): void {
  const { db } = ctx;
  buildCategories(ctx);

  for (const spec of COURSE_SPECS) {
    const trilingual = spec.key === "hyg100" || spec.key === "sof100";
    const modules = spec.key === "hyg100" ? hygLessons() : spec.key === "sof100" ? sofLessons() : genericLessons(spec);
    const hasQuiz = modules.some(([, ls]) => ls.some((l) => l.type === "quiz"));
    const course: Course = {
      id: `crs_${spec.key}`,
      code: spec.code,
      title: spec.title,
      categoryId: spec.categoryId,
      activity: spec.activity,
      modality: spec.modality,
      level: spec.level,
      durationHours: spec.hours,
      objectives: spec.objectives,
      targetAudience: spec.audience,
      description: spec.description,
      coverUrl: `gradient:${spec.categoryId.slice(4)}`,
      priceMillimes: spec.priceTnd * 1000,
      status: spec.status,
      ownerUserId: U.hichem,
      siteIds: spec.siteIds,
      certificateTemplateId: spec.templateId,
      minAttendancePct: 80,
      contentLocales: trilingual ? ["fr", "en", "ar"] : ["fr"],
    };
    if (spec.prerequisites) course.prerequisites = spec.prerequisites;
    if (hasQuiz) course.passingScore = 70;
    db.courses[course.id] = course;

    let lessonNo = 0;
    let quizNo = 0;
    modules.forEach(([title, lessons], mi) => {
      const mod: CourseModule = { id: `mod_${spec.key}_${mi + 1}`, courseId: course.id, order: mi + 1, title };
      db.modules[mod.id] = mod;
      lessons.forEach((d, li) => {
        lessonNo++;
        const lesson: Lesson = {
          id: `les_${spec.key}_${String(lessonNo).padStart(2, "0")}`,
          courseId: course.id,
          moduleId: mod.id,
          order: li + 1,
          title: d.title,
          type: d.type,
          durationMin: DURATION[d.type],
          required: d.type !== "live",
          content: d.content,
        };
        if (d.quiz) {
          quizNo++;
          const quizId = d.quiz.final ? `quiz_${spec.key}_final` : `quiz_${spec.key}_${quizNo}`;
          const quiz: Quiz = {
            id: quizId,
            courseId: course.id,
            title: d.quiz.title,
            passingScore: 70,
            attemptsAllowed: 3,
            questions: d.quiz.questions,
          };
          if (d.quiz.final) quiz.timeLimitMin = 20;
          db.quizzes[quizId] = quiz;
          lesson.content = { kind: "quiz", quizId };
          if (d.translations) lesson.translations = { en: { kind: "quiz", quizId }, ar: { kind: "quiz", quizId } };
        } else if (d.translations) lesson.translations = d.translations;
        db.lessons[lesson.id] = lesson;
      });
    });
  }
}
