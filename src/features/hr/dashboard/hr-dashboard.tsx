"use client";

import { AlarmClock, AlertTriangle, CalendarClock, Clock, Coins, Database, Palmtree, UserCheck, UserMinus, Users } from "lucide-react";
import Link from "next/link";
import { useMemo, type ReactNode } from "react";
import { useTranslations } from "use-intl";
import { BarsChart, CHART_COLORS, TrendChart, type Series } from "@/components/common/charts";
import { KpiCard } from "@/components/common/kpi";
import { EmptyState, PageHeader, Section } from "@/components/common/page";
import { SiteChip, StatusBadge } from "@/components/common/status";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useScope, useUser } from "@/data/auth";
import { isVisible } from "@/data/scoped";
import { useDB } from "@/data/store";
import { can, type Permission, type SiteScope } from "@/domain/permissions";
import {
  BLOCKING_ANOMALIES, balanceView, contractAlerts, HR_RULES, isPayrollLocked, leaveDates, monthsBetween, PENDING_LEAVE, presenceOf, scheduleDay, type ContractAlert,
} from "@/domain/rules/hr";
import type { AnomalyType, DB, Employee, Id, User } from "@/domain/types";
import { addDays, addMonths, eachDay, monthEnd, monthStart } from "@/lib/dates";
import { nowISO, today } from "@/lib/clock";
import { useEnum, useFmt, useL } from "@/lib/i18n";
import { ratio } from "@/lib/utils";
import { holidaysFor, useDepartmentLabel } from "../data";
import { EmployeeCell, GuardrailBanner } from "../ui";

interface MonthStat {
  expected: number;
  worked: number;
  absent: number;
  overtime: number;
}

const emptyStat = (): MonthStat => ({ expected: 0, worked: 0, absent: 0, overtime: 0 });

function compute(db: DB, scope: SiteScope, user: User) {
  const now = today();
  const month = now.slice(0, 7);
  const months = monthsBetween(addMonths(month, -3), month);
  const siteIds = Object.values(db.sites).filter((s) => isVisible(scope, s.id) && s.status === "active").map((s) => s.id);
  const employees = Object.values(db.employees).filter((e) => isVisible(scope, e.siteId));
  const active = employees.filter((e) => e.status !== "left");
  const entries = Object.values(db.timeEntries).filter((e) => isVisible(scope, e.siteId) && e.date < now);

  const bySiteMonth = new Map<string, MonthStat>();
  const byMonth = new Map<string, MonthStat>();
  for (const e of entries) {
    const m = e.date.slice(0, 7);
    if (!months.includes(m)) continue;
    const p = presenceOf(e, db.workSchedules[db.employees[e.employeeId]?.workScheduleId ?? ""]);
    const ot = Math.max(0, p.worked - p.expected);
    const otMin = ot > HR_RULES.overtimeThresholdMinutes ? ot : 0;
    for (const [map, key] of [[bySiteMonth, `${e.siteId}|${m}`], [byMonth, m]] as const) {
      const s = map.get(key) ?? emptyStat();
      s.expected += p.expected;
      s.worked += p.worked;
      s.absent += p.absent;
      s.overtime += otMin;
      map.set(key, s);
    }
  }

  // Completeness: scheduled employee-days of the month (up to yesterday) that have an entry.
  const entryKeys = new Set(entries.map((e) => `${e.employeeId}|${e.date}`));
  let scheduled = 0;
  let covered = 0;
  const gapDays = new Set<string>();
  for (const siteId of siteIds) {
    const holidays = holidaysFor(db, siteId);
    for (const d of eachDay(monthStart(month), addDays(now, -1))) {
      if (holidays.has(d)) continue;
      let siteExpected = 0;
      let siteCovered = 0;
      for (const e of active) {
        if (e.siteId !== siteId || e.hireDate > d) continue;
        if (!scheduleDay(db.workSchedules[e.workScheduleId], d)) continue;
        siteExpected++;
        if (entryKeys.has(`${e.id}|${d}`)) siteCovered++;
      }
      scheduled += siteExpected;
      covered += siteCovered;
      if (siteExpected > 0 && siteCovered === 0) gapDays.add(`${siteId}|${d}`);
    }
  }

  const openAnomalies = Object.values(db.timeEntries).filter((e) => isVisible(scope, e.siteId) && e.status === "anomaly" && e.date <= now);
  const anomalyByType = new Map<AnomalyType, number>();
  for (const e of openAnomalies) for (const a of e.anomalies) if (BLOCKING_ANOMALIES.includes(a)) anomalyByType.set(a, (anomalyByType.get(a) ?? 0) + 1);
  const bySource = new Map<string, number>();
  for (const e of openAnomalies) bySource.set(e.source, (bySource.get(e.source) ?? 0) + 1);

  const requests = Object.values(db.leaveRequests).filter((r) => isVisible(scope, r.siteId));
  const pendingLeave = requests.filter((r) => PENDING_LEAVE.includes(r.status));

  // Absences by type (approved leave days per month).
  const absenceByType = months.map((m) => {
    const row: Record<string, string | number> = { m };
    for (const r of requests) {
      if (r.status !== "approved" || r.endDate < monthStart(m) || r.startDate > monthEnd(m)) continue;
      const n = leaveDates(r, holidaysFor(db, r.siteId)).filter((d) => d.startsWith(m)).length;
      if (n) row[r.typeId] = (Number(row[r.typeId]) || 0) + n;
    }
    return row;
  });

  const alerts: { e: Employee; a: ContractAlert }[] = [];
  for (const e of active) {
    const c = db.contracts[e.currentContractId];
    if (c) for (const a of contractAlerts(c, now)) alerts.push({ e, a });
  }
  alerts.sort((x, y) => x.a.daysLeft - y.a.daysLeft);

  const year = +now.slice(0, 4);
  const lowBalance = Object.values(db.leaveBalances)
    .filter((b) => b.year === year && db.leaveTypes[b.typeId]?.countsAgainstBalance)
    .flatMap((b) => {
      const e = db.employees[b.employeeId];
      if (!e || e.status === "left" || !isVisible(scope, e.siteId)) return [];
      const v = balanceView(b);
      return v.projected < 1 ? [{ e, v }] : [];
    })
    .sort((a, b) => a.v.projected - b.v.projected);

  // Indicative payroll cost: validated periods only (latest validated month).
  const validated = Object.values(db.payrollPeriods).filter((p) => isVisible(scope, p.siteId) && isPayrollLocked(p.status));
  const costMonths = [...new Set(validated.map((p) => p.month))].sort();
  const costByMonth = costMonths.map((m) => {
    const ids = new Set(validated.filter((p) => p.month === m).map((p) => p.id));
    return Object.values(db.payrollLines).filter((l) => ids.has(l.periodId)).reduce((s, l) => s + l.indicativeCostMillimes, 0);
  });
  const costVisible = siteIds.length > 0 && siteIds.every((s) => can(user, "employee.read_sensitive", s) || can(user, "finance.read", s));

  const headcountAt = (m: string) => employees.filter((e) => e.hireDate <= monthEnd(m) && (!e.endDate || e.endDate >= monthEnd(m))).length;

  return {
    month, months, siteIds, active, bySiteMonth, byMonth, completeness: ratio(covered, scheduled) ?? 1, gapDays: gapDays.size,
    openAnomalies, anomalyByType, bySource, pendingLeave, absenceByType, alerts, lowBalance, costMonths, costByMonth, costVisible,
    headcountSpark: months.map(headcountAt),
  };
}

export function HrDashboard() {
  const t = useTranslations("hr");
  const tc = useTranslations("common");
  const te = useEnum();
  const f = useFmt();
  const l = useL();
  const db = useDB();
  const user = useUser();
  const scope = useScope("dashboard.hr");
  const depLabel = useDepartmentLabel();
  const d = useMemo(() => compute(db, scope, user), [db, scope, user]);
  const updatedAt = nowISO();

  const cur = d.byMonth.get(d.month) ?? emptyStat();
  const prevMonth = addMonths(d.month, -1);
  const prev = d.byMonth.get(prevMonth) ?? emptyStat();
  const absRate = ratio(cur.absent, cur.expected);
  const absPrev = ratio(prev.absent, prev.expected);
  const presRate = ratio(cur.worked, cur.expected);
  const presPrev = ratio(prev.worked, prev.expected);
  const delta = (a: number | null, b: number | null) => (a != null && b != null && b > 0 ? (a - b) / b : null);
  const monthsWithData = d.months.filter((m) => (d.byMonth.get(m)?.expected ?? 0) > 0);

  const info = (formula: string, source: string, period: string, completeness?: number): ReactNode => (
    <dl className="flex flex-col gap-1.5 text-xs">
      <dt className="font-semibold text-ink-900">{t("dashboard.formula")}</dt>
      <dd>{formula}</dd>
      <dt className="font-semibold text-ink-900">{tc("labels.source")}</dt>
      <dd>{source}</dd>
      <dt className="font-semibold text-ink-900">{tc("labels.period")}</dt>
      <dd className="capitalize">{period}</dd>
      <dt className="font-semibold text-ink-900">{tc("labels.lastUpdate")}</dt>
      <dd>{f.dateTime(updatedAt)}</dd>
      {completeness != null && (
        <>
          <dt className="font-semibold text-ink-900">{tc("labels.completeness")}</dt>
          <dd>{f.pct(completeness)}</dd>
        </>
      )}
    </dl>
  );
  const monthLabel = f.monthYear(d.month);
  const incompleteNote = d.gapDays > 0 ? t("dashboard.incomplete", { n: d.gapDays }) : undefined;

  const siteSeries: Series[] = d.siteIds.map((s, i) => ({ key: s, label: l(db.sites[s]?.name), color: db.sites[s]?.color ?? CHART_COLORS[i] }));
  const absenceTrend = monthsWithData.map((m) => {
    const row: Record<string, string | number | null> = { m: f.monthShort(m) };
    for (const s of d.siteIds) {
      const st = d.bySiteMonth.get(`${s}|${m}`);
      row[s] = st && st.expected > 0 ? Math.round((st.absent / st.expected) * 1000) / 10 : null;
    }
    return row;
  });
  const overtimeTrend = monthsWithData.map((m) => ({ m: f.monthShort(m), h: Math.round(((d.byMonth.get(m)?.overtime ?? 0) / 60) * 10) / 10 }));
  const typeIds = [...new Set(d.absenceByType.flatMap((r) => Object.keys(r).filter((k) => k !== "m")))];
  const typeSeries: Series[] = typeIds.map((id) => ({ key: id, label: l(db.leaveTypes[id]?.label), color: db.leaveTypes[id]?.color }));
  const absenceRows = d.absenceByType.map((r) => ({ ...r, m: f.monthShort(String(r.m)) }));
  const depCounts = new Map<Id, number>();
  for (const e of d.active) depCounts.set(e.departmentId, (depCounts.get(e.departmentId) ?? 0) + 1);
  const depRows = [...depCounts.entries()]
    .map(([id, n]) => ({ dep: `${depLabel(db.departments[id])}${d.siteIds.length > 1 ? ` · ${db.sites[db.departments[id]?.siteId ?? ""]?.code ?? ""}` : ""}`, n }))
    .sort((a, b) => b.n - a.n);
  const lastCost = d.costByMonth[d.costByMonth.length - 1];
  const prevCost = d.costByMonth[d.costByMonth.length - 2];
  const lastCostMonth = d.costMonths[d.costMonths.length - 1];
  const href = (perm: Permission, path: string) => (d.siteIds.some((s) => can(user, perm, s)) ? path : undefined);

  if (d.siteIds.length === 0) {
    return (
      <div className="animate-fade-in">
        <PageHeader title={t("dashboard.title")} />
        <EmptyState title={t("dashboard.noScope")} />
      </div>
    );
  }

  return (
    <div className="animate-fade-in">
      <PageHeader
        eyebrow={t("module")}
        title={t("dashboard.title")}
        subtitle={<span className="capitalize">{t("dashboard.subtitle", { month: monthLabel })}</span>}
        actions={
          <div className="flex flex-wrap gap-1.5">
            {d.siteIds.map((s) => (
              <SiteChip key={s} siteId={s} />
            ))}
          </div>
        }
      />
      <GuardrailBanner className="mb-5">{t("dashboard.guardrail")}</GuardrailBanner>

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard
          label={t("dashboard.kpiHeadcount")}
          value={f.number(d.active.length)}
          icon={<Users />}
          spark={d.headcountSpark}
          href={href("employee.read", "/hr/employees/")}
          info={info(t("dashboard.fHeadcount"), t("dashboard.sEmployees"), monthLabel)}
        />
        <KpiCard
          label={t("dashboard.kpiAbsence")}
          value={f.pct(absRate, 1)}
          delta={delta(absRate, absPrev)}
          higherIsBetter={false}
          deltaLabel={t("dashboard.vsPrev")}
          icon={<UserMinus />}
          tone="accent"
          spark={monthsWithData.map((m) => {
            const s = d.byMonth.get(m);
            return s && s.expected ? (s.absent / s.expected) * 100 : 0;
          })}
          completeness={d.completeness}
          incompleteNote={incompleteNote}
          href={href("time.read", "/hr/time/")}
          info={info(t("dashboard.fAbsence"), t("dashboard.sTime"), monthLabel, d.completeness)}
        />
        <KpiCard
          label={t("dashboard.kpiPresence")}
          value={f.pct(presRate, 1)}
          delta={delta(presRate, presPrev)}
          deltaLabel={t("dashboard.vsPrev")}
          icon={<UserCheck />}
          tone="emerald"
          completeness={d.completeness}
          incompleteNote={incompleteNote}
          href={href("time.read", "/hr/time/")}
          info={info(t("dashboard.fPresence"), t("dashboard.sTime"), monthLabel, d.completeness)}
        />
        <KpiCard
          label={t("dashboard.kpiAnomalies")}
          value={f.number(d.openAnomalies.length)}
          icon={<AlertTriangle />}
          tone="amber"
          href={href("time.read", "/hr/time/?tab=anomalies")}
          info={info(t("dashboard.fAnomalies"), t("dashboard.sTime"), t("dashboard.toDate"))}
        />
        <KpiCard
          label={t("dashboard.kpiPendingLeave")}
          value={f.number(d.pendingLeave.length)}
          icon={<Palmtree />}
          tone="violet"
          href={href("leave.read", "/hr/leave/")}
          info={info(t("dashboard.fPendingLeave"), t("dashboard.sLeave"), t("dashboard.toDate"))}
        />
        <KpiCard
          label={t("dashboard.kpiOvertime")}
          value={f.hours(Math.round((cur.overtime / 60) * 10) / 10)}
          delta={delta(cur.overtime, prev.overtime)}
          higherIsBetter={false}
          deltaLabel={t("dashboard.vsPrev")}
          icon={<Clock />}
          tone="sky"
          spark={overtimeTrend.map((x) => x.h)}
          completeness={d.completeness}
          href={href("time.read", "/hr/time/?tab=week")}
          info={info(t("dashboard.fOvertime", { n: HR_RULES.overtimeThresholdMinutes }), t("dashboard.sTime"), monthLabel, d.completeness)}
        />
        <KpiCard
          label={t("dashboard.kpiCost")}
          value={d.costVisible ? (lastCost != null ? f.tnd(lastCost) : "—") : t("dashboard.restricted")}
          delta={d.costVisible && lastCost != null && prevCost ? (lastCost - prevCost) / prevCost : null}
          higherIsBetter={false}
          deltaLabel={lastCostMonth ? <span className="capitalize">{f.monthYear(lastCostMonth)}</span> : undefined}
          icon={<Coins />}
          tone="brand"
          spark={d.costVisible ? d.costByMonth.map((x) => x / 1000) : undefined}
          href={href("payroll.read", "/hr/payroll/")}
          info={info(t("dashboard.fCost"), t("dashboard.sPayroll"), lastCostMonth ? f.monthYear(lastCostMonth) : "—")}
        />
        <KpiCard
          label={t("dashboard.kpiContracts")}
          value={f.number(d.alerts.length)}
          icon={<AlarmClock />}
          tone="amber"
          href={href("employee.read", "/hr/employees/")}
          info={info(t("dashboard.fContracts", { n: HR_RULES.contractEndingDays }), t("dashboard.sEmployees"), t("dashboard.toDate"))}
        />
      </div>

      <div className="mb-6 grid gap-4 lg:grid-cols-2">
        <ChartCard title={t("dashboard.chartAbsence")} description={t("dashboard.chartAbsenceHint")}>
          {absenceTrend.length > 0 ? <TrendChart data={absenceTrend} xKey="m" series={siteSeries} area={false} valueFormatter={(v) => `${v}%`} /> : <EmptyState title={tc("states.empty")} />}
        </ChartCard>
        <ChartCard title={t("dashboard.chartTypes")} description={t("dashboard.chartTypesHint")}>
          <BarsChart data={absenceRows} xKey="m" series={typeSeries} stacked valueFormatter={(v) => f.number(v)} />
        </ChartCard>
        <ChartCard title={t("dashboard.chartHeadcount")}>
          <BarsChart data={depRows} xKey="dep" series={[{ key: "n", label: t("dashboard.kpiHeadcount") }]} horizontal height={Math.max(200, depRows.length * 34)} />
        </ChartCard>
        <ChartCard title={t("dashboard.chartOvertime")}>
          <TrendChart data={overtimeTrend} xKey="m" series={[{ key: "h", label: t("dashboard.kpiOvertime"), color: "#0284c7" }]} valueFormatter={(v) => f.hours(v)} />
        </ChartCard>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Section title={t("dashboard.listContracts")}>
          <Card>
            {d.alerts.length === 0 ? (
              <CardContent className="text-sm text-ink-500">{t("dashboard.none")}</CardContent>
            ) : (
              <ul className="divide-y divide-ink-100">
                {d.alerts.slice(0, 8).map(({ e, a }) => (
                  <li key={`${e.id}${a.kind}`}>
                    <ListLink href={href("employee.read", `/hr/employees/view/?id=${e.id}`)}>
                      <EmployeeCell employee={e} sub={t(a.kind === "contract_ending" ? "dashboard.contractEnd" : "dashboard.trialEnd", { date: f.date(a.date) })} />
                      <Badge tone={a.daysLeft <= 7 ? "danger" : "warning"}>{t("dashboard.inDays", { n: a.daysLeft })}</Badge>
                    </ListLink>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </Section>
        <Section title={t("dashboard.listBalance")} description={t("dashboard.listBalanceHint")}>
          <Card>
            {d.lowBalance.length === 0 ? (
              <CardContent className="text-sm text-ink-500">{t("dashboard.none")}</CardContent>
            ) : (
              <ul className="divide-y divide-ink-100">
                {d.lowBalance.slice(0, 8).map(({ e, v }) => (
                  <li key={e.id}>
                    <ListLink href={href("employee.read", `/hr/employees/view/?id=${e.id}`)}>
                      <EmployeeCell employee={e} />
                      <span className={v.projected < 0 ? "font-semibold text-rose-700 tabular" : "font-semibold text-amber-700 tabular"}>{f.number(v.projected, 1)}</span>
                    </ListLink>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </Section>
        <Section title={t("dashboard.listQuality")} description={t("dashboard.listQualityHint")}>
          <Card>
            <CardContent className="flex flex-col gap-3">
              {d.gapDays > 0 && (
                <div className="flex items-center gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">
                  <Database className="size-4" />
                  <span className="flex-1">{t("dashboard.gapDays", { n: d.gapDays })}</span>
                </div>
              )}
              <ul className="flex flex-col gap-1.5">
                {[...d.anomalyByType.entries()]
                  .sort((a, b) => b[1] - a[1])
                  .map(([a, n]) => (
                    <li key={a} className="flex items-center justify-between gap-2 text-sm">
                      <StatusBadge group="anomaly" value={a} />
                      <span className="font-semibold tabular">{n}</span>
                    </li>
                  ))}
              </ul>
              {d.bySource.size > 0 && (
                <div className="border-t border-ink-100 pt-3">
                  <div className="mb-1.5 text-xs font-medium text-ink-500">{t("dashboard.bySource")}</div>
                  <div className="flex flex-wrap gap-1.5">
                    {[...d.bySource.entries()].map(([s, n]) => (
                      <Badge key={s} tone="neutral">
                        {te("timeSource", s)} · {n}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}
              {d.anomalyByType.size === 0 && d.gapDays === 0 && <p className="text-sm text-ink-500">{t("dashboard.none")}</p>}
            </CardContent>
          </Card>
        </Section>
      </div>
      <p className="mt-2 flex items-center gap-1.5 text-xs text-ink-400">
        <CalendarClock className="size-3.5" />
        {t("dashboard.footer", { at: f.dateTime(updatedAt), n: d.active.length })}
      </p>
    </div>
  );
}

function ChartCard({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>{title}</CardTitle>
          {description && <CardDescription>{description}</CardDescription>}
        </div>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

function ListLink({ href, children }: { href: string | undefined; children: ReactNode }) {
  const cls = "flex items-center justify-between gap-3 px-4 py-3";
  return href ? (
    <Link href={href} className={`${cls} transition hover:bg-ink-50`}>
      {children}
    </Link>
  ) : (
    <div className={cls}>{children}</div>
  );
}
