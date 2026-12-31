"use client";

import { BarChart3, CalendarCheck2, Clock, MessageSquareQuote, Star } from "lucide-react";
import { useMemo } from "react";
import { useTranslations } from "use-intl";
import { BarsChart } from "@/components/common/charts";
import { KpiCard } from "@/components/common/kpi";
import { EmptyState, PageHeader, Section } from "@/components/common/page";
import { Card, CardContent } from "@/components/ui/card";
import { useUser } from "@/data/auth";
import { useScopedList } from "@/data/scoped";
import { useDB } from "@/data/store";
import { slotMinutes } from "@/domain/rules/training";
import { today } from "@/lib/clock";
import { addMonths, monthOf } from "@/lib/dates";
import { useFmt, useL } from "@/lib/i18n";
import { sum } from "@/lib/utils";
import { evaluationSite, useMySlots, useMyTrainer } from "../hooks";
import { Stars } from "../ui";

export function TeachActivityPage() {
  const t = useTranslations("lms.teach.activity");
  const f = useFmt();
  const l = useL();
  const db = useDB();
  const user = useUser();
  const trainer = useMyTrainer();
  const slots = useMySlots();
  const evaluations = useScopedList("evaluations", "slot.teach", evaluationSite);
  const month = monthOf(today());
  const prev = addMonths(month, -1);

  const data = useMemo(() => {
    const done = slots.filter((s) => s.status === "done");
    const hoursIn = (m: string) => sum(done.filter((s) => monthOf(s.date) === m).map(slotMinutes)) / 60;
    const months = Array.from({ length: 6 }, (_, i) => addMonths(month, i - 5));
    const sessionsIn = (m: string) => new Set(done.filter((s) => monthOf(s.date) === m).map((s) => s.sessionId)).size;
    const mySessions = new Set(
      Object.values(db.sessions)
        .filter((s) => user.trainerId && (s.leadTrainerId === user.trainerId || s.coTrainerIds.includes(user.trainerId)))
        .map((s) => s.id),
    );
    const evals = evaluations.filter((e) => mySessions.has(e.sessionId)).sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
    const avg = evals.length ? sum(evals.map((e) => e.ratings.trainer)) / evals.length : null;
    return {
      hours: hoursIn(month),
      prevHours: hoursIn(prev),
      sessions: sessionsIn(month),
      prevSessions: sessionsIn(prev),
      slotsDone: done.filter((s) => monthOf(s.date) === month).length,
      chart: months.map((m) => ({ month: f.monthShort(m), hours: Math.round(hoursIn(m) * 10) / 10 })),
      spark: months.map(hoursIn),
      evals,
      avg,
    };
  }, [slots, evaluations, db.sessions, user.trainerId, month, prev, f]);

  if (!trainer) return <EmptyState icon={<BarChart3 />} title={t("noProfile")} />;
  const delta = (a: number, b: number) => (b > 0 ? (a - b) / b : null);

  return (
    <div className="animate-fade-in">
      <PageHeader title={t("title")} subtitle={f.monthYear(month)} />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label={t("hoursMonth")} value={f.hours(data.hours)} delta={delta(data.hours, data.prevHours)} deltaLabel={t("vsPrev")} spark={data.spark} icon={<Clock />} />
        <KpiCard label={t("hoursPrev")} value={f.hours(data.prevHours)} icon={<Clock />} tone="sky" deltaLabel={f.monthYear(prev)} />
        <KpiCard label={t("sessions")} value={data.sessions} delta={delta(data.sessions, data.prevSessions)} deltaLabel={t("slotsDone", { n: data.slotsDone })} icon={<CalendarCheck2 />} tone="violet" />
        <KpiCard label={t("rating")} value={data.avg == null ? "—" : `${f.number(data.avg, 1)} / 5`} deltaLabel={t("ratingCount", { n: data.evals.length })} icon={<Star />} tone="amber" />
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <Section title={t("chartTitle")}>
          <Card>
            <CardContent>
              <BarsChart data={data.chart} xKey="month" series={[{ key: "hours", label: t("hoursSeries") }]} valueFormatter={(v) => f.hours(v)} height={240} />
            </CardContent>
          </Card>
        </Section>
        <Section title={t("feedbackTitle")}>
          {data.evals.length === 0 ? (
            <EmptyState icon={<MessageSquareQuote />} title={t("noFeedback")} />
          ) : (
            <ul className="flex flex-col gap-2.5">
              {data.evals.slice(0, 6).map((e) => {
                const session = db.sessions[e.sessionId];
                const course = session ? db.courses[session.courseId] : undefined;
                return (
                  <li key={e.id} className="rounded-2xl bg-white p-3.5 shadow-card ring-1 ring-ink-100">
                    <div className="flex items-center justify-between gap-2">
                      <Stars value={e.ratings.trainer} size="sm" label={t("ratingAria", { n: e.ratings.trainer })} />
                      <span className="text-xs text-ink-400">{f.date(e.submittedAt)}</span>
                    </div>
                    {e.comment && (
                      <p className="mt-1.5 text-sm text-ink-700" dir="auto">
                        “{e.comment}”
                      </p>
                    )}
                    <p className="mt-1 truncate text-xs text-ink-500">{course ? l(course.title) : session?.code}</p>
                  </li>
                );
              })}
            </ul>
          )}
        </Section>
      </div>
    </div>
  );
}
