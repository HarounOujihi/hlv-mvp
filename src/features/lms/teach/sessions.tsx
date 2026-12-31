"use client";

import { ChevronDown, Presentation } from "lucide-react";
import { useMemo, useState } from "react";
import { useTranslations } from "use-intl";
import { FilterChips } from "@/components/common/controls";
import { EmptyState, PageHeader } from "@/components/common/page";
import { SiteChip, StatusBadge } from "@/components/common/status";
import { Badge } from "@/components/ui/badge";
import { Avatar, ProgressBar, ProgressRing } from "@/components/ui/primitives";
import { useUser } from "@/data/auth";
import { useScopedList } from "@/data/scoped";
import { useDB } from "@/data/store";
import { statsFor } from "@/domain/rules/training";
import type { Session } from "@/domain/types";
import { useFmt, useL } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { useMyTrainer } from "../hooks";
import { rosterOf } from "../logic";
import { CourseCover } from "../ui";

type Filter = "active" | "upcoming" | "past";
const GROUP: Record<Session["status"], Filter> = {
  ongoing: "active", full: "active",
  draft: "upcoming", planned: "upcoming", open: "upcoming",
  completed: "past", closed: "past", cancelled: "past",
};

export function TeachSessionsPage() {
  const t = useTranslations("lms.teach.sessions");
  const user = useUser();
  const trainer = useMyTrainer();
  const sessions = useScopedList("sessions", "slot.teach");
  const [filter, setFilter] = useState<Filter>("active");
  const mine = useMemo(
    () => sessions.filter((s) => user.trainerId && (s.leadTrainerId === user.trainerId || s.coTrainerIds.includes(user.trainerId))).sort((a, b) => a.startDate.localeCompare(b.startDate)),
    [sessions, user.trainerId],
  );
  const groups: Record<Filter, Session[]> = { active: [], upcoming: [], past: [] };
  for (const s of mine) groups[GROUP[s.status]].push(s);
  const list = groups[filter];

  if (!trainer) return <EmptyState icon={<Presentation />} title={t("noProfile")} />;

  return (
    <div className="animate-fade-in">
      <PageHeader title={t("title")} subtitle={t("subtitle", { n: mine.length })} />
      <FilterChips
        className="mb-4"
        value={filter}
        onChange={setFilter}
        options={(["active", "upcoming", "past"] as const).map((k) => ({ value: k, label: t(`filter.${k}`), count: groups[k].length }))}
      />
      {list.length === 0 ? (
        <EmptyState icon={<Presentation />} title={t("empty")} />
      ) : (
        <div className="flex flex-col gap-3">
          {list.map((s, i) => (
            <SessionCard key={s.id} session={s} lead={s.leadTrainerId === user.trainerId} defaultOpen={i === 0} />
          ))}
        </div>
      )}
    </div>
  );
}

function SessionCard({ session, lead, defaultOpen }: { session: Session; lead: boolean; defaultOpen: boolean }) {
  const t = useTranslations("lms.teach.sessions");
  const db = useDB();
  const l = useL();
  const f = useFmt();
  const enrollments = useScopedList("enrollments", "slot.teach");
  const [open, setOpen] = useState(defaultOpen);
  const course = db.courses[session.courseId];
  const roster = useMemo(() => rosterOf(enrollments, session.id), [enrollments, session.id]);
  const slots = useMemo(() => Object.values(db.slots).filter((s) => s.sessionId === session.id && s.status !== "cancelled"), [db.slots, session.id]);
  const done = slots.filter((s) => s.status === "done").length;
  const rows = useMemo(
    () =>
      roster
        .map((e) => {
          const lr = db.learners[e.learnerId];
          const stats = statsFor(db, e);
          const last = Object.values(db.quizAttempts)
            .filter((q) => q.enrollmentId === e.id)
            .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))[0];
          return { e, name: lr ? `${lr.firstName} ${lr.lastName}` : "—", stats, last };
        })
        .sort((a, b) => a.name.localeCompare(b.name)),
    [roster, db],
  );
  const avgProgress = rows.length ? rows.reduce((n, r) => n + r.stats.progressPct, 0) / rows.length : 0;
  const attRows = rows.filter((r) => r.stats.attendancePct != null);
  const avgAttendance = attRows.length ? attRows.reduce((n, r) => n + (r.stats.attendancePct ?? 0), 0) / attRows.length : null;

  return (
    <article className="overflow-hidden rounded-3xl bg-white shadow-card ring-1 ring-ink-100">
      <button type="button" onClick={() => setOpen(!open)} className="flex w-full items-center gap-3 p-4 text-start sm:p-5" aria-expanded={open}>
        {course && <CourseCover course={course} compact />}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <StatusBadge group="sessionStatus" value={session.status} />
            <Badge tone={lead ? "brand" : "neutral"}>{lead ? t("lead") : t("coTrainer")}</Badge>
          </div>
          <h3 className="mt-1 truncate font-semibold text-ink-900">{course ? l(course.title) : session.code}</h3>
          <div className="flex flex-wrap items-center gap-x-2 text-xs text-ink-500">
            <span dir="ltr">{session.code}</span>
            <span>
              {f.dateShort(session.startDate)} → {f.dateShort(session.endDate)}
            </span>
            <SiteChip siteId={session.siteId} compact />
          </div>
        </div>
        <ProgressRing value={avgProgress} size={48} stroke={5}>
          {Math.round(avgProgress * 100)}
        </ProgressRing>
        <ChevronDown className={cn("size-5 shrink-0 text-ink-400 transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div className="border-t border-ink-100 animate-fade-in">
          <div className="grid grid-cols-3 divide-x divide-ink-100 border-b border-ink-100 text-center rtl:divide-x-reverse">
            <Metric label={t("slotsDone")} value={`${done}/${slots.length}`} />
            <Metric label={t("avgAttendance")} value={f.pct(avgAttendance)} />
            <Metric label={t("learners")} value={String(roster.length)} />
          </div>
          {rows.length === 0 ? (
            <p className="p-6 text-center text-sm text-ink-400">{t("noLearners")}</p>
          ) : (
            <>
              <div className="hidden grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))] gap-3 px-5 pt-3 text-xs font-semibold uppercase tracking-wide text-ink-400 md:grid">
                <span>{t("learner")}</span>
                <span>{t("progress")}</span>
                <span>{t("attendance")}</span>
                <span>{t("lastQuiz")}</span>
              </div>
              <ul className="divide-y divide-ink-100">
                {rows.map(({ e, name, stats, last }) => (
                  <li key={e.id} className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-2 px-4 py-3 md:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))] md:px-5">
                    <div className="col-span-2 flex min-w-0 items-center gap-2.5 md:col-span-1">
                      <Avatar name={name} size="sm" />
                      <span className="truncate text-sm font-medium text-ink-900">{name}</span>
                      <StatusBadge group="enrollmentStatus" value={e.status} className="ms-auto md:hidden" />
                    </div>
                    <div className="col-span-2 flex items-center gap-2 md:col-span-1">
                      <span className="w-20 text-xs text-ink-500 md:hidden">{t("progress")}</span>
                      <ProgressBar value={stats.progressPct} className="flex-1" />
                      <span className="w-10 text-end text-xs font-semibold tabular">{f.pct(stats.progressPct)}</span>
                    </div>
                    <div className="flex items-center gap-2 text-sm">
                      <span className="text-xs text-ink-500 md:hidden">{t("attendance")}</span>
                      <span className={cn("font-semibold tabular", stats.attendancePct != null && stats.attendancePct < (course?.minAttendancePct ?? 80) / 100 ? "text-rose-600" : "text-ink-800")}>{f.pct(stats.attendancePct)}</span>
                    </div>
                    <div className="flex items-center gap-2 text-sm">
                      <span className="text-xs text-ink-500 md:hidden">{t("lastQuiz")}</span>
                      {last ? <Badge tone={last.passed ? "success" : "danger"}>{t("score", { n: last.score })}</Badge> : <span className="text-ink-300">—</span>}
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </article>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="px-2 py-3">
      <div className="text-lg font-bold text-ink-900 tabular">{value}</div>
      <div className="text-xs text-ink-500">{label}</div>
    </div>
  );
}
