"use client";

import { AlertTriangle, ArrowDownRight, ArrowUpRight, Info, Minus } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Area, AreaChart, ResponsiveContainer } from "recharts";
import { useTranslations } from "use-intl";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

export interface KpiCardProps {
  label: ReactNode;
  value: ReactNode;
  /** Relative change vs previous period (ratio, e.g. 0.12 = +12 %). */
  delta?: number | null;
  /** true when a higher value is good (colours the delta). */
  higherIsBetter?: boolean;
  deltaLabel?: ReactNode;
  /** Target status dot. */
  targetStatus?: "ok" | "warn" | "crit" | null;
  targetLabel?: ReactNode;
  spark?: number[];
  /** 0..1; < 1 shows an "incomplete data" marker. */
  completeness?: number;
  incompleteNote?: ReactNode;
  /** Definition popover content (formula, source, last update). */
  info?: ReactNode;
  href?: string;
  icon?: ReactNode;
  tone?: "brand" | "accent" | "violet" | "sky" | "emerald" | "amber";
  className?: string;
}

const ICON_TONES = {
  brand: "bg-brand-50 text-brand-600",
  accent: "bg-accent-50 text-accent-600",
  violet: "bg-violet-50 text-violet-600",
  sky: "bg-sky-50 text-sky-600",
  emerald: "bg-emerald-50 text-emerald-600",
  amber: "bg-amber-50 text-amber-700",
};

const SPARK = { brand: "#189997", accent: "#ef5b2e", violet: "#7c3aed", sky: "#0284c7", emerald: "#059669", amber: "#d97706" };

export function KpiCard({ label, value, delta, higherIsBetter = true, deltaLabel, targetStatus, targetLabel, spark, completeness, incompleteNote, info, href, icon, tone = "brand", className }: KpiCardProps) {
  const t = useTranslations("common");
  const incomplete = completeness != null && completeness < 0.999;
  const good = delta == null ? null : delta === 0 ? null : (delta > 0) === higherIsBetter;
  const body = (
    <div className={cn("group relative flex h-full flex-col overflow-hidden rounded-2xl bg-white p-4 shadow-card ring-1 ring-ink-100 transition", href && "hover:-translate-y-0.5 hover:shadow-float", className)}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          {icon && <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-xl [&_svg]:size-[18px]", ICON_TONES[tone])}>{icon}</span>}
          <span className="line-clamp-2 text-sm font-medium leading-tight text-ink-600">{label}</span>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {incomplete && (
            <span title={t("states.incompleteData")} className="rounded-full bg-amber-50 p-1 text-amber-600">
              <AlertTriangle className="size-3.5" />
            </span>
          )}
          {info && (
            <Popover>
              <PopoverTrigger asChild>
                <button type="button" className="relative z-10 rounded-full p-1 text-ink-400 hover:bg-ink-100 hover:text-ink-700" onClick={(e) => e.preventDefault()} aria-label="info">
                  <Info className="size-3.5" />
                </button>
              </PopoverTrigger>
              <PopoverContent>{info}</PopoverContent>
            </Popover>
          )}
        </div>
      </div>
      <div className="mt-3 flex items-end justify-between gap-2">
        <div className="min-w-0">
          <div className="text-2xl font-bold tracking-tight text-ink-900 tabular sm:text-[1.7rem]">{value}</div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
            {delta != null && (
              <span className={cn("inline-flex items-center gap-0.5 font-semibold", good === null ? "text-ink-500" : good ? "text-emerald-600" : "text-rose-600")}>
                {delta > 0 ? <ArrowUpRight className="size-3.5" /> : delta < 0 ? <ArrowDownRight className="size-3.5" /> : <Minus className="size-3.5" />}
                {Math.abs(Math.round(delta * 1000) / 10)}%
              </span>
            )}
            {deltaLabel && <span className="text-ink-400">{deltaLabel}</span>}
          </div>
        </div>
        {spark && spark.length > 1 && (
          <div className="h-10 w-24 shrink-0" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={spark.map((v, i) => ({ i, v }))} margin={{ top: 2, bottom: 2, left: 0, right: 0 }}>
                <defs>
                  <linearGradient id={`spark-${tone}`} x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0%" stopColor={SPARK[tone]} stopOpacity={0.3} />
                    <stop offset="100%" stopColor={SPARK[tone]} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <Area type="monotone" dataKey="v" stroke={SPARK[tone]} strokeWidth={2} fill={`url(#spark-${tone})`} isAnimationActive={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
      {(targetStatus || targetLabel) && (
        <div className="mt-3 flex items-center gap-1.5 border-t border-ink-100 pt-2.5 text-xs text-ink-500">
          {targetStatus && <span className={cn("size-2 rounded-full", targetStatus === "ok" ? "bg-emerald-500" : targetStatus === "warn" ? "bg-amber-500" : "bg-rose-500")} />}
          {targetLabel}
        </div>
      )}
      {incomplete && incompleteNote && <div className="mt-2 rounded-lg bg-amber-50 px-2 py-1 text-xs text-amber-800">{incompleteNote}</div>}
    </div>
  );
  return href ? (
    <Link href={href} className="block h-full">
      {body}
    </Link>
  ) : (
    body
  );
}

/** Small stat used in headers and summaries. */
export function Stat({ label, value, hint, className }: { label: ReactNode; value: ReactNode; hint?: ReactNode; className?: string }) {
  return (
    <div className={cn("rounded-2xl bg-white px-4 py-3 ring-1 ring-ink-100", className)}>
      <div className="text-xs font-medium text-ink-500">{label}</div>
      <div className="mt-0.5 text-xl font-bold text-ink-900 tabular">{value}</div>
      {hint && <div className="text-xs text-ink-400">{hint}</div>}
    </div>
  );
}
