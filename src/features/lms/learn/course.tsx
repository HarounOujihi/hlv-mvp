"use client";

import { Award, CalendarClock, CheckCircle2, ChevronDown, Circle, CircleDot, Hourglass, PlayCircle, Star, Trophy } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { useLocale, useTranslations } from "use-intl";
import { ForbiddenState, NotFoundState, PageHeader, Section } from "@/components/common/page";
import { SiteChip, StatusBadge } from "@/components/common/status";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ProgressBar, ProgressRing } from "@/components/ui/primitives";
import { useCollection, useDB } from "@/data/store";
import type { Enrollment, Lesson } from "@/domain/types";
import { now } from "@/lib/clock";
import { useEnum, useFmt, useL } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { useOwnEnrollment } from "../hooks";
import { ACTIVE_ENROLLMENT, isTranslated, lessonContentFor } from "../logic";
import { LessonIcon, Stars } from "../ui";
import { buildView, evaluationOpen, futureSlots, useMyProgress, type EnrollmentView } from "./data";
import { EvaluationSheet } from "./evaluation";

export function LearnCoursePage() {
  const params = useSearchParams();
  const id = params.get("enrollment");
  const res = useOwnEnrollment(id);
  if (res.status === "missing") return <NotFoundState backHref="/learn/courses/" />;
  if (res.status === "forbidden") return <ForbiddenState />;
  return <CourseView enrollment={res.record} />;
}

function CourseView({ enrollment }: { enrollment: Enrollment }) {
  const db = useDB();
  const view = useMemo(() => buildView(db, enrollment, now()), [db, enrollment]);
  if (!view) return <NotFoundState backHref="/learn/courses/" />;
  return <CoursePlayer v={view} />;
}

function CoursePlayer({ v }: { v: EnrollmentView }) {
  const t = useTranslations("lms.learn.course");
  const l = useL();
  const f = useFmt();
  const te = useEnum();
  const db = useDB();
  const progress = useMyProgress();
  const evaluations = useCollection("evaluations");
  const [evalOpen, setEvalOpen] = useState(false);
  const usable = ACTIVE_ENROLLMENT[v.enrollment.status];
  const statusOf = (lesson: Lesson) => progress.get(`${v.enrollment.id}|${lesson.id}`)?.status ?? "not_started";
  const modules = useMemo(
    () =>
      Object.values(db.modules)
        .filter((m) => m.courseId === v.course.id)
        .sort((a, b) => a.order - b.order)
        .map((m) => ({ m, lessons: v.lessons.filter((x) => x.moduleId === m.id) })),
    [db.modules, v.course.id, v.lessons],
  );
  const nextLesson = v.lessons.find((x) => statusOf(x) !== "completed" && x.type !== "in_person" && x.type !== "live") ?? v.lessons.find((x) => statusOf(x) !== "completed");
  const evaluation = Object.values(evaluations).find((e) => e.enrollmentId === v.enrollment.id);
  const canEvaluate = evaluationOpen(v, now()) && !evaluation;
  const certificate = v.enrollment.certificateId ? db.certificates[v.enrollment.certificateId] : undefined;
  const totalMin = v.lessons.reduce((n, x) => n + x.durationMin, 0);
  const upcoming = futureSlots(v.slots, now()).slice(0, 4);

  return (
    <div className="animate-fade-in pb-6">
      <PageHeader backHref="/learn/courses/" eyebrow={<span dir="ltr">{v.course.code}</span>} title={l(v.course.title)}>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge group="enrollmentStatus" value={v.enrollment.status} size="md" />
          <SiteChip siteId={v.session.siteId} />
          <Badge size="md">{te("modality", v.course.modality)}</Badge>
          <Badge size="md">{t("duration", { h: v.course.durationHours })}</Badge>
        </div>
      </PageHeader>

      {!usable && <p className="mb-4 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-800 ring-1 ring-amber-100">{t("pendingNote")}</p>}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-4">
          <Card className="overflow-hidden">
            <div className="flex items-center gap-4 p-4 sm:p-5">
              <ProgressRing value={v.stats.progressPct} size={76} stroke={7} color={v.stats.progressPct >= 1 ? "var(--color-emerald-500)" : undefined}>
                <span className="text-base">{Math.round(v.stats.progressPct * 100)}%</span>
              </ProgressRing>
              <div className="grid flex-1 grid-cols-2 gap-3 text-sm">
                <Metric label={t("attendance")} value={f.pct(v.stats.attendancePct)} />
                <Metric label={t("bestScore")} value={v.stats.bestScore == null ? "—" : `${v.stats.bestScore}%`} />
                <Metric label={t("lessons")} value={`${v.lessons.filter((x) => statusOf(x) === "completed").length}/${v.lessons.length}`} />
                <Metric label={t("estimated")} value={f.hours(totalMin / 60)} />
              </div>
            </div>
            {usable && nextLesson && (
              <div className="border-t border-ink-100 bg-sand-50 p-3 sm:px-5">
                <Button asChild size="lg" block>
                  <Link href={`/learn/lesson/?enrollment=${v.enrollment.id}&lesson=${nextLesson.id}`}>
                    <PlayCircle />
                    {v.stats.progressPct > 0 ? t("continue") : t("start")}
                  </Link>
                </Button>
              </div>
            )}
          </Card>

          <Section title={t("programme")}>
            <div className="flex flex-col gap-3">
              {modules.map(({ m, lessons }, i) => (
                <ModuleBlock key={m.id} index={i + 1} title={l(m.title)} lessons={lessons} enrollmentId={v.enrollment.id} statusOf={statusOf} usable={usable} defaultOpen={lessons.some((x) => x.id === nextLesson?.id) || (i === 0 && !nextLesson)} />
              ))}
            </div>
          </Section>
        </div>

        <div className="flex flex-col gap-4">
          {certificate && certificate.status === "issued" && (
            <Link href={`/learn/certificate/?id=${certificate.id}`} className="flex items-center gap-3 rounded-3xl bg-gradient-to-br from-amber-100 via-amber-50 to-white p-4 ring-1 ring-amber-200 transition hover:shadow-float">
              <span className="flex size-12 items-center justify-center rounded-2xl bg-amber-400 text-white">
                <Trophy className="size-6" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="font-semibold text-ink-900">{t("certificateReady")}</div>
                <div className="text-xs text-ink-500" dir="ltr">
                  {certificate.number}
                </div>
              </div>
              <Award className="size-5 text-amber-500" />
            </Link>
          )}
          {canEvaluate && (
            <Card className="bg-brand-50 ring-brand-100">
              <CardContent className="flex flex-col gap-3">
                <div className="flex items-center gap-2 font-semibold text-brand-900">
                  <Star className="size-5 fill-amber-400 text-amber-400" />
                  {t("evaluateTitle")}
                </div>
                <p className="text-sm text-brand-800">{t("evaluateBody")}</p>
                <Button onClick={() => setEvalOpen(true)}>{t("evaluate")}</Button>
              </CardContent>
            </Card>
          )}
          {evaluation && (
            <Card>
              <CardContent className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-ink-900">{t("evaluated")}</div>
                  <div className="text-xs text-ink-500">{f.date(evaluation.submittedAt)}</div>
                </div>
                <Stars value={evaluation.ratings.overall} size="sm" label={t("evaluated")} />
              </CardContent>
            </Card>
          )}
          <Section title={t("slots")}>
            {upcoming.length === 0 ? (
              <p className="rounded-2xl bg-white/60 px-4 py-5 text-center text-sm text-ink-400 ring-1 ring-ink-100">{t("noSlots")}</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {upcoming.map((s) => (
                  <li key={s.id} className="flex items-center gap-3 rounded-2xl bg-white p-3 ring-1 ring-ink-100">
                    <CalendarClock className="size-5 shrink-0 text-brand-600" />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium text-ink-900">{f.dateLong(s.date)}</div>
                      <div className="truncate text-xs text-ink-500">
                        <bdi dir="ltr">
                          {s.start}–{s.end}
                        </bdi>{" "}
                        · {l(s.topic)}
                      </div>
                    </div>
                    <StatusBadge group="slotStatus" value={s.status} />
                  </li>
                ))}
              </ul>
            )}
          </Section>
          {v.course.objectives.length > 0 && (
            <Section title={t("objectives")}>
              <ul className="flex flex-col gap-2 rounded-2xl bg-white p-4 ring-1 ring-ink-100">
                {v.course.objectives.map((o, i) => (
                  <li key={i} className="flex gap-2 text-sm text-ink-700">
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-brand-500" />
                    {l(o)}
                  </li>
                ))}
              </ul>
            </Section>
          )}
        </div>
      </div>
      <EvaluationSheet open={evalOpen} onOpenChange={setEvalOpen} enrollment={v.enrollment} />
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-xs text-ink-500">{label}</div>
      <div className="font-bold text-ink-900 tabular">{value}</div>
    </div>
  );
}

function ModuleBlock({
  index, title, lessons, enrollmentId, statusOf, usable, defaultOpen,
}: {
  index: number; title: string; lessons: Lesson[]; enrollmentId: string; statusOf: (l: Lesson) => string; usable: boolean; defaultOpen: boolean;
}) {
  const t = useTranslations("lms.learn.course");
  const te = useEnum();
  const l = useL();
  const locale = useLocale();
  const [open, setOpen] = useState(defaultOpen);
  const done = lessons.filter((x) => statusOf(x) === "completed").length;
  return (
    <div className="overflow-hidden rounded-2xl bg-white shadow-card ring-1 ring-ink-100">
      <button type="button" onClick={() => setOpen(!open)} className="flex w-full items-center gap-3 p-4 text-start" aria-expanded={open}>
        <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-xl text-sm font-bold", done === lessons.length && lessons.length > 0 ? "bg-emerald-500 text-white" : "bg-brand-50 text-brand-700")}>
          {done === lessons.length && lessons.length > 0 ? <CheckCircle2 className="size-5" /> : index}
        </span>
        <div className="min-w-0 flex-1">
          <div className="font-semibold text-ink-900">{title}</div>
          <div className="mt-1 flex items-center gap-2">
            <ProgressBar value={lessons.length ? done / lessons.length : 0} className="h-1.5 w-24" />
            <span className="text-xs text-ink-500">{t("moduleProgress", { done, total: lessons.length })}</span>
          </div>
        </div>
        <ChevronDown className={cn("size-5 text-ink-400 transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <ul className="border-t border-ink-100 animate-fade-in">
          {lessons.map((lesson) => {
            const st = statusOf(lesson);
            const fallback = lessonContentFor(lesson, locale).fallback || !isTranslated(lesson.title, locale);
            const row = (
              <div className="flex min-h-16 items-center gap-3 px-4 py-2.5">
                {st === "completed" ? (
                  <CheckCircle2 className="size-5 shrink-0 text-emerald-500" />
                ) : st === "in_progress" ? (
                  <CircleDot className="size-5 shrink-0 text-accent-500" />
                ) : lesson.type === "in_person" || lesson.type === "live" ? (
                  <Hourglass className="size-5 shrink-0 text-ink-300" />
                ) : (
                  <Circle className="size-5 shrink-0 text-ink-300" />
                )}
                <div className="min-w-0 flex-1">
                  <div className={cn("line-clamp-2 text-sm", st === "completed" ? "text-ink-600" : "font-medium text-ink-900")}>{l(lesson.title)}</div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-ink-500">
                    <span className="inline-flex items-center gap-1">
                      <LessonIcon type={lesson.type} className="size-3.5" />
                      {te("lessonType", lesson.type)}
                    </span>
                    <span>· {t("minutes", { n: lesson.durationMin })}</span>
                    {!lesson.required && <span>· {t("optional")}</span>}
                    {fallback && (
                      <span className="rounded bg-amber-50 px-1 font-semibold text-amber-700" lang="fr">
                        FR
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
            return (
              <li key={lesson.id} className="border-b border-ink-100 last:border-0">
                {usable ? (
                  <Link href={`/learn/lesson/?enrollment=${enrollmentId}&lesson=${lesson.id}`} className="block transition hover:bg-ink-50">
                    {row}
                  </Link>
                ) : (
                  row
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
