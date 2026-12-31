"use client";

import { AlertTriangle, CalendarRange, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { useTranslations } from "use-intl";
import { EmptyState, PageHeader, Section } from "@/components/common/page";
import { SiteChip, StatusBadge } from "@/components/common/status";
import { ProgressBar } from "@/components/ui/primitives";
import { useUser } from "@/data/auth";
import { useScopedList } from "@/data/scoped";
import { PAYROLL_FLOW } from "@/domain/rules/hr";
import type { PayrollPeriod } from "@/domain/types";
import { today } from "@/lib/clock";
import { useFmt } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { GuardrailBanner } from "../ui";
import { canSeeCost } from "./shared";

export function PayrollPeriodsPage() {
  const t = useTranslations("hr");
  const f = useFmt();
  const user = useUser();
  const periods = useScopedList("payrollPeriods", "payroll.read");
  const lines = useScopedList("payrollLines", "payroll.read");
  const entries = useScopedList("timeEntries", "time.read");
  const now = today();

  const months = useMemo(() => {
    const m = new Map<string, PayrollPeriod[]>();
    for (const p of periods) m.set(p.month, [...(m.get(p.month) ?? []), p]);
    return [...m.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [periods]);

  const stats = useMemo(() => {
    const out = new Map<string, { lines: number; checked: number; cost: number; anomalies: number; corrections: number }>();
    for (const p of periods) out.set(p.id, { lines: 0, checked: 0, cost: 0, anomalies: 0, corrections: 0 });
    for (const l of lines) {
      const s = out.get(l.periodId);
      if (!s) continue;
      s.lines++;
      if (l.status !== "draft") s.checked++;
      s.cost += l.indicativeCostMillimes;
      s.corrections += l.corrections.filter((c) => c.status === "pending").length;
    }
    const byKey = new Map(periods.map((p) => [`${p.siteId}|${p.month}`, p.id]));
    for (const e of entries) {
      if (e.status !== "anomaly" || e.date > now) continue;
      const id = byKey.get(`${e.siteId}|${e.date.slice(0, 7)}`);
      const s = id ? out.get(id) : undefined;
      if (s) s.anomalies++;
    }
    return out;
  }, [periods, lines, entries, now]);

  return (
    <div className="animate-fade-in">
      <PageHeader eyebrow={t("module")} title={t("payroll.title")} subtitle={t("payroll.subtitle")} />
      <GuardrailBanner className="mb-5">{t("payroll.disclaimer")}</GuardrailBanner>
      {months.length === 0 ? (
        <EmptyState icon={<CalendarRange />} title={t("payroll.empty")} />
      ) : (
        months.map(([month, list]) => (
          <Section key={month} title={<span className="capitalize">{f.monthYear(month)}</span>}>
            <div className="grid gap-3 md:grid-cols-2">
              {list.map((p) => {
                const s = stats.get(p.id);
                const step = PAYROLL_FLOW.indexOf(p.status);
                return (
                  <Link key={p.id} href={`/hr/payroll/period/?id=${p.id}`} className="group flex flex-col gap-3 rounded-2xl bg-white p-4 shadow-card ring-1 ring-ink-100 transition hover:-translate-y-0.5 hover:shadow-float">
                    <div className="flex items-center justify-between gap-2">
                      <SiteChip siteId={p.siteId} />
                      <span className="flex items-center gap-2">
                        <StatusBadge group="payrollStatus" value={p.status} />
                        <ChevronRight className="size-4 text-ink-300 group-hover:text-brand-600 rtl:-scale-x-100" />
                      </span>
                    </div>
                    <div className="flex gap-1">
                      {PAYROLL_FLOW.map((st, i) => (
                        <span key={st} className={cn("h-1.5 flex-1 rounded-full", i <= step ? "bg-brand-500" : "bg-ink-100")} />
                      ))}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink-600">
                      <span>{s && s.lines > 0 ? t("payroll.linesChecked", { checked: s.checked, total: s.lines }) : t("payroll.notComputed")}</span>
                      {s && s.anomalies > 0 && (
                        <span className="inline-flex items-center gap-1 font-medium text-rose-700">
                          <AlertTriangle className="size-3.5" />
                          {t("payroll.openAnomalies", { n: s.anomalies })}
                        </span>
                      )}
                      {s && s.corrections > 0 && <span className="font-medium text-amber-700">{t("payroll.pendingCorrections", { n: s.corrections })}</span>}
                      {s && s.lines > 0 && canSeeCost(user, p.siteId) && <span className="ms-auto font-semibold text-ink-900 tabular">{f.tnd(s.cost)}</span>}
                    </div>
                    {s && s.lines > 0 && <ProgressBar value={s.checked / s.lines} tone={p.status === "open" ? "warning" : "brand"} />}
                  </Link>
                );
              })}
            </div>
          </Section>
        ))
      )}
    </div>
  );
}
