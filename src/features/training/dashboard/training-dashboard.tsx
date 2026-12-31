"use client";

import { AlertTriangle, CalendarCheck2, CalendarClock, CheckCheck, GraduationCap, Percent, ShieldAlert, Star, UserCheck } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Segmented } from "@/components/ui/primitives";
import { KpiCard } from "@/components/common/kpi";
import { EmptyState, PageHeader, Section } from "@/components/common/page";
import { useScopedList } from "@/data/scoped";
import { useDB } from "@/data/store";
import { SEAT_STATUSES, seatsTaken } from "@/domain/rules/training";
import type { DB, Enrollment, Evaluation, Session, SessionSlot, Attendance } from "@/domain/types";
import { today } from "@/lib/clock";
import { addDays, addMonths, monthEnd, monthOf, monthStart, startOfWeek } from "@/lib/dates";
import { useFmt, useTranslations } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { useConflicts } from "../shared/conflicts";
import { attendanceSite, effectiveStatus, evaluationSite, href, LOW_ATTENDANCE, LOW_FILL, personName, slotHours } from "../shared/lib";
import { SessionCard } from "../shared/ui";

type Period = "month" | "last" | "quarter";

interface Inputs {
  sessions: Session[];
  slots: SessionSlot[];
  enrollments: Enrollment[];
  attendance: Attendance[];
  evaluations: Evaluation[];
}

interface Kpis {
  planned: number;
  delivered: number;
  fill: number | null;
  attendance: number | null;
  completion: number | null;
  trained: number;
  satisfaction: number | null;
  hours: number;
}

/** plans/08 §1 training indicators over [from, to]. */
function computeKpis(x: Inputs, from: string, to: string, day: string): Kpis {
  const inRange = (d: string) => d >= from && d <= to;
  const slotSessions = new Set(x.slots.filter((s) => s.status !== "cancelled" && inRange(s.date)).map((s) => s.sessionId));
  const planned = x.sessions.filter((s) => s.status !== "cancelled" && slotSessions.has(s.id)).length;
  const deliveredSessions = x.sessions.filter((s) => inRange(s.endDate) && ["completed", "closed"].includes(effectiveStatus(s, day)));
  const starting = x.sessions.filter((s) => s.status !== "cancelled" && s.status !== "draft" && inRange(s.startDate));
  const cap = starting.reduce((a, s) => a + s.capacity, 0);
  const seats = starting.reduce((a, s) => a + seatsTaken(x.enrollments, s.id), 0);
  const doneSlots = new Set(x.slots.filter((s) => s.status === "done" && inRange(s.date)).map((s) => s.id));
  const att = x.attendance.filter((a) => doneSlots.has(a.slotId));
  const present = att.filter((a) => a.status === "present" || a.status === "late").length;
  const ended = new Set(x.sessions.filter((s) => inRange(s.endDate)).map((s) => s.id));
  const finished = x.enrollments.filter((e) => ended.has(e.sessionId) && (e.status === "completed" || e.status === "failed"));
  const completed = finished.filter((e) => e.status === "completed");
  const ev = x.evaluations.filter((e) => inRange(e.submittedAt.slice(0, 10)));
  return {
    planned,
    delivered: deliveredSessions.length,
    fill: cap ? seats / cap : null,
    attendance: att.length ? present / att.length : null,
    completion: finished.length ? completed.length / finished.length : null,
    trained: new Set(completed.map((e) => e.learnerId)).size,
    satisfaction: ev.length ? ev.reduce((a, e) => a + e.ratings.overall, 0) / ev.length : null,
    hours: x.slots.filter((s) => doneSlots.has(s.id)).reduce((h, s) => h + slotHours(s), 0),
  };
}

export function TrainingDashboard() {
  const t = useTranslations("training");
  const f = useFmt();
  const db = useDB();
  const sessions = useScopedList("sessions", "dashboard.training");
  const slots = useScopedList("slots", "dashboard.training");
  const enrollments = useScopedList("enrollments", "dashboard.training");
  const attendance = useScopedList("attendance", "dashboard.training", attendanceSite);
  const evaluations = useScopedList("evaluations", "dashboard.training", evaluationSite);
  const trainers = useScopedList("trainers", "dashboard.training");
  const { errors, warnings } = useConflicts();
  const [period, setPeriod] = useState<Period>("month");
  const day = today();
  const month = monthOf(day);

  const { current, previous, spark } = useMemo(() => {
    const x = { sessions, slots, enrollments, attendance, evaluations };
    const range = (p: Period, shift = 0): [string, string] => {
      if (p === "month") return [monthStart(addMonths(month, shift)), monthEnd(addMonths(month, shift))];
      if (p === "last") return [monthStart(addMonths(month, shift - 1)), monthEnd(addMonths(month, shift - 1))];
      return [monthStart(addMonths(month, shift * 3 - 2)), monthEnd(addMonths(month, shift * 3))];
    };
    const [a, b] = range(period);
    const [pa, pb] = range(period, -1);
    const months = Array.from({ length: 6 }, (_, i) => addMonths(month, i - 5));
    return {
      current: computeKpis(x, a, b, day),
      previous: computeKpis(x, pa, pb, day),
      spark: months.map((m) => computeKpis(x, monthStart(m), monthEnd(m), day)),
    };
  }, [sessions, slots, enrollments, attendance, evaluations, period, month, day]);

  const delta = (a: number | null, b: number | null) => (a != null && b ? (a - b) / b : null);
  const series = (k: keyof Kpis) => spark.map((s) => s[k] ?? 0);

  const risks = useMemo(() => {
    const out: { s: Session; reason: "fill" | "attendance"; value: number }[] = [];
    for (const s of sessions) {
      const st = effectiveStatus(s, day);
      if ((st === "open" || st === "planned") && s.startDate <= addDays(day, 30)) {
        const taken = seatsTaken(enrollments, s.id);
        if (taken < s.minParticipants || taken / Math.max(1, s.capacity) < LOW_FILL) out.push({ s, reason: "fill", value: taken / Math.max(1, s.capacity) });
      }
      if (st === "ongoing") {
        const done = new Set(slots.filter((x) => x.sessionId === s.id && x.status === "done").map((x) => x.id));
        const att = attendance.filter((a) => done.has(a.slotId));
        const rate = att.length ? att.filter((a) => a.status === "present" || a.status === "late").length / att.length : null;
        if (rate != null && rate < LOW_ATTENDANCE) out.push({ s, reason: "attendance", value: rate });
      }
    }
    return out.sort((a, b) => a.value - b.value);
  }, [sessions, enrollments, slots, attendance, day]);

  const upcoming = useMemo(
    () =>
      sessions
        .filter((s) => s.startDate >= day && s.status !== "cancelled" && s.status !== "draft")
        .sort((a, b) => a.startDate.localeCompare(b.startDate))
        .slice(0, 6),
    [sessions, day],
  );

  return (
    <>
      <PageHeader
        title={t("dashboard.title")}
        subtitle={t("dashboard.subtitle", { date: f.dateLong(day) })}
        actions={
          <Segmented<Period>
            value={period}
            onChange={setPeriod}
            options={[
              { value: "month", label: t("dashboard.period.month") },
              { value: "last", label: t("dashboard.period.last") },
              { value: "quarter", label: t("dashboard.period.quarter") },
            ]}
          />
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label={t("kpi.sessionsPlanned")} value={current.planned} delta={delta(current.planned, previous.planned)} spark={series("planned")} icon={<CalendarClock />} href="/training/sessions/" info={<p>{t("kpi.def.planned")}</p>} />
        <KpiCard label={t("kpi.sessionsDelivered")} value={current.delivered} delta={delta(current.delivered, previous.delivered)} spark={series("delivered")} icon={<CheckCheck />} tone="emerald" info={<p>{t("kpi.def.delivered")}</p>} />
        <KpiCard label={t("kpi.fillRate")} value={f.pct(current.fill)} delta={delta(current.fill, previous.fill)} spark={series("fill")} icon={<Percent />} tone="violet" targetStatus={current.fill == null ? null : current.fill >= 0.75 ? "ok" : current.fill >= 0.6 ? "warn" : "crit"} targetLabel={t("kpi.target", { v: f.pct(0.75) })} info={<p>{t("kpi.def.fill")}</p>} />
        <KpiCard label={t("kpi.attendanceRate")} value={f.pct(current.attendance)} delta={delta(current.attendance, previous.attendance)} spark={series("attendance")} icon={<UserCheck />} tone="sky" info={<p>{t("kpi.def.attendance")}</p>} />
        <KpiCard label={t("kpi.completionRate")} value={f.pct(current.completion)} delta={delta(current.completion, previous.completion)} spark={series("completion")} icon={<CalendarCheck2 />} tone="emerald" info={<p>{t("kpi.def.completion")}</p>} />
        <KpiCard label={t("kpi.learnersTrained")} value={current.trained} delta={delta(current.trained, previous.trained)} spark={series("trained")} icon={<GraduationCap />} tone="accent" info={<p>{t("kpi.def.trained")}</p>} />
        <KpiCard label={t("kpi.satisfaction")} value={current.satisfaction != null ? `${f.number(current.satisfaction, 1)}/5` : "—"} delta={delta(current.satisfaction, previous.satisfaction)} spark={series("satisfaction")} icon={<Star />} tone="amber" targetStatus={current.satisfaction == null ? null : current.satisfaction >= 4 ? "ok" : current.satisfaction >= 3.5 ? "warn" : "crit"} targetLabel={t("kpi.target", { v: f.number(4, 1) })} info={<p>{t("kpi.def.satisfaction")}</p>} />
        <KpiCard label={t("kpi.conflicts")} value={errors + warnings} deltaLabel={t("dashboard.conflictsSplit", { e: errors, w: warnings })} icon={<ShieldAlert />} tone={errors ? "accent" : "brand"} href="/training/conflicts/" />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <AlertTriangle className="size-4 text-amber-500" />
              {t("dashboard.atRisk")}
            </CardTitle>
            <Badge tone={risks.length ? "warning" : "success"}>{risks.length}</Badge>
          </CardHeader>
          <CardContent>
            {risks.length === 0 ? (
              <p className="text-sm text-ink-500">{t("dashboard.noRisk")}</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {risks.slice(0, 8).map(({ s, reason, value }) => (
                  <li key={`${s.id}-${reason}`}>
                    <Link href={href.session(s.id, reason === "fill" ? "participants" : "attendance")} className="flex items-center gap-3 rounded-xl bg-ink-50 px-3 py-2 hover:bg-amber-50">
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-mono text-xs font-semibold text-ink-800" dir="ltr">
                          {s.code}
                        </p>
                        <p className="text-xs text-ink-500">{t(`dashboard.risk.${reason}`)}</p>
                      </div>
                      <span className={cn("text-sm font-bold tabular", value < 0.35 ? "text-rose-600" : "text-amber-600")}>{f.pct(value)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>{t("dashboard.heatmap")}</CardTitle>
          </CardHeader>
          <CardContent>
            <TrainerHeatmap trainers={trainers} slots={slots} db={db} />
          </CardContent>
        </Card>
      </div>

      <Section
        className="mt-6"
        title={t("dashboard.upcoming")}
        actions={
          <Button asChild variant="ghost" size="sm">
            <Link href="/training/sessions/">{t("dashboard.allSessions")}</Link>
          </Button>
        }
      >
        {upcoming.length === 0 ? (
          <EmptyState title={t("sessions.emptyTitle")} />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {upcoming.map((s) => (
              <SessionCard key={s.id} session={s} status={effectiveStatus(s, day)} taken={enrollments.filter((e) => e.sessionId === s.id && SEAT_STATUSES[e.status]).length} />
            ))}
          </div>
        )}
      </Section>
    </>
  );
}

/** Trainers × next 4 weeks: planned hours vs maxHoursPerWeek. */
function TrainerHeatmap({ trainers, slots, db }: { trainers: DB["trainers"][string][]; slots: SessionSlot[]; db: DB }) {
  const t = useTranslations("training");
  const f = useFmt();
  const day = today();
  const weeks = Array.from({ length: 4 }, (_, i) => addDays(startOfWeek(day), i * 7));
  const all = Object.values(db.slots).filter((s) => s.status !== "cancelled");
  const visibleSlots = new Set(slots.map((s) => s.trainerId));
  const rows = trainers
    .filter((tr) => visibleSlots.has(tr.id))
    .map((tr) => ({
      tr,
      cells: weeks.map((w) => all.filter((s) => s.trainerId === tr.id && s.date >= w && s.date <= addDays(w, 6)).reduce((h, s) => h + slotHours(s), 0)),
    }))
    .sort((a, b) => b.cells.reduce((x, y) => x + y, 0) - a.cells.reduce((x, y) => x + y, 0))
    .slice(0, 10);
  if (rows.length === 0) return <p className="text-sm text-ink-500">{t("dashboard.noLoad")}</p>;
  const color = (ratio: number) =>
    ratio === 0 ? "bg-ink-50 text-ink-300" : ratio > 1 ? "bg-rose-500 text-white" : ratio > 0.8 ? "bg-amber-400 text-white" : ratio > 0.5 ? "bg-brand-500 text-white" : ratio > 0.25 ? "bg-brand-300 text-brand-950" : "bg-brand-100 text-brand-800";
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[420px] border-separate border-spacing-1 text-sm">
        <thead>
          <tr className="text-xs text-ink-500">
            <th className="text-start font-medium">{t("trainers.trainer")}</th>
            {weeks.map((w) => (
              <th key={w} className="font-medium">
                <bdi>{f.dateShort(w)}</bdi>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ tr, cells }) => (
            <tr key={tr.id}>
              <th scope="row" className="max-w-40 truncate pe-2 text-start font-medium text-ink-800">
                <Link href={href.trainer(tr.id)} className="hover:text-brand-700">
                  {personName(tr)}
                </Link>
              </th>
              {cells.map((h, i) => (
                <td key={i} className={cn("h-10 rounded-lg text-center text-xs font-semibold tabular", color(h / Math.max(1, tr.maxHoursPerWeek)))} title={`${f.hours(h)} / ${f.hours(tr.maxHoursPerWeek)}`}>
                  {h ? f.number(h, 1) : "·"}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-xs text-ink-400">{t("dashboard.heatmapHint")}</p>
    </div>
  );
}
