"use client";

import { FileText, ListChecks, MessageSquareQuote, MonitorPlay, NotebookPen, PenLine, Presentation, Star, Video, type LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ProgressRing } from "@/components/ui/primitives";
import { EmptyState } from "@/components/common/page";
import { useDB, values } from "@/data/store";
import type { LessonType, Session } from "@/domain/types";
import { useEnum, useFmt, useL, useTranslations } from "@/lib/i18n";
import type { SessionData } from "./session-data";

export const LESSON_ICONS: Record<LessonType, LucideIcon> = {
  video: Video,
  pdf: FileText,
  article: NotebookPen,
  quiz: ListChecks,
  assignment: PenLine,
  live: MonitorPlay,
  in_person: Presentation,
};

export function ContentTab({ session, data }: { session: Session; data: SessionData }) {
  const t = useTranslations("training");
  const te = useEnum();
  const db = useDB();
  const l = useL();
  const f = useFmt();
  const modules = values(db.modules)
    .filter((m) => m.courseId === session.courseId)
    .sort((a, b) => a.order - b.order);
  const notes = data.slots.filter((s) => s.notes);
  if (modules.length === 0) return <EmptyState title={t("course.noModules")} />;
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="flex flex-col gap-3 lg:col-span-2">
        {modules.map((m, mi) => {
          const lessons = values(db.lessons)
            .filter((x) => x.moduleId === m.id)
            .sort((a, b) => a.order - b.order);
          return (
            <Card key={m.id}>
              <CardHeader>
                <CardTitle>
                  <span className="me-2 text-brand-600 tabular">{mi + 1}.</span>
                  {l(m.title)}
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-2">
                <ul className="divide-y divide-ink-100">
                  {lessons.map((lesson) => {
                    const Icon = LESSON_ICONS[lesson.type];
                    const covering = data.slots.filter((s) => s.lessonIds.includes(lesson.id));
                    return (
                      <li key={lesson.id} className="flex items-center gap-3 py-2.5">
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-ink-50 text-ink-600">
                          <Icon className="size-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-ink-900">{l(lesson.title)}</p>
                          <p className="text-xs text-ink-500">
                            {te("lessonType", lesson.type)} · {t("course.minutes", { n: lesson.durationMin })}
                            {!lesson.required && ` · ${t("course.optional")}`}
                          </p>
                        </div>
                        {covering.length > 0 ? (
                          <Badge tone={covering.some((s) => s.status === "done") ? "success" : "info"}>
                            <bdi>{covering.map((s) => f.dateShort(s.date)).join(", ")}</bdi>
                          </Badge>
                        ) : (
                          <Badge>{t("content.selfPaced")}</Badge>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </CardContent>
            </Card>
          );
        })}
      </div>
      <Card>
        <CardHeader>
          <CardTitle>{t("content.notes")}</CardTitle>
        </CardHeader>
        <CardContent>
          {notes.length === 0 ? (
            <p className="text-sm text-ink-500">{t("content.noNotes")}</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {notes.map((s) => (
                <li key={s.id} className="rounded-xl bg-sand-100 p-3 text-sm">
                  <p className="mb-1 text-xs font-semibold text-ink-500">{f.date(s.date)}</p>
                  <p className="text-ink-800" dir="auto">
                    {s.notes}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

const CRITERIA = ["content", "trainer", "organisation", "overall"] as const;

export function EvaluationsTab({ session, data }: { session: Session; data: SessionData }) {
  const t = useTranslations("training");
  const db = useDB();
  const f = useFmt();
  const evals = values(db.evaluations).filter((e) => e.sessionId === session.id);
  const responseRate = data.seated.length ? evals.length / data.seated.length : null;
  const avg = (k: (typeof CRITERIA)[number]) => (evals.length ? evals.reduce((s, e) => s + e.ratings[k], 0) / evals.length : null);
  const comments = evals.filter((e) => e.comment).sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
  if (evals.length === 0) return <EmptyState icon={<Star />} title={t("evaluations.empty")} body={t("evaluations.emptyBody")} />;
  const overall = avg("overall") ?? 0;
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Card>
        <CardContent className="flex flex-col items-center gap-3 py-6 text-center">
          <ProgressRing value={overall / 5} size={112} stroke={10} color={overall < 3.5 ? "var(--color-accent-500)" : undefined}>
            <span className="text-2xl font-bold">{f.number(overall, 1)}</span>
          </ProgressRing>
          <p className="text-sm font-medium text-ink-600">{t("evaluations.overall")}</p>
          <p className="text-xs text-ink-500">{t("evaluations.responses", { n: evals.length, rate: f.pct(responseRate) })}</p>
        </CardContent>
      </Card>
      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle>{t("evaluations.criteria")}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {CRITERIA.map((k) => {
            const v = avg(k) ?? 0;
            return (
              <div key={k}>
                <div className="mb-1 flex items-center justify-between text-sm">
                  <span className="text-ink-700">{t(`evaluations.criterion.${k}`)}</span>
                  <span className="inline-flex items-center gap-1 font-semibold tabular text-ink-900">
                    <Star className="size-3.5 fill-amber-400 text-amber-400" />
                    {f.number(v, 1)}
                  </span>
                </div>
                <div className="h-2.5 overflow-hidden rounded-full bg-ink-100">
                  <div className="h-full rounded-full bg-gradient-to-r from-amber-300 to-amber-500" style={{ width: `${(v / 5) * 100}%` }} />
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>
      <Card className="lg:col-span-3">
        <CardHeader>
          <CardTitle>{t("evaluations.comments")}</CardTitle>
        </CardHeader>
        <CardContent>
          {comments.length === 0 ? (
            <p className="text-sm text-ink-500">{t("evaluations.noComments")}</p>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2">
              {comments.map((e) => (
                <li key={e.id} className="rounded-2xl bg-sand-100 p-3">
                  <MessageSquareQuote className="mb-1 size-4 text-ink-400" />
                  <p className="text-sm text-ink-800" dir="auto">
                    {e.comment}
                  </p>
                  <p className="mt-2 flex items-center gap-1 text-xs text-ink-500">
                    <Star className="size-3 fill-amber-400 text-amber-400" />
                    {e.ratings.overall}/5 · {f.date(e.submittedAt)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
