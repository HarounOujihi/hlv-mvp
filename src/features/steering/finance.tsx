"use client";

import { FlaskConical, Wallet } from "lucide-react";
import { useMemo, useState } from "react";
import { BarsChart } from "@/components/common/charts";
import { Stat } from "@/components/common/kpi";
import { EmptyState, PageHeader, Section } from "@/components/common/page";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useScopedList } from "@/data/scoped";
import { useCollection } from "@/data/store";
import type { BudgetLine, Id } from "@/domain/types";
import { useFmt, useL, useTranslations } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { SiteFilter } from "./period";

interface Totals {
  planned: number;
  actual: number;
}

const add = (acc: Totals, b: BudgetLine): Totals => ({ planned: acc.planned + b.plannedMillimes, actual: acc.actual + b.actualMillimes });

/** Read-only demo budget vs actual (flag `finance`). Not accounting. */
export function FinancePage() {
  const t = useTranslations("dashboard.finance");
  const tc = useTranslations("common.labels");
  const f = useFmt();
  const l = useL();
  const sites = useCollection("sites");
  const lines = useScopedList("budgetLines", "finance.read");
  const siteIds = useMemo(() => [...new Set(lines.map((b) => b.siteId))].sort((a, b) => (sites[a]?.code ?? a).localeCompare(sites[b]?.code ?? b)), [lines, sites]);
  const [site, setSite] = useState<Id | "all">("all");
  const shown = useMemo(() => (site === "all" ? lines : lines.filter((b) => b.siteId === site)), [lines, site]);

  const { months, categories, total } = useMemo(() => {
    const byMonth = new Map<string, Totals>();
    const byCategory = new Map<string, Totals>();
    let sum: Totals = { planned: 0, actual: 0 };
    for (const b of shown) {
      byMonth.set(b.month, add(byMonth.get(b.month) ?? { planned: 0, actual: 0 }, b));
      byCategory.set(b.category, add(byCategory.get(b.category) ?? { planned: 0, actual: 0 }, b));
      sum = add(sum, b);
    }
    return {
      months: [...byMonth].sort(([a], [b]) => a.localeCompare(b)),
      categories: [...byCategory].sort(([, a], [, b]) => b.planned - a.planned),
      total: sum,
    };
  }, [shown]);

  const variance = total.actual - total.planned;
  const ratio = (x: Totals) => (x.planned ? (x.actual - x.planned) / x.planned : null);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("title")} subtitle={t("subtitle")} />
      <div className="flex items-start gap-3 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-inset ring-amber-200">
        <FlaskConical className="mt-0.5 size-5 shrink-0 text-amber-600" />
        <div>
          <p className="font-semibold">{t("banner")}</p>
          <p className="text-amber-800/90">{t("bannerHint")}</p>
        </div>
      </div>

      {lines.length === 0 ? (
        <EmptyState icon={<Wallet />} title={t("empty")} />
      ) : (
        <>
          <SiteFilter siteIds={siteIds} value={site} onChange={setSite} />
          <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-3">
            <Stat label={t("planned")} value={f.tnd(total.planned)} />
            <Stat label={t("actual")} value={f.tnd(total.actual)} />
            <Stat
              label={t("variance")}
              value={<span className={variance > 0 ? "text-rose-600" : "text-emerald-600"}>{f.tnd(variance)}</span>}
              hint={f.pct(ratio(total), 1)}
            />
          </div>

          <Card>
            <CardHeader>
              <CardTitle>{t("byMonth")}</CardTitle>
            </CardHeader>
            <CardContent>
              <BarsChart
                xKey="month"
                data={months.map(([m, v]) => ({ month: f.monthShort(m), planned: v.planned / 1000, actual: v.actual / 1000 }))}
                series={[
                  { key: "planned", label: t("planned") },
                  { key: "actual", label: t("actual") },
                ]}
                valueFormatter={(v) => f.tnd(v * 1000)}
              />
            </CardContent>
          </Card>

          <Section title={t("byCategory")}>
            <div className="scrollbar-thin overflow-x-auto rounded-2xl bg-white shadow-card ring-1 ring-ink-100">
              <table className="w-full min-w-[480px] text-sm">
                <thead className="bg-ink-50/70 text-xs uppercase tracking-wide text-ink-500">
                  <tr>
                    <th className="px-4 py-3 text-start font-semibold">{t("category")}</th>
                    <th className="px-4 py-3 text-end font-semibold">{t("planned")}</th>
                    <th className="px-4 py-3 text-end font-semibold">{t("actual")}</th>
                    <th className="px-4 py-3 text-end font-semibold">{t("variance")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-100">
                  {categories.map(([c, v]) => {
                    const r = ratio(v);
                    return (
                      <tr key={c}>
                        <td className="px-4 py-2.5 font-medium text-ink-800" dir="auto">{c}</td>
                        <td className="px-4 py-2.5 text-end tabular">{f.tnd(v.planned)}</td>
                        <td className="px-4 py-2.5 text-end tabular">{f.tnd(v.actual)}</td>
                        <td className="px-4 py-2.5 text-end">
                          <Badge tone={r == null ? "neutral" : r > 0.05 ? "danger" : r < -0.05 ? "success" : "neutral"}>{f.pct(r, 1)}</Badge>
                        </td>
                      </tr>
                    );
                  })}
                  <tr className="bg-ink-50 font-semibold text-ink-900">
                    <td className="px-4 py-2.5">{tc("total")}</td>
                    <td className="px-4 py-2.5 text-end tabular">{f.tnd(total.planned)}</td>
                    <td className="px-4 py-2.5 text-end tabular">{f.tnd(total.actual)}</td>
                    <td className={cn("px-4 py-2.5 text-end tabular", variance > 0 ? "text-rose-600" : "text-emerald-600")}>{f.tnd(variance)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </Section>
          <p className="text-xs text-ink-400">{t("scopeNote", { sites: (site === "all" ? siteIds : [site]).map((id) => l(sites[id]?.name)).join(", ") })}</p>
        </>
      )}
    </div>
  );
}
