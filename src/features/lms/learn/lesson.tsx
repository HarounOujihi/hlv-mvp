"use client";

import { ArrowLeft, ArrowRight, CalendarClock, CheckCircle2, Download, ExternalLink, Info, MonitorPlay, Users } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { toast } from "sonner";
import { useLocale, useTranslations } from "use-intl";
import { ForbiddenState, NotFoundState, PageHeader } from "@/components/common/page";
import { StatusBadge } from "@/components/common/status";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useUser } from "@/data/auth";
import { useScopedList } from "@/data/scoped";
import { useDB } from "@/data/store";
import { lessonsOfCourse } from "@/domain/rules/training";
import type { Enrollment, Lesson, LessonContent } from "@/domain/types";
import { useEnum, useFmt, useL } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { completeLesson, touchLesson } from "../actions";
import { attendanceSite, useOwnEnrollment } from "../hooks";
import { ACTIVE_ENROLLMENT, lessonContentFor } from "../logic";
import { ContentBlock, LessonIcon, MarkdownView } from "../ui";
import { useMyProgress } from "./data";
import { QuizLesson } from "./lesson-quiz";
import { VideoLesson } from "./lesson-video";

export function LearnLessonPage() {
  const params = useSearchParams();
  const res = useOwnEnrollment(params.get("enrollment"));
  const lessonId = params.get("lesson");
  const db = useDB();
  if (res.status === "missing") return <NotFoundState backHref="/learn/courses/" />;
  if (res.status === "forbidden" || !ACTIVE_ENROLLMENT[res.record.status]) return <ForbiddenState />;
  const session = db.sessions[res.record.sessionId];
  const lesson = lessonId ? db.lessons[lessonId] : undefined;
  if (!session || !lesson || lesson.courseId !== session.courseId) return <NotFoundState backHref={`/learn/course/?enrollment=${res.record.id}`} />;
  return <LessonView key={lesson.id} enrollment={res.record} lesson={lesson} />;
}

const MANUAL: Record<LessonContent["kind"], boolean> = { article: true, pdf: true, assignment: true, video: false, quiz: false, live: false, in_person: false };

function LessonView({ enrollment, lesson }: { enrollment: Enrollment; lesson: Lesson }) {
  const t = useTranslations("lms.learn.lesson");
  const l = useL();
  const te = useEnum();
  const locale = useLocale();
  const db = useDB();
  const user = useUser();
  const progressMap = useMyProgress();
  const progress = progressMap.get(`${enrollment.id}|${lesson.id}`);
  const done = progress?.status === "completed";
  const lessons = useMemo(() => lessonsOfCourse(db, lesson.courseId), [db, lesson.courseId]);
  const idx = lessons.findIndex((x) => x.id === lesson.id);
  const prev = lessons[idx - 1];
  const next = lessons[idx + 1];
  const courseModule = db.modules[lesson.moduleId];
  const { content, fallback } = lessonContentFor(lesson, locale);
  const href = (x: Lesson) => `/learn/lesson/?enrollment=${enrollment.id}&lesson=${x.id}`;
  const selfPaced = content.kind !== "in_person" && content.kind !== "live";

  // Opening a self-paced lesson starts it (resume card on the home page).
  const started = useRef(false);
  useEffect(() => {
    if (!started.current && selfPaced && !progress) {
      started.current = true;
      touchLesson(user, enrollment, lesson.id);
    }
  }, [selfPaced, progress, user, enrollment, lesson.id]);

  const complete = useCallback(
    (silent?: boolean) => {
      const r = completeLesson(user, enrollment, lesson.id);
      if (!r.ok) return toast.error(t("forbidden"));
      if (!silent) toast.success(t("completed"));
    },
    [user, enrollment, lesson.id, t],
  );

  const savePosition = useCallback((sec: number) => touchLesson(user, enrollment, lesson.id, sec), [user, enrollment, lesson.id]);

  return (
    <div className="mx-auto max-w-3xl animate-fade-in">
      <PageHeader
        backHref={`/learn/course/?enrollment=${enrollment.id}`}
        eyebrow={courseModule ? l(courseModule.title) : undefined}
        title={l(lesson.title)}
      >
        <div className="flex flex-wrap items-center gap-2">
          <Badge size="md" tone="brand">
            <LessonIcon type={lesson.type} className="size-3.5" />
            {te("lessonType", lesson.type)}
          </Badge>
          <Badge size="md">{t("minutes", { n: lesson.durationMin })}</Badge>
          <span className="text-xs text-ink-400">{t("position", { n: idx + 1, total: lessons.length })}</span>
          {done && (
            <Badge size="md" tone="success">
              <CheckCircle2 className="size-3.5" />
              {t("done")}
            </Badge>
          )}
        </div>
      </PageHeader>

      <ContentBlock fallback={fallback} className="mb-6">
        <LessonBody content={content} lesson={lesson} enrollment={enrollment} done={done} startAt={progress?.lastPositionSec ?? 0} onComplete={complete} onPosition={savePosition} />
      </ContentBlock>

      <div className="sticky bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-20 mb-4 lg:bottom-4">
        <div className="flex items-center gap-2 rounded-2xl bg-white/95 p-2 shadow-float ring-1 ring-ink-100 backdrop-blur">
          {prev ? (
            <Button asChild variant="ghost" size="lg" aria-label={t("prev")}>
              <Link href={href(prev)}>
                <ArrowLeft className="rtl:-scale-x-100" />
                <span className="hidden sm:inline">{t("prev")}</span>
              </Link>
            </Button>
          ) : (
            <span className="w-12" />
          )}
          <div className="flex flex-1 justify-center">
            {done ? (
              <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700">
                <CheckCircle2 className="size-5" />
                {t("done")}
              </span>
            ) : MANUAL[content.kind] ? (
              <Button size="lg" onClick={() => complete()} className="w-full max-w-xs">
                <CheckCircle2 />
                {t("markDone")}
              </Button>
            ) : (
              <span className="px-2 text-center text-xs text-ink-500">{t(`auto.${content.kind}`)}</span>
            )}
          </div>
          {next ? (
            <Button asChild variant={done ? "primary" : "ghost"} size="lg" aria-label={t("next")}>
              <Link href={href(next)}>
                <span className="hidden sm:inline">{t("next")}</span>
                <ArrowRight className="rtl:-scale-x-100" />
              </Link>
            </Button>
          ) : (
            <Button asChild variant="ghost" size="lg">
              <Link href={`/learn/course/?enrollment=${enrollment.id}`}>{t("backToCourse")}</Link>
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

function LessonBody({
  content, lesson, enrollment, done, startAt, onComplete, onPosition,
}: {
  content: LessonContent; lesson: Lesson; enrollment: Enrollment; done: boolean; startAt: number; onComplete: (silent?: boolean) => void; onPosition: (sec: number) => void;
}) {
  const t = useTranslations("lms.learn.lesson");
  const db = useDB();
  switch (content.kind) {
    case "video":
      return <VideoLesson url={content.url} poster={content.posterUrl} transcript={content.transcript} startAt={startAt} done={done} onComplete={() => onComplete()} onPosition={onPosition} />;
    case "pdf":
      return (
        <div className="flex flex-col gap-3">
          <div className="overflow-hidden rounded-3xl bg-ink-100 shadow-card ring-1 ring-ink-100">
            <iframe src={content.url} title={t("pdfTitle")} className="h-[65vh] w-full bg-white" />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-ink-500">
            <span>{t("pages", { n: content.pages })}</span>
            <Button asChild variant="secondary">
              <a href={content.url} download>
                <Download />
                {t("download")}
              </a>
            </Button>
          </div>
        </div>
      );
    case "article":
      return <ArticleLesson markdown={content.markdown} done={done} onEnd={() => onComplete(true)} />;
    case "quiz": {
      const quiz = db.quizzes[content.quizId];
      return quiz ? <QuizLesson quiz={quiz} enrollment={enrollment} lessonId={lesson.id} /> : <NotFoundState />;
    }
    case "assignment":
      return (
        <div className="rounded-3xl bg-white p-5 shadow-card ring-1 ring-ink-100">
          <div className="mb-2 text-sm font-semibold text-violet-700">{t("assignment", { days: content.dueOffsetDays })}</div>
          <p className="leading-relaxed text-ink-700">{content.instructions}</p>
        </div>
      );
    case "live":
    case "in_person":
      return <InPersonLesson content={content} lesson={lesson} enrollment={enrollment} done={done} />;
  }
}

function ArticleLesson({ markdown, done, onEnd }: { markdown: string; done: boolean; onEnd: () => void }) {
  const t = useTranslations("lms.learn.lesson");
  const sentinel = useRef<HTMLDivElement>(null);
  const fired = useRef(done);
  useEffect(() => {
    const el = sentinel.current;
    if (!el || fired.current) return;
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting) && !fired.current) {
        fired.current = true;
        onEnd();
      }
    });
    io.observe(el);
    return () => io.disconnect();
  }, [onEnd]);
  return (
    <article className="rounded-3xl bg-white px-5 py-6 shadow-card ring-1 ring-ink-100 sm:px-8">
      <MarkdownView markdown={markdown} />
      <div ref={sentinel} className="mt-6 flex items-center justify-center gap-2 border-t border-ink-100 pt-4 text-xs text-ink-400">
        <CheckCircle2 className="size-4" />
        {t("endOfArticle")}
      </div>
    </article>
  );
}

function InPersonLesson({ content, lesson, enrollment, done }: { content: Extract<LessonContent, { kind: "live" | "in_person" }>; lesson: Lesson; enrollment: Enrollment; done: boolean }) {
  const t = useTranslations("lms.learn.lesson");
  const f = useFmt();
  const l = useL();
  const db = useDB();
  const attendance = useScopedList("attendance", "lms.learn", attendanceSite);
  const slots = useMemo(
    () => Object.values(db.slots).filter((s) => s.sessionId === enrollment.sessionId && s.lessonIds.includes(lesson.id)).sort((a, b) => a.date.localeCompare(b.date)),
    [db.slots, enrollment.sessionId, lesson.id],
  );
  const live = content.kind === "live";
  return (
    <div className="flex flex-col gap-4">
      <div className={cn("rounded-3xl p-5 ring-1", live ? "bg-violet-50 ring-violet-100" : "bg-brand-50 ring-brand-100")}>
        <div className="mb-2 flex items-center gap-2 font-semibold text-ink-900">
          {live ? <MonitorPlay className="size-5 text-violet-600" /> : <Users className="size-5 text-brand-600" />}
          {live ? t("liveTitle") : t("inPersonTitle")}
        </div>
        {content.kind === "in_person" ? <p className="leading-relaxed text-ink-700">{content.note}</p> : <p className="text-ink-700">{t("liveBody")}</p>}
        {content.kind === "live" && content.meetingUrl && (
          <Button asChild variant="secondary" className="mt-3">
            <a href={content.meetingUrl} target="_blank" rel="noreferrer">
              <ExternalLink />
              {t("join")}
            </a>
          </Button>
        )}
      </div>
      <div className="rounded-3xl bg-white p-4 ring-1 ring-ink-100">
        <div className="mb-2 text-sm font-semibold text-ink-900">{t("plannedSlots")}</div>
        {slots.length === 0 ? (
          <p className="text-sm text-ink-400">{t("noPlannedSlot")}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {slots.map((s) => {
              const mark = attendance.find((a) => a.slotId === s.id && a.enrollmentId === enrollment.id);
              return (
                <li key={s.id} className="flex items-center gap-3 text-sm">
                  <CalendarClock className="size-4 shrink-0 text-brand-600" />
                  <span className="flex-1">
                    {f.dateLong(s.date)} · <bdi dir="ltr">{s.start}–{s.end}</bdi>
                    <span className="block text-xs text-ink-500">{l(s.topic)}</span>
                  </span>
                  {mark ? <StatusBadge group="attendanceStatus" value={mark.status} /> : <StatusBadge group="slotStatus" value={s.status} />}
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <p className="flex items-start gap-2 text-sm text-ink-500">
        <Info className="mt-0.5 size-4 shrink-0" />
        {done ? t("inPersonDone") : t("inPersonHint")}
      </p>
    </div>
  );
}
