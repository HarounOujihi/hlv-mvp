"use client";

import { CalendarRange } from "lucide-react";
import { useMemo, useState } from "react";
import { FilterChips } from "@/components/common/controls";
import { Input } from "@/components/ui/input";
import { Segmented } from "@/components/ui/primitives";
import { useCollection } from "@/data/store";
import { periodOf, previousPeriod, type Period, type PeriodKind } from "@/domain/rules/kpi";
import type { Id, ISODate, Session } from "@/domain/types";
import { useNow } from "@/lib/clock";
import { localParts, monthEnd, monthOf, monthStart } from "@/lib/dates";
import { useEnum, useFmt, useL, useTranslations } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/** Demo-clock time (ms) and business "today", re-evaluated every minute. */
export function useDemoToday(): { now: number; asOf: ISODate } {
  const now = useNow(60_000);
  return { now, asOf: localParts(now).date };
}

export function usePeriodState(asOf: ISODate, initial: PeriodKind = "month") {
  const [kind, setKind] = useState<PeriodKind>(initial);
  const [custom, setCustom] = useState<Period>(() => ({ from: monthStart(monthOf(asOf)), to: asOf }));
  const period = useMemo(() => periodOf(kind, asOf, custom), [kind, asOf, custom]);
  const previous = useMemo(() => previousPeriod(period), [period]);
  return { kind, setKind, custom, setCustom, period, previous };
}

/** "janvier 2027", "T1 2027" style label, or a date range. */
export function usePeriodLabel(): (p: Period) => string {
  const f = useFmt();
  const t = useTranslations("dashboard.period");
  return (p) => {
    if (p.from === monthStart(monthOf(p.from)) && p.to === monthEnd(monthOf(p.from))) return f.monthYear(monthOf(p.from));
    return t("range", { from: f.date(p.from), to: f.date(p.to) });
  };
}

export function PeriodPicker({
  kind, onKind, custom, onCustom, tone = "light", className,
}: { kind: PeriodKind; onKind: (k: PeriodKind) => void; custom: Period; onCustom: (p: Period) => void; tone?: "light" | "dark"; className?: string }) {
  const tc = useTranslations("common.labels");
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <div className="scrollbar-none -mx-1 overflow-x-auto px-1">
        <Segmented
          size="sm"
          value={kind}
          onChange={onKind}
          className={tone === "dark" ? "bg-white/15 [&_[aria-checked=false]]:text-white/80" : undefined}
          options={[
            { value: "month", label: tc("thisMonth") },
            { value: "last_month", label: tc("lastMonth") },
            { value: "quarter", label: tc("quarter") },
            { value: "custom", label: tc("custom"), icon: <CalendarRange /> },
          ]}
        />
      </div>
      {kind === "custom" && (
        <div className="flex animate-fade-in items-center gap-2">
          <label className="flex flex-1 flex-col gap-1">
            <span className={cn("text-xs font-medium", tone === "dark" ? "text-white/80" : "text-ink-500")}>{tc("from")}</span>
            <Input type="date" value={custom.from} max={custom.to} onChange={(e) => e.target.value && onCustom({ ...custom, from: e.target.value })} className="h-10" />
          </label>
          <label className="flex flex-1 flex-col gap-1">
            <span className={cn("text-xs font-medium", tone === "dark" ? "text-white/80" : "text-ink-500")}>{tc("to")}</span>
            <Input type="date" value={custom.to} min={custom.from} onChange={(e) => e.target.value && onCustom({ ...custom, to: e.target.value })} className="h-10" />
          </label>
        </div>
      )}
    </div>
  );
}

export type ActivityFilterValue = Session["activity"] | "all";
const ACTIVITIES: Session["activity"][] = ["formation_pro", "formation_initiale", "b2b"];

/** KPI query value for the activity filter (undefined = no filter). */
export function activitiesOf(value: ActivityFilterValue): ReadonlySet<Session["activity"]> | undefined {
  return value === "all" ? undefined : new Set([value]);
}

/** Training activity chips (plans/08 §2); HR indicators are not affected. */
export function ActivityFilter({ value, onChange, className }: { value: ActivityFilterValue; onChange: (v: ActivityFilterValue) => void; className?: string }) {
  const t = useTranslations("dashboard.activity");
  const te = useEnum();
  return (
    <FilterChips
      className={className}
      value={value}
      onChange={onChange}
      options={[{ value: "all", label: t("all") }, ...ACTIVITIES.map((a) => ({ value: a, label: te("courseActivity", a) }))]}
    />
  );
}

/** "All" + one chip per site (coloured dot). */
export function SiteFilter({ siteIds, value, onChange, className }: { siteIds: Id[]; value: Id | "all"; onChange: (v: Id | "all") => void; className?: string }) {
  const tc = useTranslations("common.labels");
  const sites = useCollection("sites");
  const l = useL();
  if (siteIds.length < 2) return null;
  return (
    <FilterChips
      className={className}
      value={value}
      onChange={onChange}
      options={[
        { value: "all", label: tc("allSites") },
        ...siteIds.map((id) => ({
          value: id,
          label: (
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full" style={{ background: sites[id]?.color }} />
              {l(sites[id]?.name)}
            </span>
          ),
        })),
      ]}
    />
  );
}
