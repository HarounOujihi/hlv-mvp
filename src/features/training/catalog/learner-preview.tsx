"use client";

import { ChevronDown, Clock, ExternalLink, Languages } from "lucide-react";
import { useState } from "react";
import ReactMarkdown from "react-markdown";
import { Badge } from "@/components/ui/badge";
import { Segmented } from "@/components/ui/primitives";
import { Sheet } from "@/components/ui/sheet";
import type { Id, Lesson, LessonContent, Locale, LocalizedText } from "@/domain/types";
import { useEnum, useTranslations } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { LESSON_ICONS } from "../sessions/content-tabs";
import type { CourseBundle } from "./model";

/** "Aperçu apprenant": the course as a learner sees it, in FR / EN / AR (RTL). */
export function LearnerPreview({ bundle, open, onOpenChange }: { bundle: CourseBundle; open: boolean; onOpenChange: (o: boolean) => void }) {
  const t = useTranslations("training");
  const [lang, setLang] = useState<Locale>("fr");
  const [lessonId, setLessonId] = useState<Id | null>(bundle.lessons[0]?.id ?? null);
  const pick = (text: LocalizedText | undefined) => (text ? (text[lang] ?? text.fr) : "");
  const lesson = bundle.lessons.find((l) => l.id === lessonId);
  const dir = lang === "ar" ? "rtl" : "ltr";

  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={t("preview.title")} description={t("preview.subtitle")} size="xl">
      <div className="mb-4 flex items-center justify-between gap-2">
        <Languages className="size-4 text-ink-400" />
        <Segmented<Locale>
          size="sm"
          value={lang}
          onChange={setLang}
          options={[
            { value: "fr", label: "FR" },
            { value: "en", label: "EN" },
            { value: "ar", label: "ع" },
          ]}
        />
      </div>
      <div lang={lang} dir={dir} className="grid gap-4 lg:grid-cols-[280px_1fr]">
        <nav className="flex flex-col gap-2">
          <p className="text-lg font-bold text-ink-900">{pick(bundle.course.title)}</p>
          {bundle.modules.map((m) => (
            <details key={m.id} open className="group rounded-2xl bg-ink-50 p-2">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-2 py-1.5 text-sm font-semibold text-ink-800">
                {pick(m.title)}
                <ChevronDown className="size-4 transition group-open:rotate-180" />
              </summary>
              <ul className="mt-1 flex flex-col gap-1">
                {bundle.lessons
                  .filter((l) => l.moduleId === m.id)
                  .map((l) => {
                    const Icon = LESSON_ICONS[l.type];
                    return (
                      <li key={l.id}>
                        <button
                          type="button"
                          onClick={() => setLessonId(l.id)}
                          className={cn("flex min-h-11 w-full items-center gap-2 rounded-xl px-2 text-start text-sm", lessonId === l.id ? "bg-white font-semibold text-brand-700 shadow-soft" : "text-ink-600 hover:bg-white/70")}
                        >
                          <Icon className="size-4 shrink-0" />
                          <span className="line-clamp-2">{pick(l.title)}</span>
                        </button>
                      </li>
                    );
                  })}
              </ul>
            </details>
          ))}
        </nav>
        <section className="min-h-64 rounded-2xl bg-white p-4 ring-1 ring-ink-100">
          {lesson ? <LessonBody lesson={lesson} lang={lang} bundle={bundle} /> : <p className="text-sm text-ink-500">{t("preview.pick")}</p>}
        </section>
      </div>
    </Sheet>
  );
}

function LessonBody({ lesson, lang, bundle }: { lesson: Lesson; lang: Locale; bundle: CourseBundle }) {
  const t = useTranslations("training");
  const tc = useTranslations("common");
  const te = useEnum();
  const translated: LessonContent | undefined = lang === "fr" ? lesson.content : lesson.translations?.[lang];
  const content = translated ?? lesson.content;
  const fallback = lang !== "fr" && !translated && (lesson.type === "article" || lesson.type === "in_person" || lesson.type === "assignment");
  const pick = (text: LocalizedText | undefined) => (text ? (text[lang] ?? text.fr) : "");
  return (
    <article>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Badge tone="brand">{te("lessonType", lesson.type)}</Badge>
        <Badge>
          <Clock className="size-3" />
          {t("course.minutes", { n: lesson.durationMin })}
        </Badge>
        {fallback && <Badge tone="warning">{tc("contentFallback")}</Badge>}
      </div>
      <h3 className="mb-3 text-xl font-bold text-ink-900">{pick(lesson.title)}</h3>
      <div lang={fallback ? "fr" : lang} dir={fallback ? "ltr" : undefined}>
        {content.kind === "article" && (
          <div className="prose-sm max-w-none text-ink-800 [&_h1]:text-lg [&_h1]:font-bold [&_h2]:mt-3 [&_h2]:font-semibold [&_li]:ms-5 [&_ol]:list-decimal [&_p]:my-2 [&_ul]:list-disc">
            <ReactMarkdown>{content.markdown || "—"}</ReactMarkdown>
          </div>
        )}
        {content.kind === "video" && (
          <>
            <video src={content.url} poster={content.posterUrl} controls className="aspect-video w-full rounded-xl bg-ink-900" dir="ltr" />
            {content.transcript && <p className="mt-3 whitespace-pre-line text-sm text-ink-600">{content.transcript}</p>}
          </>
        )}
        {content.kind === "pdf" && (
          <a href={content.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-xl bg-ink-50 px-4 py-3 text-sm font-medium text-brand-700 hover:bg-brand-50">
            <ExternalLink className="size-4" />
            {t("preview.openPdf", { n: content.pages })}
          </a>
        )}
        {content.kind === "in_person" && <p className="rounded-xl bg-sand-100 p-4 text-sm text-ink-800">{content.note}</p>}
        {content.kind === "live" && <p className="rounded-xl bg-violet-50 p-4 text-sm text-violet-900">{t("preview.live")}</p>}
        {content.kind === "assignment" && (
          <div className="rounded-xl bg-sand-100 p-4 text-sm text-ink-800">
            <p className="whitespace-pre-line">{content.instructions}</p>
            <p className="mt-2 text-xs text-ink-500">{t("preview.due", { n: content.dueOffsetDays })}</p>
          </div>
        )}
      </div>
      {content.kind === "quiz" && <QuizPreview quizId={content.quizId} bundle={bundle} pick={pick} />}
    </article>
  );
}

function QuizPreview({ quizId, bundle, pick }: { quizId: Id; bundle: CourseBundle; pick: (t: LocalizedText | undefined) => string }) {
  const t = useTranslations("training");
  const quiz = bundle.quizzes[quizId];
  if (!quiz) return <p className="text-sm text-ink-500">{t("quiz.none")}</p>;
  return (
    <div>
      <p className="mb-3 text-sm text-ink-500">{t("preview.quizMeta", { n: quiz.questions.length, pass: quiz.passingScore, attempts: quiz.attemptsAllowed })}</p>
      <ol className="flex flex-col gap-3">
        {quiz.questions.map((q, i) => (
          <li key={q.id} className="rounded-xl bg-ink-50 p-3">
            <p className="mb-2 text-sm font-semibold text-ink-900">
              {i + 1}. {pick(q.prompt)}
            </p>
            <ul className="flex flex-col gap-1.5">
              {q.options.map((o) => (
                <li key={o.id} className="flex min-h-10 items-center gap-2 rounded-lg bg-white px-3 text-sm text-ink-700 ring-1 ring-ink-100">
                  <span className={cn("size-4 shrink-0 border-2 border-ink-300", q.type === "multiple" ? "rounded" : "rounded-full")} />
                  {pick(o.label)}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </div>
  );
}
