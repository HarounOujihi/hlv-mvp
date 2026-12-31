"use client";

import {
  BadgeCheck, Banknote, CalendarCheck, Clock, GraduationCap, HeartHandshake, Percent, Presentation, Smile, TrendingDown, UserCheck, Users,
} from "lucide-react";
import { useCallback, type ReactNode } from "react";
import { KpiCard } from "@/components/common/kpi";
import { useUser } from "@/data/auth";
import { useCollection, useFlags } from "@/data/store";
import { KPI_META, delta, targetStatus, type KpiKey, type KpiResult, type MissingReason } from "@/domain/rules/kpi";
import { canAccess } from "@/features/nav/routes";
import { useEnum, useFmt, useL, useTranslations } from "@/lib/i18n";

/** Value formatter by KPI unit. */
export function useKpiFormat(): (key: KpiKey, value: number | null | undefined) => string {
  const f = useFmt();
  return useCallback(
    (key, value) => {
      if (value == null) return "—";
      switch (KPI_META[key].unit) {
        case "pct":
          return f.pct(value, 1);
        case "hours":
          return f.hours(value);
        case "tnd":
          return f.tnd(value);
        case "days":
          return f.number(value, 1);
        case "score":
          return `${f.number(value, 1)}/5`;
        case "count":
          return f.number(value);
      }
    },
    [f],
  );
}

/** KPI label: the seeded definition (LocalizedText) first, the namespace fallback otherwise. */
export function useKpiLabel(): (key: KpiKey) => string {
  const defs = useCollection("kpiDefinitions");
  const l = useL();
  const t = useTranslations("dashboard");
  return useCallback((key) => (defs[key] ? l(defs[key].label) : t(`kpi.${key}`)), [defs, l, t]);
}

/** Human text for each missing-data reason. */
export function useMissingText(): (m: MissingReason) => string {
  const t = useTranslations("dashboard.missing");
  const sites = useCollection("sites");
  const l = useL();
  const f = useFmt();
  return useCallback(
    (m) => {
      const site = "siteId" in m ? l(sites[m.siteId]?.name) || m.siteId : "";
      switch (m.code) {
        case "time_import_missing":
          return t("timeImport", { site, n: m.dates.length, dates: m.dates.slice(0, 4).map((d) => f.dateShort(d)).join(", ") });
        case "attendance_not_taken":
          return t("attendance", { site, n: m.count });
        case "payroll_not_validated":
          return t("payroll", { site, months: m.months.map((x) => f.monthYear(x)).join(", ") });
        case "no_data":
          return t("noData");
      }
    },
    [t, sites, l, f],
  );
}

export const KPI_ICONS: Record<KpiKey, ReactNode> = {
  "hr.headcount": <Users />,
  "hr.absence_rate": <TrendingDown />,
  "hr.presence_rate": <UserCheck />,
  "hr.leave_days": <CalendarCheck />,
  "hr.overtime_hours": <Clock />,
  "hr.open_anomalies": <Clock />,
  "hr.payroll_cost_validated": <Banknote />,
  "trn.sessions_planned": <Presentation />,
  "trn.sessions_delivered": <BadgeCheck />,
  "trn.fill_rate": <Percent />,
  "trn.attendance_rate": <UserCheck />,
  "trn.completion_rate": <BadgeCheck />,
  "trn.learners_trained": <GraduationCap />,
  "trn.training_hours": <Clock />,
  "trn.cancellations": <Presentation />,
  "trn.b2b_sessions": <HeartHandshake />,
  "trn.b2b_pipeline": <HeartHandshake />,
  "trn.satisfaction": <Smile />,
  "trn.lms_progress": <GraduationCap />,
  "trn.trainer_cost": <Banknote />,
};

const TONES = ["brand", "accent", "violet", "sky", "emerald", "amber"] as const;

/** Definition popover body: formula, source, frequency, last update. */
export function KpiInfo({ kpiKey, lastUpdate, completeness }: { kpiKey: KpiKey; lastUpdate?: string; completeness: number }) {
  const t = useTranslations("dashboard");
  const tc = useTranslations("common.labels");
  const te = useEnum();
  const l = useL();
  const f = useFmt();
  const label = useKpiLabel();
  const def = useCollection("kpiDefinitions")[kpiKey];
  return (
    <div className="flex max-w-72 flex-col gap-2 text-sm">
      <p className="font-semibold text-ink-900">{label(kpiKey)}</p>
      <p className="text-ink-600">{def ? l(def.formula) : t(`formula.${kpiKey}`)}</p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
        <dt className="text-ink-500">{tc("source")}</dt>
        <dd className="text-ink-800" dir="ltr">{def?.source ?? KPI_META[kpiKey].sources.join(", ")}</dd>
        {def && (
          <>
            <dt className="text-ink-500">{t("info.frequency")}</dt>
            <dd className="text-ink-800">{te("frequency", def.frequency)}</dd>
            <dt className="text-ink-500">{t("info.owner")}</dt>
            <dd className="text-ink-800">{te("role", def.ownerRole)}</dd>
          </>
        )}
        <dt className="text-ink-500">{t("info.aggregation")}</dt>
        <dd className="text-ink-800">{t(`aggregation.${KPI_META[kpiKey].aggregation}`)}</dd>
        <dt className="text-ink-500">{tc("completeness")}</dt>
        <dd className="text-ink-800">{f.pct(completeness)}</dd>
        {lastUpdate && (
          <>
            <dt className="text-ink-500">{tc("lastUpdate")}</dt>
            <dd className="text-ink-800">{f.dateTime(lastUpdate)}</dd>
          </>
        )}
      </dl>
    </div>
  );
}

export interface KpiTileProps {
  kpiKey: KpiKey;
  current: KpiResult;
  previous?: KpiResult;
  target?: number | null;
  spark?: (number | null)[];
  lastUpdate?: string;
  index?: number;
  /** Drill-down; dropped when the user may not open it. */
  href?: string;
  /** An activity filter is active and this KPI ignores it (HR). */
  activityUnaffected?: boolean;
}

/** KPI card wired to the engine: delta vs previous period, target dot, completeness note, definition popover. */
export function KpiTile({ kpiKey, current, previous, target, spark, lastUpdate, index = 0, href, activityUnaffected }: KpiTileProps) {
  const t = useTranslations("dashboard");
  const fmt = useKpiFormat();
  const label = useKpiLabel();
  const missing = useMissingText();
  const user = useUser();
  const flags = useFlags();
  const meta = KPI_META[kpiKey];
  const status = targetStatus(kpiKey, current.value, target ?? null);
  const link = href ?? meta.sourceRoute;
  const reasons = current.missingReasons.filter((m) => m.code !== "no_data");
  return (
    <KpiCard
      label={label(kpiKey)}
      value={fmt(kpiKey, current.value)}
      delta={previous ? delta(current.value, previous.value) : null}
      higherIsBetter={meta.higherIsBetter}
      deltaLabel={
        previous || activityUnaffected ? (
          <>
            {previous && t("card.vsPrevious", { value: fmt(kpiKey, previous.value) })}
            {activityUnaffected && <span className="ms-1.5 rounded-full bg-ink-100 px-1.5 py-0.5 text-[11px] text-ink-500">{t("activity.hrUnaffected")}</span>}
          </>
        ) : undefined
      }
      targetStatus={status}
      targetLabel={target != null ? t("card.target", { value: fmt(kpiKey, target) }) : undefined}
      spark={spark?.filter((v): v is number => v != null)}
      completeness={current.completeness}
      incompleteNote={reasons.length ? reasons.map(missing).join(" · ") : t("card.incomplete")}
      info={<KpiInfo kpiKey={kpiKey} lastUpdate={lastUpdate} completeness={current.completeness} />}
      href={canAccess(user, link, flags) ? link : undefined}
      icon={KPI_ICONS[kpiKey]}
      tone={TONES[index % TONES.length]}
      className="animate-fade-in"
    />
  );
}
