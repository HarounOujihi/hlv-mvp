"use client";

import { Flag, UserRound } from "lucide-react";
import { useMemo, useState } from "react";
import { useTranslations } from "use-intl";
import { Stat } from "@/components/common/kpi";
import { EmptyState, PageHeader, Section } from "@/components/common/page";
import { StatusBadge } from "@/components/common/status";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Sheet } from "@/components/ui/sheet";
import { useUser } from "@/data/auth";
import { useScopedList } from "@/data/scoped";
import { useCollection } from "@/data/store";
import { expectedMinutes, isPayrollLocked, scheduleDay, withSchedule, workedMinutes } from "@/domain/rules/hr";
import type { ISODate, TimeEntry } from "@/domain/types";
import { today } from "@/lib/clock";
import { useFmt } from "@/lib/i18n";
import { periodFor, useHolidaySet } from "../data";
import { CorrectionSheet, EntryDetail, minutesLabel, MonthHeatmap } from "./shared";

export function MyTimePage() {
  const t = useTranslations("hr");
  const f = useFmt();
  const user = useUser();
  const employees = useCollection("employees");
  const schedules = useCollection("workSchedules");
  const periods = useCollection("payrollPeriods");
  const me = user.employeeId ? employees[user.employeeId] : undefined;
  const entries = useScopedList("timeEntries", "time.self");
  const mine = useMemo(() => entries.filter((e) => e.employeeId === me?.id), [entries, me?.id]);
  const holidays = useHolidaySet(me?.siteId);
  const [day, setDay] = useState<{ date: ISODate; entry?: TimeEntry } | null>(null);
  const [reporting, setReporting] = useState<TimeEntry | null>(null);
  const now = today();
  const month = now.slice(0, 7);

  if (!me) {
    return (
      <div className="animate-fade-in">
        <PageHeader title={t("me.timeTitle")} />
        <EmptyState icon={<UserRound />} title={t("me.noEmployee")} body={t("me.noEmployeeBody")} />
      </div>
    );
  }

  const schedule = schedules[me.workScheduleId];
  const monthEntries = mine.filter((e) => e.date.startsWith(month) && e.date <= now).sort((a, b) => b.date.localeCompare(a.date));
  const expected = monthEntries.reduce((s, e) => s + (e.date < now ? expectedMinutes(withSchedule(e, schedule)) : 0), 0);
  const worked = monthEntries.reduce((s, e) => s + workedMinutes(e), 0);
  const openDay = day ? (day.entry ? mine.find((e) => e.id === day.entry?.id) : undefined) : undefined;
  const slot = day ? scheduleDay(schedule, day.date) : undefined;
  const locked = (d: ISODate) => {
    const p = periodFor(periods, me.siteId, d);
    return !!p && isPayrollLocked(p.status);
  };

  return (
    <div className="animate-fade-in">
      <PageHeader eyebrow={t("me.eyebrow")} title={t("me.timeTitle")} subtitle={t("me.timeSubtitle")} />
      <div className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label={t("me.expectedMonth")} value={minutesLabel(expected)} />
        <Stat label={t("me.workedMonth")} value={minutesLabel(worked)} />
        <Stat label={t("time.statAnomalies")} value={monthEntries.filter((e) => e.status === "anomaly").length} />
        <Stat label={t("me.pendingReports")} value={mine.filter((e) => e.corrections.some((c) => c.status === "pending")).length} />
      </div>
      <div className="grid gap-5 lg:grid-cols-5">
        <Card className="lg:col-span-2">
          <CardContent>
            <MonthHeatmap entries={mine} schedule={schedule} holidays={holidays} onDay={(date, entry) => setDay({ date, entry })} />
          </CardContent>
        </Card>
        <Section title={t("me.entriesTitle")} className="lg:col-span-3">
          {monthEntries.length === 0 ? (
            <EmptyState title={t("me.noEntries")} />
          ) : (
            <ul className="flex flex-col gap-2">
              {monthEntries.map((e) => (
                <li key={e.id}>
                  <button
                    type="button"
                    onClick={() => setDay({ date: e.date, entry: e })}
                    className="flex w-full items-center justify-between gap-3 rounded-2xl bg-white p-3.5 text-start shadow-card ring-1 ring-ink-100 transition hover:ring-brand-200"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold capitalize text-ink-900">{f.dateLong(e.date)}</div>
                      <bdi dir="ltr" className="text-xs tabular text-ink-500">{`${e.clockIn ?? "--:--"} – ${e.clockOut ?? "--:--"}`}</bdi>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <StatusBadge group="timeStatus" value={e.status} />
                      {e.corrections.some((c) => c.status === "pending") && <Badge tone="warning">{t("time.pendingCorrection")}</Badge>}
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>

      {day && (
        <Sheet open onOpenChange={(o) => !o && setDay(null)} title={f.dateLong(day.date)} size="md">
          <EntryDetail
            entry={openDay}
            date={day.date}
            expected={slot ? { start: slot.start, end: slot.end } : undefined}
            actions={
              openDay && day.date <= now ? (
                locked(day.date) ? (
                  <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">{t("time.lockedPeriod")}</p>
                ) : (
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setReporting(openDay);
                      setDay(null);
                    }}
                  >
                    <Flag />
                    {t("time.reportError")}
                  </Button>
                )
              ) : (
                <p className="text-sm text-ink-500">{t("me.noEntryDay")}</p>
              )
            }
          />
        </Sheet>
      )}
      {reporting && <CorrectionSheet open onOpenChange={(o) => !o && setReporting(null)} entry={reporting} mode="self" />}
    </div>
  );
}
