"use client";

import { AlertTriangle, CalendarDays, ChevronLeft, ChevronRight, CloudOff, FileUp, PencilLine, Palmtree, UserX } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { useTranslations } from "use-intl";
import { DataTable, type Column } from "@/components/common/data-table";
import { FilterChips } from "@/components/common/controls";
import { Stat } from "@/components/common/kpi";
import { EmptyState, PageHeader, Section } from "@/components/common/page";
import { SiteChip, StatusBadge } from "@/components/common/status";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/primitives";
import { useScope, useUser } from "@/data/auth";
import { isVisible, useScopedList } from "@/data/scoped";
import { useCollection } from "@/data/store";
import { can } from "@/domain/permissions";
import { scheduleDay, workedMinutes } from "@/domain/rules/hr";
import type { Employee, Id, ISODate, TimeEntry } from "@/domain/types";
import { addDays, eachDay, startOfWeek } from "@/lib/dates";
import { today } from "@/lib/clock";
import { useFmt, useL } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { fullName, holidaysFor } from "../data";
import { EmployeeCell } from "../ui";
import { useEntryPermissions, useEntrySheets, type EntryTarget } from "./entry-sheets";
import { classifyDay, DAY_STYLES, minutesLabel, useDayKindLabel, type DayKind } from "./shared";

type Tab = "day" | "week" | "anomalies";

export function TimePage() {
  const t = useTranslations("hr");
  const params = useSearchParams();
  const user = useUser();
  const scope = useScope("time.read");
  const sites = useCollection("sites");
  const l = useL();
  const siteIds = useMemo(
    () => Object.values(sites).filter((s) => s.status === "active" && isVisible(scope, s.id)).map((s) => s.id),
    [sites, scope],
  );
  const [tab, setTab] = useState<Tab>((params.get("tab") as Tab | null) ?? "day");
  const [site, setSite] = useState<Id>(params.get("site") ?? siteIds[0] ?? "");
  const [date, setDate] = useState<ISODate>(params.get("date") ?? today());
  const activeSite = siteIds.includes(site) ? site : (siteIds[0] ?? "");
  const sheets = useEntrySheets();
  const canImport = can(user, "time.import", activeSite);

  return (
    <div className="animate-fade-in">
      <PageHeader
        eyebrow={t("module")}
        title={t("time.title")}
        subtitle={t("time.subtitle")}
        actions={
          canImport && (
            <Button asChild variant="secondary">
              <Link href={`/hr/time/import/?site=${activeSite}`}>
                <FileUp />
                {t("time.import")}
              </Link>
            </Button>
          )
        }
      />
      {siteIds.length === 0 ? (
        <EmptyState title={t("time.noSite")} />
      ) : (
        <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)}>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <TabsList>
              <TabsTrigger value="day">{t("time.tabDay")}</TabsTrigger>
              <TabsTrigger value="week">{t("time.tabWeek")}</TabsTrigger>
              <TabsTrigger value="anomalies">{t("time.tabAnomalies")}</TabsTrigger>
            </TabsList>
            <div className="flex flex-wrap items-center gap-2">
              {siteIds.length > 1 && (
                <Select value={activeSite} onChange={(e) => setSite(e.target.value)} className="min-w-40">
                  {siteIds.map((s) => (
                    <option key={s} value={s}>
                      {l(sites[s]?.name)}
                    </option>
                  ))}
                </Select>
              )}
              {tab !== "anomalies" && <DateNav date={date} onChange={setDate} step={tab === "week" ? 7 : 1} />}
            </div>
          </div>
          <TabsContent value="day">
            <DayView siteId={activeSite} date={date} onOpen={sheets.open} />
          </TabsContent>
          <TabsContent value="week">
            <WeekGrid siteId={activeSite} date={date} onOpen={sheets.open} />
          </TabsContent>
          <TabsContent value="anomalies">
            <Anomalies siteId={activeSite} onOpen={sheets.open} onGap={(d) => { setDate(d); setTab("day"); }} />
          </TabsContent>
        </Tabs>
      )}
      {sheets.element}
    </div>
  );
}

function DateNav({ date, onChange, step }: { date: ISODate; onChange: (d: ISODate) => void; step: number }) {
  const t = useTranslations("hr");
  const tc = useTranslations("common");
  return (
    <div className="flex items-center gap-1">
      <Button variant="secondary" size="icon" onClick={() => onChange(addDays(date, -step))} aria-label={t("common.previous")}>
        <ChevronLeft className="rtl:-scale-x-100" />
      </Button>
      <Input type="date" dir="ltr" value={date} onChange={(e) => e.target.value && onChange(e.target.value)} className="w-40" />
      <Button variant="secondary" size="icon" onClick={() => onChange(addDays(date, step))} aria-label={t("common.next")}>
        <ChevronRight className="rtl:-scale-x-100" />
      </Button>
      {date !== today() && (
        <Button variant="ghost" size="sm" onClick={() => onChange(today())}>
          {tc("labels.today")}
        </Button>
      )}
    </div>
  );
}

function KindPill({ kind }: { kind: DayKind }) {
  const label = useDayKindLabel();
  return <span className={cn("inline-flex h-6 items-center rounded-full px-2 text-xs font-semibold", DAY_STYLES[kind])}>{label(kind)}</span>;
}

interface DayRow {
  e: Employee;
  entry?: TimeEntry;
  slot?: { start: string; end: string };
  kind: DayKind;
}

type DayFilter = "all" | "anomalies" | "absent" | "late" | "overtime" | "notIn";

function useSiteDay(siteId: Id) {
  const employees = useScopedList("employees", "time.read");
  const entries = useScopedList("timeEntries", "time.read");
  const schedules = useCollection("workSchedules");
  const holidaysRec = useCollection("holidays");
  const sites = useCollection("sites");
  const holidays = useMemo(() => holidaysFor({ holidays: holidaysRec, sites }, siteId), [holidaysRec, sites, siteId]);
  const siteEmployees = useMemo(() => employees.filter((e) => e.siteId === siteId), [employees, siteId]);
  const index = useMemo(() => {
    const m = new Map<string, TimeEntry>();
    for (const e of entries) if (e.siteId === siteId) m.set(`${e.employeeId}|${e.date}`, e);
    return m;
  }, [entries, siteId]);
  return { siteEmployees, index, schedules, holidays };
}

function DayView({ siteId, date, onOpen }: { siteId: Id; date: ISODate; onOpen: (t: EntryTarget) => void }) {
  const t = useTranslations("hr");
  const f = useFmt();
  const user = useUser();
  const { siteEmployees, index, schedules, holidays } = useSiteDay(siteId);
  const [filter, setFilter] = useState<DayFilter>("all");
  const now = today();
  const holiday = holidays.has(date);

  const rows = useMemo<DayRow[]>(
    () =>
      siteEmployees
        .filter((e) => e.hireDate <= date && (!e.endDate || e.endDate >= date))
        .flatMap((e) => {
          const entry = index.get(`${e.id}|${date}`);
          const slot = scheduleDay(schedules[e.workScheduleId], date);
          if (!slot && !entry) return [];
          return [{ e, entry, slot, kind: classifyDay(entry, date, !!slot, holiday, now) }];
        })
        .sort((a, b) => fullName(a.e).localeCompare(fullName(b.e))),
    [siteEmployees, index, schedules, date, holiday, now],
  );

  const is = (r: DayRow, fl: DayFilter): boolean => {
    switch (fl) {
      case "all": return true;
      case "anomalies": return r.entry?.status === "anomaly";
      case "absent": return r.kind === "absent" || !!r.entry?.anomalies.includes("absent_unjustified") || r.kind === "leave";
      case "late": return !!r.entry?.anomalies.includes("late");
      case "overtime": return !!r.entry?.anomalies.includes("overtime");
      case "notIn": return !holiday && r.kind !== "leave" && !r.entry?.clockIn;
    }
  };
  const expected = rows.filter((r) => r.slot && !holiday);
  const clocked = rows.filter((r) => r.entry?.clockIn || r.entry?.clockOut).length;
  const justified = rows.filter((r) => r.kind === "leave").length;
  const gap = date < now && !holiday && expected.length - justified > 0 && clocked === 0;

  const columns: Column<DayRow>[] = [
    { key: "emp", header: t("time.colEmployee"), cell: (r) => <EmployeeCell employee={r.e} />, sortValue: (r) => fullName(r.e) },
    { key: "exp", header: t("time.expected"), cell: (r) => (r.slot ? <bdi dir="ltr" className="tabular text-ink-600">{`${r.slot.start}–${r.slot.end}`}</bdi> : "—") },
    {
      key: "act",
      header: t("time.actual"),
      cell: (r) => (r.entry?.clockIn || r.entry?.clockOut ? <bdi dir="ltr" className="font-medium tabular">{`${r.entry.clockIn ?? "--:--"}–${r.entry.clockOut ?? "--:--"}`}</bdi> : "—"),
      sortValue: (r) => r.entry?.clockIn ?? "99",
    },
    { key: "worked", header: t("time.worked"), align: "end", cell: (r) => (r.entry && workedMinutes(r.entry) ? <span className="tabular">{minutesLabel(workedMinutes(r.entry))}</span> : "—") },
    {
      key: "status",
      header: t("time.colStatus"),
      cell: (r) => (
        <div className="flex flex-wrap items-center gap-1">
          <KindPill kind={r.kind} />
          {r.entry?.anomalies.map((a) => (
            <StatusBadge key={a} group="anomaly" value={a} />
          ))}
          {r.entry?.corrections.some((c) => c.status === "pending") && <Badge tone="warning">{t("time.pendingCorrection")}</Badge>}
        </div>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2 text-sm text-ink-600">
        <CalendarDays className="size-4 text-ink-400" />
        <span className="font-medium capitalize text-ink-900">{f.dateLong(date)}</span>
        <SiteChip siteId={siteId} />
        {holiday && <Badge tone="brand">{t("time.kind.holiday")}</Badge>}
      </div>

      {gap && (
        <div className="flex flex-col gap-3 rounded-2xl bg-amber-50 p-4 ring-1 ring-inset ring-amber-200 sm:flex-row sm:items-center">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
            <CloudOff className="size-5" />
          </span>
          <div className="min-w-0 flex-1 text-sm text-amber-900">
            <div className="font-semibold">{t("time.gapTitle")}</div>
            <div className="text-amber-800/90">{t("time.gapBody", { n: expected.length - justified })}</div>
          </div>
          {can(user, "time.import", siteId) && (
            <Button asChild variant="accent" size="sm">
              <Link href={`/hr/time/import/?site=${siteId}&date=${date}`}>
                <FileUp />
                {t("time.gapAction")}
              </Link>
            </Button>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label={t("time.statExpected")} value={holiday ? 0 : expected.length} />
        <Stat label={t("time.statPresent")} value={clocked} hint={date === now ? t("time.inProgressHint") : undefined} />
        <Stat label={t("time.statJustified")} value={justified} />
        <Stat label={t("time.statAnomalies")} value={rows.filter((r) => r.entry?.status === "anomaly").length} />
      </div>

      <FilterChips
        value={filter}
        onChange={setFilter}
        options={(["all", "anomalies", "absent", "late", "overtime", "notIn"] as DayFilter[]).map((v) => ({ value: v, label: t(`time.filter.${v}`), count: rows.filter((r) => is(r, v)).length }))}
      />

      <DataTable
        rows={rows.filter((r) => is(r, filter))}
        columns={columns}
        rowKey={(r) => r.e.id}
        onRowClick={(r) => onOpen({ employee: r.e, date, entryId: r.entry?.id })}
        empty={<EmptyState title={t("time.dayEmpty")} />}
        card={(r) => (
          <div className="flex items-center justify-between gap-3">
            <EmployeeCell employee={r.e} sub={r.slot ? <bdi dir="ltr">{`${r.slot.start}–${r.slot.end}`}</bdi> : undefined} />
            <div className="flex shrink-0 flex-col items-end gap-1">
              <KindPill kind={r.kind} />
              {(r.entry?.clockIn || r.entry?.clockOut) && <bdi dir="ltr" className="text-xs font-medium tabular text-ink-700">{`${r.entry?.clockIn ?? "--:--"}–${r.entry?.clockOut ?? "--:--"}`}</bdi>}
            </div>
          </div>
        )}
      />
    </div>
  );
}

function WeekGrid({ siteId, date, onOpen }: { siteId: Id; date: ISODate; onOpen: (t: EntryTarget) => void }) {
  const t = useTranslations("hr");
  const f = useFmt();
  const label = useDayKindLabel();
  const { siteEmployees, index, schedules, holidays } = useSiteDay(siteId);
  const now = today();
  const days = eachDay(startOfWeek(date), addDays(startOfWeek(date), 6));
  const first = days[0] ?? date;
  const last = days[6] ?? date;
  const emps = siteEmployees
    .filter((e) => e.hireDate <= last && (!e.endDate || e.endDate >= first))
    .sort((a, b) => fullName(a).localeCompare(fullName(b)));
  if (emps.length === 0) return <EmptyState title={t("time.dayEmpty")} />;
  return (
    <Card className="overflow-hidden">
      <div className="flex items-center justify-between gap-2 border-b border-ink-100 px-4 py-3 text-sm">
        <span className="font-semibold text-ink-900">{t("time.weekOf", { from: f.dateShort(first), to: f.dateShort(last) })}</span>
        <SiteChip siteId={siteId} compact />
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] border-separate border-spacing-0 text-sm">
          <thead>
            <tr>
              <th className="sticky start-0 z-10 bg-white px-3 py-2 text-start text-xs font-semibold uppercase text-ink-500">{t("time.colEmployee")}</th>
              {days.map((d) => (
                <th key={d} className={cn("px-1 py-2 text-center text-xs font-medium text-ink-500", d === now && "text-brand-700")}>
                  <div className="uppercase">{f.weekdayShort(d)}</div>
                  <div className="tabular">{+d.slice(8, 10)}</div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {emps.map((e) => (
              <tr key={e.id} className="group">
                <td className="sticky start-0 z-10 max-w-48 border-t border-ink-100 bg-white px-3 py-2 group-hover:bg-ink-50">
                  <EmployeeCell employee={e} size="xs" />
                </td>
                {days.map((d) => {
                  const entry = index.get(`${e.id}|${d}`);
                  const slot = scheduleDay(schedules[e.workScheduleId], d);
                  const kind = classifyDay(entry, d, !!slot, holidays.has(d), now);
                  return (
                    <td key={d} className="border-t border-ink-100 p-1">
                      <button
                        type="button"
                        onClick={() => onOpen({ employee: e, date: d, entryId: entry?.id })}
                        title={`${fullName(e)} · ${f.date(d)} · ${label(kind)}`}
                        className={cn("flex h-11 w-full flex-col items-center justify-center rounded-lg text-[11px] font-semibold leading-tight tabular transition hover:brightness-95", DAY_STYLES[kind])}
                      >
                        {entry?.clockIn || entry?.clockOut ? (
                          <bdi dir="ltr">
                            {entry.clockIn ?? "--"}
                            <br />
                            {entry.clockOut ?? "--"}
                          </bdi>
                        ) : kind === "rest" || kind === "future" ? (
                          ""
                        ) : (
                          label(kind).slice(0, 3)
                        )}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap gap-x-3 gap-y-1.5 border-t border-ink-100 px-4 py-3">
        {(["ok", "late", "anomaly", "pending", "corrected", "leave", "absent", "holiday", "missing"] as DayKind[]).map((k) => (
          <span key={k} className="inline-flex items-center gap-1.5 text-xs text-ink-600">
            <span className={cn("size-3 rounded", DAY_STYLES[k])} />
            {label(k)}
          </span>
        ))}
      </div>
    </Card>
  );
}

/** Open anomalies worklist, pending corrections and data gaps (plans/07 §B). */
function Anomalies({ siteId, onOpen, onGap }: { siteId: Id; onOpen: (t: EntryTarget, mode?: "detail" | "correct" | "absence" | "justify") => void; onGap: (d: ISODate) => void }) {
  const t = useTranslations("hr");
  const f = useFmt();
  const user = useUser();
  const { siteEmployees, index, schedules, holidays } = useSiteDay(siteId);
  const entries = useScopedList("timeEntries", "time.read");
  const employeesById = useMemo(() => new Map(siteEmployees.map((e) => [e.id, e])), [siteEmployees]);
  const now = today();
  const canApprove = can(user, "time.correct.approve", siteId);

  const open = useMemo(
    () => entries.filter((e) => e.siteId === siteId && e.status === "anomaly" && e.date <= now).sort((a, b) => b.date.localeCompare(a.date)),
    [entries, siteId, now],
  );
  const groups = useMemo(() => {
    const m = new Map<Id, TimeEntry[]>();
    for (const e of open) m.set(e.employeeId, [...(m.get(e.employeeId) ?? []), e]);
    return [...m.entries()].sort((a, b) => b[1].length - a[1].length);
  }, [open]);
  const pending = entries.filter((e) => e.siteId === siteId && e.corrections.some((c) => c.status === "pending"));
  const gaps = useMemo(() => {
    const out: { date: ISODate; expected: number }[] = [];
    for (let d = addDays(now, -31); d < now; d = addDays(d, 1)) {
      if (holidays.has(d)) continue;
      let expected = 0;
      let clocked = 0;
      for (const e of siteEmployees) {
        if (e.hireDate > d || (e.endDate && e.endDate < d)) continue;
        if (!scheduleDay(schedules[e.workScheduleId], d)) continue;
        const en = index.get(`${e.id}|${d}`);
        if (en?.status === "justified") continue;
        expected++;
        if (en?.clockIn || en?.clockOut) clocked++;
      }
      if (expected > 0 && clocked === 0) out.push({ date: d, expected });
    }
    return out.reverse();
  }, [siteEmployees, index, schedules, holidays, now]);

  return (
    <div className="flex flex-col gap-6">
      {gaps.length > 0 && (
        <Section title={t("time.gapsTitle")} description={t("time.gapsHint")}>
          <div className="flex flex-col gap-2">
            {gaps.map((g) => (
              <div key={g.date} className="flex flex-wrap items-center gap-3 rounded-2xl bg-amber-50 px-4 py-3 ring-1 ring-inset ring-amber-200">
                <CloudOff className="size-4 text-amber-700" />
                <span className="flex-1 text-sm font-medium capitalize text-amber-900">{f.dateLong(g.date)}</span>
                <Badge tone="warning">{t("time.gapRows", { n: g.expected })}</Badge>
                <Button size="sm" variant="secondary" onClick={() => onGap(g.date)}>
                  {t("time.seeDay")}
                </Button>
                {can(user, "time.import", siteId) && (
                  <Button asChild size="sm" variant="accent">
                    <Link href={`/hr/time/import/?site=${siteId}&date=${g.date}`}>{t("time.gapAction")}</Link>
                  </Button>
                )}
              </div>
            ))}
          </div>
        </Section>
      )}

      {canApprove && pending.length > 0 && (
        <Section title={t("time.pendingTitle", { n: pending.length })} description={t("time.pendingHint")}>
          <div className="grid gap-2 lg:grid-cols-2">
            {pending.map((e) => {
              const emp = employeesById.get(e.employeeId);
              if (!emp) return null;
              return (
                <button key={e.id} type="button" onClick={() => onOpen({ employee: emp, date: e.date, entryId: e.id })} className="flex items-center justify-between gap-3 rounded-2xl bg-white p-3 text-start shadow-card ring-1 ring-amber-200 transition hover:ring-amber-400">
                  <EmployeeCell employee={emp} sub={f.date(e.date)} />
                  <Badge tone="warning" dot>
                    {t("time.pendingCount", { n: e.corrections.filter((c) => c.status === "pending").length })}
                  </Badge>
                </button>
              );
            })}
          </div>
        </Section>
      )}

      <Section title={t("time.openTitle", { n: open.length })} description={t("time.openHint")}>
        {groups.length === 0 ? (
          <EmptyState icon={<AlertTriangle />} title={t("time.noAnomalies")} body={t("time.noAnomaliesBody")} />
        ) : (
          <div className="grid gap-3 lg:grid-cols-2">
            {groups.map(([empId, list]) => {
              const emp = employeesById.get(empId);
              if (!emp) return null;
              return <AnomalyGroup key={empId} employee={emp} entries={list} onOpen={onOpen} />;
            })}
          </div>
        )}
      </Section>
    </div>
  );
}

function AnomalyGroup({ employee, entries, onOpen }: { employee: Employee; entries: TimeEntry[]; onOpen: (t: EntryTarget, mode?: "detail" | "correct" | "absence" | "justify") => void }) {
  const t = useTranslations("hr");
  const f = useFmt();
  const first = entries[0];
  const perms = useEntryPermissions(employee, first?.date ?? today());
  return (
    <Card className="animate-fade-in">
      <div className="flex items-center justify-between gap-2 border-b border-ink-100 px-4 py-3">
        <EmployeeCell employee={employee} />
        <Badge tone="danger">{entries.length}</Badge>
      </div>
      <ul className="divide-y divide-ink-100">
        {entries.map((e) => {
          const target = { employee, date: e.date, entryId: e.id };
          const pending = e.corrections.some((c) => c.status === "pending");
          return (
            <li key={e.id} className="flex flex-col gap-2 px-4 py-3">
              <button type="button" onClick={() => onOpen(target)} className="flex flex-wrap items-center gap-1.5 text-start">
                <span className="me-1 text-sm font-medium capitalize text-ink-900">{f.dateLong(e.date)}</span>
                {e.anomalies.map((a) => (
                  <StatusBadge key={a} group="anomaly" value={a} />
                ))}
                {pending && <Badge tone="warning">{t("time.pendingCorrection")}</Badge>}
                <bdi dir="ltr" className="ms-auto text-xs tabular text-ink-500">{`${e.clockIn ?? "--:--"}–${e.clockOut ?? "--:--"}`}</bdi>
              </button>
              {perms.canCorrect && !perms.locked && !pending && (
                <div className="flex flex-wrap gap-1.5">
                  <Button size="sm" variant="secondary" onClick={() => onOpen(target, "correct")}>
                    <PencilLine />
                    {t("time.correct")}
                  </Button>
                  {perms.canJustify && (
                    <Button size="sm" variant="soft" onClick={() => onOpen(target, "justify")}>
                      <Palmtree />
                      {t("time.justifyLeave")}
                    </Button>
                  )}
                  {e.anomalies.includes("absent_unjustified") && (
                    <Button size="sm" variant="danger-soft" onClick={() => onOpen(target, "absence")}>
                      <UserX />
                      {t("time.markAbsent")}
                    </Button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
