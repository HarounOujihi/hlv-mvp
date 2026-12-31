"use client";

import { AlertTriangle, ArrowUpRight, Briefcase, ChevronRight, Database, LayoutDashboard } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { BarsChart, TrendChart } from "@/components/common/charts";
import { EmptyState, Section } from "@/components/common/page";
import { SiteChip } from "@/components/common/status";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select } from "@/components/ui/input";
import { useIsDesktop } from "@/components/ui/sheet";
import { useScope, useUser } from "@/data/auth";
import { useCollection, useDB, useFlags } from "@/data/store";
import { inScope, sitesFor } from "@/domain/permissions";
import {
  B2B_OPEN, KPI_KEYS, KPI_META, b2bFunnel, computeKpi, computeKpiBySite, kpiSeries, kpiTarget, lastMonths, monthPeriod, targetStatus, thresholdStatus,
  type B2BFunnelStep, type KpiKey, type KpiResult, type TargetStatus,
} from "@/domain/rules/kpi";
import { insightProvider } from "@/domain/rules/insights";
import type { DB, Id, ISODate } from "@/domain/types";
import { canAccess } from "@/features/nav/routes";
import { atLocal, monthOf } from "@/lib/dates";
import { useEnum, useFmt, useL, useTranslations } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { InsightCard, SynthesisCard, useInsightContext } from "./insight-ui";
import { KpiTile, useKpiFormat, useKpiLabel, useMissingText } from "./kpi-ui";
import { ActivityFilter, PeriodPicker, SiteFilter, activitiesOf, useDemoToday, usePeriodLabel, usePeriodState, type ActivityFilterValue } from "./period";

const CARD_KPIS: KpiKey[] = [
  "hr.headcount", "hr.absence_rate", "trn.sessions_delivered", "trn.fill_rate", "trn.attendance_rate", "trn.learners_trained", "trn.satisfaction", "trn.trainer_cost",
];
const TREND_KPIS: KpiKey[] = ["trn.fill_rate", "trn.attendance_rate", "hr.absence_rate"];

/** Sites of a scope (inactive ones included: their history stays consolidated), ordered by code. */
export function sitesInScope(sites: DB["sites"], scope: "all" | Set<Id>): Id[] {
  return Object.values(sites)
    .filter((s) => inScope(scope, s.id))
    .sort((a, b) => (a.status === b.status ? a.code.localeCompare(b.code) : a.status === "active" ? -1 : 1))
    .map((s) => s.id);
}

/** Latest data timestamp per domain (shown as "last update" in KPI definitions). */
export function lastUpdates(db: DB, sites: ReadonlySet<Id>): { hr?: string; training?: string } {
  let hr: string | undefined;
  for (const b of Object.values(db.timeImports)) if (sites.has(b.siteId) && (!hr || b.importedAt > hr)) hr = b.importedAt;
  let lastDay: ISODate | undefined;
  for (const e of Object.values(db.timeEntries)) if (sites.has(e.siteId) && (!lastDay || e.date > lastDay)) lastDay = e.date;
  if (lastDay && (!hr || hr.slice(0, 10) < lastDay)) hr = atLocal(lastDay, "18:00");
  let training: string | undefined;
  for (const a of Object.values(db.attendance)) if ((!training || a.markedAt > training) && sites.has(db.sessions[a.sessionId]?.siteId ?? "")) training = a.markedAt;
  return { hr, training };
}

interface Row {
  key: KpiKey;
  bySite: Map<Id, KpiResult>;
  total: KpiResult;
}

export function ExecutiveDashboard() {
  const t = useTranslations("dashboard");
  const tc = useTranslations("common");
  const db = useDB();
  const sites = useCollection("sites");
  const user = useUser();
  const flags = useFlags();
  const l = useL();
  const f = useFmt();
  const te = useEnum();
  const fmt = useKpiFormat();
  const label = useKpiLabel();
  const missingText = useMissingText();
  const periodLabel = usePeriodLabel();
  const desktop = useIsDesktop();
  const scope = useScope("dashboard.executive");
  const { now, asOf } = useDemoToday();
  const { kind, setKind, custom, setCustom, period, previous } = usePeriodState(asOf);
  const [siteFilter, setSiteFilter] = useState<Id | "all">("all");
  const [activity, setActivity] = useState<ActivityFilterValue>("all");
  const [compareKey, setCompareKey] = useState<KpiKey>("trn.fill_rate");

  const allSites = useMemo(() => sitesInScope(sites, scope), [sites, scope]);
  const activeSites = useMemo(() => allSites.filter((id) => sites[id]?.status === "active"), [allSites, sites]);
  const selected = useMemo(() => (siteFilter !== "all" && allSites.includes(siteFilter) ? [siteFilter] : allSites), [siteFilter, allSites]);

  const data = useMemo(() => {
    const set = new Set(selected);
    const activities = activitiesOf(activity);
    const q = { ...period, asOf, activities };
    // Site targets are set for all activities together: not comparable once training KPIs are filtered.
    const targetOf = (key: KpiKey, sitesSet: Set<Id>) => (activities && KPI_META[key].domain === "training" ? null : kpiTarget(db, key, sitesSet, period));
    const months = lastMonths(monthOf(period.to > asOf ? asOf : period.to), 6);
    const rows = new Map<KpiKey, Row>(KPI_KEYS.map((key) => [key, { key, ...computeKpiBySite(db, key, selected, q) }]));
    const cards = CARD_KPIS.map((key) => ({
      key,
      current: rows.get(key)?.total ?? computeKpi(db, key, { ...q, sites: set }),
      previous: computeKpi(db, key, { ...previous, asOf, activities, sites: set }),
      target: targetOf(key, set),
      spark: kpiSeries(db, key, { asOf, activities, sites: set }, months).map((r) => r.value),
    }));
    const trends = TREND_KPIS.map((key) => ({
      key,
      data: months.map((m) => {
        const point: Record<string, string | number | null> = { month: m };
        for (const s of selected) if (sites[s]?.status === "active") point[s] = computeKpi(db, key, { ...monthPeriod(m), asOf, activities, sites: new Set([s]) }).value;
        return point;
      }),
    }));
    return { rows, cards, trends, set, targetOf, filtered: !!activities, updates: lastUpdates(db, set) };
  }, [db, sites, selected, period, previous, asOf, activity]);

  // Inactive sites only appear when they still carry data for the period.
  const shownSites = useMemo(
    () => selected.filter((id) => sites[id]?.status === "active" || [...data.rows.values()].some((r) => (r.bySite.get(id)?.value ?? 0) !== 0)),
    [selected, sites, data.rows],
  );

  const insightCtx = useInsightContext(period, asOf);
  const insights = useMemo(
    () => (insightCtx ? insightProvider.generate(insightCtx).filter((i) => !i.siteId || data.set.has(i.siteId)).slice(0, 5) : []),
    [insightCtx, data.set],
  );

  const defs = useCollection("kpiDefinitions");
  const breaches = useMemo(() => {
    const out: { key: KpiKey; siteId: Id; status: TargetStatus; value: number | null; target: number | null }[] = [];
    for (const row of data.rows.values())
      for (const [siteId, r] of row.bySite) {
        if (sites[siteId]?.status !== "active") continue;
        const target = data.targetOf(row.key, new Set([siteId]));
        const st = thresholdStatus(defs[row.key], r.value) ?? (targetStatus(row.key, r.value, target) === "crit" ? "crit" : null);
        if (st === "warn" || st === "crit") out.push({ key: row.key, siteId, status: st, value: r.value, target });
      }
    return out.sort((a, b) => (a.status === b.status ? 0 : a.status === "crit" ? -1 : 1));
  }, [data, defs, sites]);

  const b2bSites = useMemo(() => {
    const s = sitesFor(user, "b2b.read");
    return new Set(selected.filter((id) => inScope(s, id)));
  }, [user, selected]);
  const funnel = useMemo(
    () => (b2bSites.size && (activity === "all" || activity === "b2b") ? b2bFunnel(db, b2bSites, period.to > asOf ? asOf : period.to) : []),
    [db, b2bSites, period.to, asOf, activity],
  );

  if (!allSites.length) return <EmptyState icon={<LayoutDashboard />} title={t("noScope")} />;

  const absence = data.rows.get("hr.absence_rate")?.total;
  const missingNotes = (absence?.missingReasons ?? []).filter((m) => m.code === "time_import_missing");
  const compare = data.rows.get(compareKey);
  const can = (href: string) => canAccess(user, href, flags);

  return (
    <div className="flex flex-col gap-6">
      {/* Hero */}
      <header className="bg-hero relative overflow-hidden rounded-3xl px-5 pb-5 pt-6 text-white shadow-float sm:px-7 sm:pt-7">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wider text-white/70">{t("executive.eyebrow")}</p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">{t("executive.title")}</h1>
            <p className="mt-1 text-sm text-white/80">
              {periodLabel(period)} · {t("dataAsOf", { date: f.dateTime(now) })}
            </p>
          </div>
          <PeriodPicker kind={kind} onKind={setKind} custom={custom} onCustom={setCustom} tone="dark" className="lg:max-w-md" />
        </div>
        {allSites.length > 1 && (
          <SiteFilter siteIds={activeSites} value={siteFilter} onChange={setSiteFilter} className="mt-4" />
        )}
        <div className="mt-3 flex flex-col gap-1.5">
          <span className="text-xs font-semibold uppercase tracking-wide text-white/70">{t("activity.label")}</span>
          <ActivityFilter value={activity} onChange={setActivity} />
        </div>
        {missingNotes.length > 0 && (
          <div className="mt-4 flex items-start gap-2 rounded-2xl bg-amber-400/20 px-3 py-2.5 text-sm text-amber-50 ring-1 ring-inset ring-amber-300/40">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <div>
              <p className="font-semibold">{t("completeness.title", { pct: f.pct(absence?.completeness ?? 1) })}</p>
              <p className="text-amber-50/90">{missingNotes.map(missingText).join(" · ")}</p>
            </div>
          </div>
        )}
      </header>

      {/* Synthèse */}
      <Section title={t("executive.synthesis")} description={t("executive.synthesisHint")}>
        <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-4">
          {data.cards.map((c, i) => (
            <KpiTile
              key={c.key}
              kpiKey={c.key}
              current={c.current}
              previous={c.previous}
              target={c.target}
              spark={c.spark}
              index={i}
              lastUpdate={c.key.startsWith("hr.") ? data.updates.hr : data.updates.training}
              activityUnaffected={data.filtered && KPI_META[c.key].domain === "hr"}
            />
          ))}
        </div>
      </Section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Site comparison */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <div className="min-w-0">
              <CardTitle>{t("compare.title")}</CardTitle>
              <CardDescription>{t("compare.hint")}</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <Select value={compareKey} onChange={(e) => setCompareKey(e.target.value as KpiKey)} aria-label={t("compare.kpi")} className="sm:max-w-xs">
              {KPI_KEYS.map((k) => (
                <option key={k} value={k}>
                  {label(k)}
                </option>
              ))}
            </Select>
            {compare && (
              <>
                <BarsChart
                  height={Math.max(160, shownSites.length * 56)}
                  horizontal={!desktop}
                  xKey="site"
                  data={shownSites.map((id) => ({ site: sites[id]?.code ?? id, value: compare.bySite.get(id)?.value ?? null }))}
                  series={[{ key: "value", label: label(compareKey) }]}
                  valueFormatter={(v) => fmt(compareKey, v)}
                />
                <ul className="divide-y divide-ink-100 rounded-2xl ring-1 ring-ink-100">
                  {shownSites.map((id) => {
                    const r = compare.bySite.get(id);
                    const link = `/dashboard/site/?id=${id}`;
                    const body = (
                      <div className="flex min-h-14 items-center gap-3 px-4 py-2.5">
                        <SiteChip siteId={id} />
                        {r && r.completeness < 0.999 && (
                          <span title={tc("states.incompleteData")} className="text-amber-600">
                            <AlertTriangle className="size-4" />
                          </span>
                        )}
                        <span className="ms-auto text-end">
                          <span className="block font-semibold text-ink-900 tabular">{fmt(compareKey, r?.value ?? null)}</span>
                          {r?.den != null && r.den > 0 && <span className="block text-xs text-ink-400 tabular" dir="ltr">{f.number(r.num ?? 0, 1)} / {f.number(r.den, 1)}</span>}
                        </span>
                        {can(link) && <ChevronRight className="size-4 text-ink-300 rtl:-scale-x-100" />}
                      </div>
                    );
                    return <li key={id}>{can(link) ? <Link href={link} className="block transition hover:bg-brand-50/40">{body}</Link> : body}</li>;
                  })}
                  <li className="flex min-h-14 items-center gap-3 bg-ink-50/70 px-4 py-2.5 font-semibold">
                    <span className="text-ink-900">{tc("labels.total")}</span>
                    <Badge tone="neutral">{t(`aggregation.${KPI_META[compareKey].aggregation}`)}</Badge>
                    <span className="ms-auto text-end">
                      <span className="block text-ink-900 tabular">{fmt(compareKey, compare.total.value)}</span>
                      {compare.total.den != null && compare.total.den > 0 && (
                        <span className="block text-xs font-normal text-ink-400 tabular" dir="ltr">{f.number(compare.total.num ?? 0, 1)} / {f.number(compare.total.den, 1)}</span>
                      )}
                    </span>
                  </li>
                </ul>
              </>
            )}
          </CardContent>
        </Card>

        <SynthesisCard ctx={insightCtx} />
      </div>

      {/* Full matrix: every KPI × site + Total */}
      <Section title={t("matrix.title")} description={data.filtered ? `${t("matrix.hint")} ${t("activity.matrixNote", { activity: te("courseActivity", activity) })}` : t("matrix.hint")}>
        <div className="scrollbar-thin overflow-x-auto rounded-2xl bg-white shadow-card ring-1 ring-ink-100">
          <table className="w-full min-w-[560px] text-sm">
            <thead className="bg-ink-50/70 text-xs uppercase tracking-wide text-ink-500">
              <tr>
                <th className="sticky start-0 z-10 bg-ink-50 px-4 py-3 text-start font-semibold">{t("matrix.kpi")}</th>
                {shownSites.map((id) => (
                  <th key={id} className="px-4 py-3 text-end font-semibold">
                    {can(`/dashboard/site/?id=${id}`) ? (
                      <Link href={`/dashboard/site/?id=${id}`} className="hover:text-brand-700">
                        {sites[id]?.code}
                      </Link>
                    ) : (
                      sites[id]?.code
                    )}
                  </th>
                ))}
                <th className="px-4 py-3 text-end font-semibold text-ink-800">{tc("labels.total")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-100">
              {KPI_KEYS.map((key) => {
                const row = data.rows.get(key);
                if (!row) return null;
                const cell = (r: KpiResult | undefined) => (
                  <span className="inline-flex items-center justify-end gap-1 tabular">
                    {r && r.completeness < 0.999 && <AlertTriangle className="size-3.5 text-amber-500" aria-label={tc("states.incompleteData")} />}
                    {fmt(key, r?.value ?? null)}
                  </span>
                );
                const link = KPI_META[key].sourceRoute;
                return (
                  <tr key={key} className="hover:bg-brand-50/30">
                    <th scope="row" className="sticky start-0 bg-white px-4 py-2.5 text-start font-medium text-ink-800">
                      {can(link) ? (
                        <Link href={link} className="hover:text-brand-700">
                          {label(key)}
                        </Link>
                      ) : (
                        label(key)
                      )}
                    </th>
                    {shownSites.map((id) => (
                      <td key={id} className="px-4 py-2.5 text-end text-ink-700">
                        {cell(row.bySite.get(id))}
                      </td>
                    ))}
                    <td className="bg-ink-50/50 px-4 py-2.5 text-end font-semibold text-ink-900">{cell(row.total)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Section>

      {/* Trends */}
      <Section title={t("trends.title")} description={t("trends.hint")}>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {data.trends.map((tr) => (
            <Card key={tr.key}>
              <CardHeader>
                <CardTitle className="text-sm">{label(tr.key)}</CardTitle>
              </CardHeader>
              <CardContent>
                <TrendChart
                  height={200}
                  area={false}
                  xKey="label"
                  data={tr.data.map((p) => ({ ...p, label: f.monthShort(String(p.month)) }))}
                  series={selected.filter((s) => sites[s]?.status === "active").map((s) => ({ key: s, label: l(sites[s]?.name), color: sites[s]?.color }))}
                  valueFormatter={(v) => f.pct(v)}
                />
              </CardContent>
            </Card>
          ))}
        </div>
      </Section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Alerts */}
        <Section title={t("alerts.title")} description={t("alerts.hint")} className="lg:col-span-2">
          <div className="flex flex-col gap-2.5">
            {breaches.length === 0 && insights.length === 0 && <EmptyState title={t("alerts.none")} />}
            {breaches.slice(0, 6).map((b) => (
              <div key={`${b.key}:${b.siteId}`} className={cn("flex items-center gap-3 rounded-2xl border-s-4 bg-white p-3.5 shadow-card ring-1 ring-ink-100", b.status === "crit" ? "border-s-rose-500" : "border-s-amber-500")}>
                <AlertTriangle className={cn("size-4 shrink-0", b.status === "crit" ? "text-rose-600" : "text-amber-600")} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-ink-900">
                    {label(b.key)} · {l(sites[b.siteId]?.name)}
                  </p>
                  <p className="text-xs text-ink-500">
                    {t(b.status === "crit" ? "alerts.crit" : "alerts.warn", { value: fmt(b.key, b.value) })}
                    {b.target != null && ` · ${t("card.target", { value: fmt(b.key, b.target) })}`}
                  </p>
                </div>
                {can(`/dashboard/site/?id=${b.siteId}`) && (
                  <Link href={`/dashboard/site/?id=${b.siteId}`} className="rounded-full p-2 text-ink-400 hover:bg-ink-100 hover:text-brand-700" aria-label={l(sites[b.siteId]?.name)}>
                    <ArrowUpRight className="size-4 rtl:-scale-x-100" />
                  </Link>
                )}
              </div>
            ))}
            {insights.map((i) => (
              <InsightCard key={i.id} insight={i} compact />
            ))}
          </div>
        </Section>

        {/* B2B funnel */}
        {funnel.length > 0 && <B2BFunnel funnel={funnel} />}
      </div>

      <p className="flex items-center gap-2 text-xs text-ink-400">
        <Database className="size-3.5" />
        {t("footnote")}
      </p>
    </div>
  );
}

function B2BFunnel({ funnel }: { funnel: B2BFunnelStep[] }) {
  const t = useTranslations("dashboard");
  const te = useEnum();
  const f = useFmt();
  const user = useUser();
  const flags = useFlags();
  const open = funnel.filter((s) => B2B_OPEN[s.status]);
  const won = funnel.filter((s) => s.status === "delivered" || s.status === "closed").reduce((a, s) => a + s.count, 0);
  const lost = funnel.find((s) => s.status === "lost")?.count ?? 0;
  const max = Math.max(1, ...open.map((s) => s.count));
  const amount = open.reduce((a, s) => a + s.amountMillimes, 0);
  return (
    <Card>
      <CardHeader>
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex size-9 items-center justify-center rounded-xl bg-accent-50 text-accent-600">
            <Briefcase className="size-[18px]" />
          </span>
          <div className="min-w-0">
            <CardTitle>{t("b2b.title")}</CardTitle>
            <CardDescription>{t("b2b.amount", { amount: f.tnd(amount) })}</CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <ol className="flex flex-col gap-2">
          {open.map((s, i) => (
            <li key={s.status} className="flex items-center gap-3">
              <span className="w-28 shrink-0 truncate text-xs font-medium text-ink-600">{te("b2bStatus", s.status)}</span>
              <span className="relative h-7 flex-1 overflow-hidden rounded-lg bg-ink-50">
                <span
                  className="absolute inset-y-0 start-0 rounded-lg bg-linear-to-r from-accent-400 to-accent-500 transition-all rtl:bg-linear-to-l"
                  style={{ width: `${Math.max(6, (s.count / max) * 100)}%`, opacity: 1 - i * 0.1 }}
                />
                <span className="relative flex h-full items-center px-2.5 text-xs font-semibold text-ink-900 tabular">{s.count}</span>
              </span>
            </li>
          ))}
        </ol>
        <div className="mt-4 flex flex-wrap gap-2">
          <Badge tone="success">{t("b2b.won", { n: won })}</Badge>
          <Badge tone="danger">{t("b2b.lost", { n: lost })}</Badge>
        </div>
        {canAccess(user, "/training/b2b/", flags) && (
          <Link href="/training/b2b/" className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-brand-700 hover:underline">
            {t("b2b.open")}
            <ArrowUpRight className="size-4 rtl:-scale-x-100" />
          </Link>
        )}
      </CardContent>
    </Card>
  );
}
