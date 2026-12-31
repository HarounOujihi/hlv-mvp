"use client";

import type { ReactElement, ReactNode } from "react";
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { cn } from "@/lib/utils";

/** Series palette (brand-first), reused by every chart. */
export const CHART_COLORS = ["#189997", "#ef5b2e", "#7c3aed", "#0284c7", "#d97706", "#059669", "#db2777", "#475569"];

export interface Series {
  key: string;
  label: string;
  color?: string;
}

type Row = Record<string, string | number | null>;

const tooltipStyle = {
  borderRadius: 14,
  border: "none",
  boxShadow: "0 10px 30px -10px rgb(16 24 40 / 0.25)",
  fontSize: 12,
  padding: "8px 12px",
};

/** Charts keep a left-to-right axis even in Arabic (plans/14 §4); labels are translated by callers. */
function Frame({ height, children, className }: { height: number; children: ReactElement; className?: string }) {
  return (
    <div dir="ltr" className={cn("w-full", className)} style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        {children}
      </ResponsiveContainer>
    </div>
  );
}

export function TrendChart({
  data, xKey, series, height = 240, area = true, valueFormatter, className, yDomain,
}: {
  data: Row[]; xKey: string; series: Series[]; height?: number; area?: boolean; valueFormatter?: (v: number) => string; className?: string; yDomain?: [number | "auto", number | "auto"];
}) {
  const fmt = (v: unknown) => (typeof v === "number" && valueFormatter ? valueFormatter(v) : String(v ?? "—"));
  if (area) {
    return (
      <Frame height={height} className={className}>
        <AreaChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
          <defs>
            {series.map((s, i) => (
              <linearGradient key={s.key} id={`grad-${s.key}`} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor={s.color ?? CHART_COLORS[i % CHART_COLORS.length]} stopOpacity={0.28} />
                <stop offset="100%" stopColor={s.color ?? CHART_COLORS[i % CHART_COLORS.length]} stopOpacity={0} />
              </linearGradient>
            ))}
          </defs>
          <CartesianGrid stroke="#eceef1" vertical={false} />
          <XAxis dataKey={xKey} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "#6c7684" }} />
          <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "#6c7684" }} tickFormatter={(v: number) => fmt(v)} width={56} domain={yDomain} />
          <Tooltip contentStyle={tooltipStyle} formatter={(v) => fmt(v)} />
          {series.length > 1 && <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />}
          {series.map((s, i) => (
            <Area key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={s.color ?? CHART_COLORS[i % CHART_COLORS.length]} strokeWidth={2.5} fill={`url(#grad-${s.key})`} connectNulls dot={false} activeDot={{ r: 4 }} />
          ))}
        </AreaChart>
      </Frame>
    );
  }
  return (
    <Frame height={height} className={className}>
      <LineChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
        <CartesianGrid stroke="#eceef1" vertical={false} />
        <XAxis dataKey={xKey} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "#6c7684" }} />
        <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "#6c7684" }} tickFormatter={(v: number) => fmt(v)} width={56} domain={yDomain} />
        <Tooltip contentStyle={tooltipStyle} formatter={(v) => fmt(v)} />
        {series.length > 1 && <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />}
        {series.map((s, i) => (
          <Line key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={s.color ?? CHART_COLORS[i % CHART_COLORS.length]} strokeWidth={2.5} dot={false} connectNulls />
        ))}
      </LineChart>
    </Frame>
  );
}

export function BarsChart({
  data, xKey, series, height = 240, stacked, horizontal, valueFormatter, className,
}: {
  data: Row[]; xKey: string; series: Series[]; height?: number; stacked?: boolean; horizontal?: boolean; valueFormatter?: (v: number) => string; className?: string;
}) {
  const fmt = (v: unknown) => (typeof v === "number" && valueFormatter ? valueFormatter(v) : String(v ?? "—"));
  return (
    <Frame height={height} className={className}>
      <BarChart data={data} layout={horizontal ? "vertical" : "horizontal"} margin={{ top: 8, right: 8, left: horizontal ? 8 : -12, bottom: 0 }} barCategoryGap="25%">
        <CartesianGrid stroke="#eceef1" vertical={!!horizontal} horizontal={!horizontal} />
        {horizontal ? (
          <>
            <XAxis type="number" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "#6c7684" }} tickFormatter={(v: number) => fmt(v)} />
            <YAxis type="category" dataKey={xKey} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "#3f4652" }} width={110} />
          </>
        ) : (
          <>
            <XAxis dataKey={xKey} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "#6c7684" }} />
            <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "#6c7684" }} tickFormatter={(v: number) => fmt(v)} width={56} />
          </>
        )}
        <Tooltip contentStyle={tooltipStyle} formatter={(v) => fmt(v)} cursor={{ fill: "rgb(15 123 123 / 0.06)" }} />
        {series.length > 1 && <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />}
        {series.map((s, i) => (
          <Bar key={s.key} dataKey={s.key} name={s.label} stackId={stacked ? "s" : undefined} fill={s.color ?? CHART_COLORS[i % CHART_COLORS.length]} radius={stacked ? 0 : horizontal ? [0, 6, 6, 0] : [6, 6, 0, 0]} maxBarSize={36} />
        ))}
      </BarChart>
    </Frame>
  );
}

export function DonutChart({
  data, height = 200, valueFormatter, center, className,
}: {
  data: { name: string; value: number; color?: string }[]; height?: number; valueFormatter?: (v: number) => string; center?: ReactNode; className?: string;
}) {
  const fmt = (v: unknown) => (typeof v === "number" && valueFormatter ? valueFormatter(v) : String(v ?? "—"));
  return (
    <div className={cn("relative", className)} style={{ height }}>
      <Frame height={height}>
        <PieChart>
          <Tooltip contentStyle={tooltipStyle} formatter={(v) => fmt(v)} />
          <Pie data={data} dataKey="value" nameKey="name" innerRadius="62%" outerRadius="92%" paddingAngle={2} stroke="none">
            {data.map((d, i) => (
              <Cell key={d.name} fill={d.color ?? CHART_COLORS[i % CHART_COLORS.length]} />
            ))}
          </Pie>
        </PieChart>
      </Frame>
      {center && <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">{center}</div>}
    </div>
  );
}

/** Colour legend for donut/stacked charts. */
export function ChartLegend({ items }: { items: { label: ReactNode; color: string; value?: ReactNode }[] }) {
  return (
    <ul className="flex flex-col gap-1.5 text-sm">
      {items.map((it, i) => (
        <li key={i} className="flex items-center justify-between gap-3">
          <span className="flex min-w-0 items-center gap-2 text-ink-600">
            <span className="size-2.5 shrink-0 rounded-full" style={{ background: it.color }} />
            <span className="truncate">{it.label}</span>
          </span>
          {it.value != null && <span className="font-semibold text-ink-900 tabular">{it.value}</span>}
        </li>
      ))}
    </ul>
  );
}
