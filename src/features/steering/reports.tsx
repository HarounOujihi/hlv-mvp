"use client";

import {
  ArrowLeft, ArrowUpRight, Briefcase, Building2, Download, FileBarChart, GraduationCap, HandCoins, Presentation, Printer, SlidersHorizontal, Users,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { EmptyState, NotFoundState, PageHeader } from "@/components/common/page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Select } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { recordAudit } from "@/data/actions";
import { useScope, useUser } from "@/data/auth";
import { useCollection, useDB, useFlags } from "@/data/store";
import { can, type Permission, type SiteScope } from "@/domain/permissions";
import { intersectScope } from "@/domain/rules/insights";
import {
  KPI_KEYS, KPI_META, b2bStatusAt, computeKpi, kpiTarget, lastMonths, monthPeriod, previousPeriod, type KpiKey, type MissingReason,
} from "@/domain/rules/kpi";
import { SEAT_STATUSES, slotMinutes } from "@/domain/rules/training";
import type { Course, DB, Id } from "@/domain/types";
import { canAccess } from "@/features/nav/routes";
import { downloadCsv } from "@/lib/csv";
import { monthOf } from "@/lib/dates";
import { useEnum, useFmt, useL, useLocale, useTranslations } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { sitesInScope } from "./executive-dashboard";
import { useKpiFormat, useKpiLabel, useMissingText } from "./kpi-ui";
import { useDemoToday } from "./period";

export const REPORT_TYPES = ["site_monthly", "training", "hr_monthly", "b2b_pipeline"] as const;
export type ReportType = (typeof REPORT_TYPES)[number];
type Group = "session" | "trainer" | "activity";

/** Data permission each report reads (on top of report.read). */
const REPORT_PERMS: Record<ReportType, Permission[]> = {
  site_monthly: ["session.read"],
  training: ["session.read"],
  hr_monthly: ["time.read", "employee.read"],
  b2b_pipeline: ["b2b.read"],
};

const REPORT_ICONS: Record<ReportType, ReactNode> = {
  site_monthly: <Building2 />,
  training: <GraduationCap />,
  hr_monthly: <Users />,
  b2b_pipeline: <Briefcase />,
};

const REPORT_TONES: Record<ReportType, string> = {
  site_monthly: "bg-brand-50 text-brand-700",
  training: "bg-violet-50 text-violet-700",
  hr_monthly: "bg-sky-50 text-sky-700",
  b2b_pipeline: "bg-accent-50 text-accent-700",
};

/** report.read ∩ the report's data permissions ∩ site switcher. */
function useReportScope(type: ReportType): SiteScope {
  const base = useScope("report.read");
  const a = useScope(REPORT_PERMS[type][0] ?? "report.read");
  const b = useScope(REPORT_PERMS[type][1] ?? "report.read");
  return useMemo(() => intersectScope(intersectScope(base, a), b), [base, a, b]);
}

/** Reports owned by other slices, reached from their own pages. */
const EXTERNAL_REPORTS = [
  { key: "session_report", href: "/training/sessions/", perm: "session.read", icon: <Presentation />, tone: "bg-emerald-50 text-emerald-700" },
  { key: "payroll_variables", href: "/hr/payroll/", perm: "payroll.read", icon: <HandCoins />, tone: "bg-amber-50 text-amber-700" },
] as const;

// ───────────── Catalog ─────────────
export function ReportsCatalog() {
  const t = useTranslations("dashboard.reports");
  return (
    <div>
      <PageHeader title={t("title")} subtitle={t("subtitle")} />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {REPORT_TYPES.map((type) => (
          <CatalogCard key={type} type={type} />
        ))}
        {EXTERNAL_REPORTS.map((r) => (
          <ExternalCard key={r.key} report={r} />
        ))}
      </div>
    </div>
  );
}

function ReportTile({ href, icon, tone, title, description, cta }: { href: string; icon: ReactNode; tone: string; title: string; description: string; cta: string }) {
  return (
    <Link
      href={href}
      className="group flex animate-fade-in flex-col gap-3 rounded-2xl bg-white p-5 shadow-card ring-1 ring-ink-100 transition hover:-translate-y-0.5 hover:shadow-float"
    >
      <span className={cn("flex size-11 items-center justify-center rounded-2xl [&_svg]:size-5", tone)}>{icon}</span>
      <div>
        <h2 className="font-semibold text-ink-900">{title}</h2>
        <p className="mt-1 text-sm text-ink-500">{description}</p>
      </div>
      <span className="mt-auto inline-flex items-center gap-1 text-sm font-medium text-brand-700">
        {cta}
        <ArrowUpRight className="size-4 rtl:-scale-x-100" />
      </span>
    </Link>
  );
}

function CatalogCard({ type }: { type: ReportType }) {
  const t = useTranslations("dashboard.reports");
  const scope = useReportScope(type);
  const { asOf } = useDemoToday();
  if (scope !== "all" && scope.size === 0) return null;
  return (
    <ReportTile
      href={`/reports/view/?type=${type}&month=${monthOf(asOf)}`}
      icon={REPORT_ICONS[type]}
      tone={REPORT_TONES[type]}
      title={t(`types.${type}.title`)}
      description={t(`types.${type}.description`)}
      cta={t("open")}
    />
  );
}

function ExternalCard({ report }: { report: (typeof EXTERNAL_REPORTS)[number] }) {
  const t = useTranslations("dashboard.reports.external");
  const user = useUser();
  const flags = useFlags();
  const scope = useScope(report.perm);
  if ((scope !== "all" && scope.size === 0) || !canAccess(user, report.href, flags)) return null;
  return (
    <ReportTile href={report.href} icon={report.icon} tone={report.tone} title={t(`${report.key}.title`)} description={t(`${report.key}.description`)} cta={t(`${report.key}.cta`)} />
  );
}

// ───────────── Report model ─────────────
interface Cell {
  display: string;
  raw: string | number | null;
}
interface Table {
  title?: string;
  headers: string[];
  align: ("start" | "end")[];
  rows: Cell[][];
  /** Index of rows rendered as totals. */
  totalRows?: number[];
}
interface ReportDoc {
  tables: Table[];
  kpis: KpiKey[];
  notes: MissingReason[];
}

interface Filters {
  month: string;
  site: Id | "all";
  group: Group;
}

const txt = (s: string): Cell => ({ display: s, raw: s });

function useReportBuilder() {
  const t = useTranslations("dashboard.reports");
  const tc = useTranslations("common.labels");
  const te = useEnum();
  const l = useL();
  const f = useFmt();
  const fmt = useKpiFormat();
  const label = useKpiLabel();
  return useCallback((db: DB, type: ReportType, fl: Filters, siteIds: Id[], asOf: string): ReportDoc => {
    const num = (v: number | null, display?: string): Cell => ({ display: display ?? (v == null ? "—" : f.number(v, 1)), raw: v == null ? null : Math.round(v * 100) / 100 });
    const pct = (v: number | null): Cell => ({ display: f.pct(v, 1), raw: v == null ? null : Math.round(v * 1000) / 10 });
    const kpiCell = (key: KpiKey, v: number | null): Cell =>
      KPI_META[key].unit === "pct" ? pct(v) : KPI_META[key].unit === "tnd" ? { display: fmt(key, v), raw: v == null ? null : v / 1000 } : num(v, fmt(key, v));
    const sites = new Set(siteIds);
    const period = monthPeriod(fl.month);
    const q = { ...period, asOf, sites };
    const courseTitle = (c: Course | undefined) => (c ? l(c.title) : "—");

    if (type === "site_monthly" || type === "hr_monthly") {
      const keys = KPI_KEYS.filter((k) => (type === "hr_monthly" ? KPI_META[k].domain === "hr" : true));
      const prev = previousPeriod(period);
      const notes: MissingReason[] = [];
      const kpiRows = keys.map((key) => {
        const cur = computeKpi(db, key, q);
        const before = computeKpi(db, key, { ...prev, asOf, sites });
        notes.push(...cur.missingReasons.filter((m) => m.code !== "no_data"));
        return [txt(label(key)), kpiCell(key, cur.value), kpiCell(key, before.value), kpiCell(key, kpiTarget(db, key, sites, period)), pct(cur.completeness)];
      });
      const tables: Table[] = [
        { title: t("sections.kpis"), headers: [t("cols.kpi"), f.monthYear(fl.month), tc("previousPeriod"), tc("target"), tc("completeness")], align: ["start", "end", "end", "end", "end"], rows: kpiRows },
      ];
      if (type === "hr_monthly") {
        const depts = Object.values(db.departments).filter((d) => sites.has(d.siteId) && d.active);
        const rows = depts.map((d) => {
          const dq = { ...q, sites: new Set([d.siteId]), departmentIds: new Set([d.id]) };
          return [
            txt(db.sites[d.siteId]?.code ?? ""),
            txt(d.name ? l(d.name) : te("departmentKind", d.kind)),
            num(computeKpi(db, "hr.headcount", dq).value, undefined),
            pct(computeKpi(db, "hr.absence_rate", dq).value),
            num(computeKpi(db, "hr.overtime_hours", dq).value),
            num(computeKpi(db, "hr.open_anomalies", dq).value),
            num(computeKpi(db, "hr.leave_days", dq).value),
          ];
        });
        tables.push({ title: t("sections.departments"), headers: [tc("site"), t("cols.department"), label("hr.headcount"), label("hr.absence_rate"), label("hr.overtime_hours"), label("hr.open_anomalies"), label("hr.leave_days")], align: ["start", "start", "end", "end", "end", "end", "end"], rows });
      } else {
        tables.push(trainingTable(db, { ...fl, group: "session" }, sites));
      }
      return { tables, kpis: keys, notes };
    }

    if (type === "training") {
      const keys: KpiKey[] = ["trn.sessions_planned", "trn.training_hours", "trn.fill_rate", "trn.attendance_rate", "trn.satisfaction"];
      return { tables: [trainingTable(db, fl, sites)], kpis: keys, notes: computeKpi(db, "trn.attendance_rate", q).missingReasons.filter((m) => m.code !== "no_data") };
    }

    // b2b_pipeline
    const day = period.to < asOf ? period.to : asOf;
    const rows = Object.values(db.b2bRequests)
      .filter((r) => sites.has(r.siteId))
      .map((r) => ({ r, st: b2bStatusAt(r, day) }))
      .filter((x) => x.st)
      .sort((a, b) => b.r.createdAt.localeCompare(a.r.createdAt))
      .map(({ r, st }) => [
        txt(db.companies[r.companyId]?.name ?? "—"),
        txt(db.sites[r.siteId]?.code ?? ""),
        txt(st ? te("b2bStatus", st) : "—"),
        num(r.headcount, f.number(r.headcount)),
        { display: r.estimatedAmountMillimes != null ? f.tnd(r.estimatedAmountMillimes) : "—", raw: r.estimatedAmountMillimes != null ? r.estimatedAmountMillimes / 1000 : null },
        { display: f.date(r.createdAt), raw: f.date(r.createdAt) },
        txt(r.courseIds.map((id) => db.courses[id]?.code).filter(Boolean).join(", ")),
      ]);
    const total = rows.reduce((a, r) => a + (typeof r[4]?.raw === "number" ? r[4].raw : 0), 0);
    return {
      tables: [
        {
          headers: [t("cols.company"), tc("site"), tc("status"), t("cols.headcount"), t("cols.amount"), t("cols.created"), t("cols.courses")],
          align: ["start", "start", "start", "end", "end", "end", "start"],
          rows: [...rows, [txt(tc("total")), txt(""), txt(String(rows.length)), txt(""), { display: f.tnd(total * 1000), raw: total }, txt(""), txt("")]],
          totalRows: [rows.length],
        },
      ],
      kpis: ["trn.b2b_pipeline"],
      notes: [],
    };

    function trainingTable(d: DB, filt: Filters, s: Set<Id>): Table {
      const { from, to } = monthPeriod(filt.month);
      const sessions = Object.values(d.sessions).filter((x) => s.has(x.siteId) && x.startDate <= to && x.endDate >= from && x.status !== "draft");
      const ids = new Set(sessions.map((x) => x.id));
      const slots = Object.values(d.slots).filter((x) => ids.has(x.sessionId) && x.date >= from && x.date <= to);
      const doneIds = new Set(slots.filter((x) => x.status === "done").map((x) => x.id));
      const att = Object.values(d.attendance).filter((a) => doneIds.has(a.slotId));
      const enr = Object.values(d.enrollments).filter((e) => ids.has(e.sessionId));
      const evals = Object.values(d.evaluations).filter((e) => ids.has(e.sessionId));
      interface Acc { label: string; sub: string; sessions: Set<Id>; minutes: number; seats: number; capacity: number; ok: number; att: number; rating: number; ratings: number }
      const groups = new Map<string, Acc>();
      const keyOf = (sessionId: Id, trainerId?: Id): [string, string, string] => {
        const se = d.sessions[sessionId];
        if (filt.group === "session") return [sessionId, se?.code ?? sessionId, courseTitle(se ? d.courses[se.courseId] : undefined)];
        if (filt.group === "trainer") {
          const tr = d.trainers[trainerId ?? se?.leadTrainerId ?? ""];
          return [tr?.id ?? "—", tr ? `${tr.firstName} ${tr.lastName}` : "—", tr ? te("trainerType", tr.type) : ""];
        }
        return [se?.activity ?? "—", se ? te("courseActivity", se.activity) : "—", ""];
      };
      const acc = (k: [string, string, string]): Acc => {
        let a = groups.get(k[0]);
        if (!a) groups.set(k[0], (a = { label: k[1], sub: k[2], sessions: new Set(), minutes: 0, seats: 0, capacity: 0, ok: 0, att: 0, rating: 0, ratings: 0 }));
        return a;
      };
      for (const se of sessions) {
        const a = acc(keyOf(se.id));
        a.sessions.add(se.id);
        a.capacity += se.capacity;
        a.seats += enr.filter((e) => e.sessionId === se.id && SEAT_STATUSES[e.status]).length;
      }
      for (const sl of slots) if (sl.status === "done") acc(keyOf(sl.sessionId, sl.trainerId)).minutes += slotMinutes(sl);
      for (const a of att) {
        const g = acc(keyOf(a.sessionId, d.slots[a.slotId]?.trainerId));
        g.att++;
        if (a.status === "present" || a.status === "late") g.ok++;
      }
      for (const e of evals) {
        const g = acc(keyOf(e.sessionId));
        g.rating += e.ratings.overall;
        g.ratings++;
      }
      const list = [...groups.values()].sort((a, b) => a.label.localeCompare(b.label));
      const sum = (fn: (a: Acc) => number) => list.reduce((x, a) => x + fn(a), 0);
      const row = (a: Pick<Acc, "label" | "sub" | "minutes" | "seats" | "capacity" | "ok" | "att" | "rating" | "ratings">, n: number): Cell[] => [
        txt(a.label),
        txt(a.sub),
        num(n, f.number(n)),
        num(a.minutes / 60, f.hours(a.minutes / 60)),
        pct(a.capacity ? a.seats / a.capacity : null),
        pct(a.att ? a.ok / a.att : null),
        num(a.ratings ? a.rating / a.ratings : null),
      ];
      const rows = list.map((a) => row(a, a.sessions.size));
      rows.push(
        row(
          { label: tc("total"), sub: "", minutes: sum((a) => a.minutes), seats: filt.group === "trainer" ? 0 : sum((a) => a.seats), capacity: filt.group === "trainer" ? 0 : sum((a) => a.capacity), ok: sum((a) => a.ok), att: sum((a) => a.att), rating: sum((a) => a.rating), ratings: sum((a) => a.ratings) },
          sessions.length,
        ),
      );
      return {
        title: t("sections.training"),
        headers: [t(`groups.${filt.group}`), "", t("cols.sessions"), label("trn.training_hours"), label("trn.fill_rate"), label("trn.attendance_rate"), label("trn.satisfaction")],
        align: ["start", "start", "end", "end", "end", "end", "end"],
        rows,
        totalRows: [rows.length - 1],
      };
    }
  }, [t, tc, te, l, f, fmt, label]);
}

// ───────────── View ─────────────
export function ReportView() {
  const params = useSearchParams();
  const raw = params.get("type");
  const type = REPORT_TYPES.find((x) => x === raw);
  if (!type) return <NotFoundState backHref="/reports/" />;
  return <ReportBody type={type} />;
}

function ReportBody({ type }: { type: ReportType }) {
  const t = useTranslations("dashboard.reports");
  const td = useTranslations("dashboard");
  const tc = useTranslations("common");
  const params = useSearchParams();
  const router = useRouter();
  const db = useDB();
  const user = useUser();
  const locale = useLocale();
  const l = useL();
  const f = useFmt();
  const label = useKpiLabel();
  const missingText = useMissingText();
  const defs = useCollection("kpiDefinitions");
  const allSites = useCollection("sites");
  const { now, asOf } = useDemoToday();
  const scope = useReportScope(type);
  const siteIds = useMemo(() => sitesInScope(allSites, scope), [allSites, scope]);
  const months = useMemo(() => lastMonths(monthOf(asOf), 12).reverse(), [asOf]);
  const build = useReportBuilder();
  const [filtersOpen, setFiltersOpen] = useState(false);

  const monthParam = params.get("month");
  const siteParam = params.get("site");
  const groupParam = params.get("group");
  const { filters, selected, doc } = useMemo(() => {
    const fl: Filters = {
      month: monthParam && /^\d{4}-\d{2}$/.test(monthParam) ? monthParam : monthOf(asOf),
      site: siteParam && siteIds.includes(siteParam) ? siteParam : "all",
      group: (["session", "trainer", "activity"] as const).find((g) => g === groupParam) ?? "session",
    };
    const sel = fl.site === "all" ? siteIds : [fl.site];
    return { filters: fl, selected: sel, doc: build(db, type, fl, sel, asOf) };
  }, [build, db, type, monthParam, siteParam, groupParam, siteIds, asOf]);

  if (!siteIds.length) return <EmptyState icon={<FileBarChart />} title={t("noScope")} />;

  const setFilter = (patch: Partial<Filters>) => {
    const next = { ...filters, ...patch };
    const qs = new URLSearchParams({ type, month: next.month, ...(next.site !== "all" ? { site: next.site } : {}), ...(type === "training" ? { group: next.group } : {}) });
    router.replace(`/reports/view/?${qs.toString()}`);
  };
  const scopeLabel = filters.site === "all" ? selected.map((id) => allSites[id]?.code).join(" + ") : l(allSites[filters.site]?.name);
  const filterLabel = [f.monthYear(filters.month), scopeLabel, ...(type === "training" ? [t(`groups.${filters.group}`)] : [])].join(" · ");
  const rowCount = doc.tables.reduce((a, tb) => a + tb.rows.length - (tb.totalRows?.length ?? 0), 0);

  const exportCsv = async () => {
    // One table: plain CSV. Several: each section starts with its title and header row.
    const single = doc.tables.length === 1 ? doc.tables[0] : undefined;
    const headers = single ? single.headers : [t(`types.${type}.title`)];
    const rows = single
      ? single.rows.map((r) => r.map((c) => c.raw))
      : doc.tables.flatMap((tb) => [[tb.title ?? ""], tb.headers, ...tb.rows.map((r) => r.map((c) => c.raw))]);
    await downloadCsv(`hlv_${type}_${filters.month}${filters.site !== "all" ? `_${allSites[filters.site]?.code ?? ""}` : ""}.csv`, headers, rows, locale !== "en");
    recordAudit(user, { action: "export.csv", entityType: "report", meta: { type, rows: rowCount, sites: selected, month: filters.month, ...(type === "training" ? { group: filters.group } : {}) } });
    toast.success(t("exported", { n: rowCount }));
  };

  return (
    <div>
      <div className="no-print mb-4 flex flex-wrap items-center gap-2">
        <Button asChild variant="ghost" size="sm">
          <Link href="/reports/">
            <ArrowLeft className="rtl:-scale-x-100" />
            {t("title")}
          </Link>
        </Button>
        <div className="ms-auto flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={() => setFiltersOpen(true)}>
            <SlidersHorizontal />
            {tc("actions.filters")}
          </Button>
          <Button variant="secondary" size="sm" onClick={() => window.print()}>
            <Printer />
            {tc("actions.print")}
          </Button>
          {can(user, "export.csv") && (
            <Button size="sm" onClick={() => void exportCsv()}>
              <Download />
              {tc("actions.exportCsv")}
            </Button>
          )}
        </div>
      </div>

      <article className="print-area rounded-3xl bg-white p-5 shadow-card ring-1 ring-ink-100 sm:p-8">
        <header className="mb-6 flex flex-col gap-1 border-b border-ink-100 pb-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-brand-700">{t("eyebrow")}</p>
          <h1 className="text-2xl font-bold tracking-tight text-ink-900">{t(`types.${type}.title`)}</h1>
          <p className="text-sm text-ink-500">{filterLabel}</p>
          <div className="no-print mt-2 flex flex-wrap gap-1.5">
            <Badge tone="brand">{f.monthYear(filters.month)}</Badge>
            <Badge tone="neutral">{scopeLabel}</Badge>
            {type === "training" && <Badge tone="violet">{t(`groups.${filters.group}`)}</Badge>}
          </div>
        </header>

        <div className="flex flex-col gap-8">
          {doc.tables.map((tb, i) => (
            <section key={i}>
              {tb.title && <h2 className="mb-3 text-base font-semibold text-ink-900">{tb.title}</h2>}
              {tb.rows.length === 0 ? (
                <p className="rounded-2xl bg-ink-50 px-4 py-6 text-center text-sm text-ink-500">{tc("states.empty")}</p>
              ) : (
                <div className="scrollbar-thin -mx-5 overflow-x-auto px-5 sm:mx-0 sm:px-0">
                  <table className="w-full min-w-[520px] text-sm">
                    <thead>
                      <tr className="border-b-2 border-ink-200 text-xs uppercase tracking-wide text-ink-500">
                        {tb.headers.map((h, j) => (
                          <th key={j} className={cn("px-3 py-2 font-semibold", tb.align[j] === "end" ? "text-end" : "text-start")}>
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-ink-100">
                      {tb.rows.map((r, j) => (
                        <tr key={j} className={cn(tb.totalRows?.includes(j) && "bg-ink-50 font-semibold text-ink-900")}>
                          {r.map((c, k) => (
                            <td key={k} className={cn("px-3 py-2 text-ink-700 tabular", tb.align[k] === "end" ? "text-end" : "text-start", k === 0 && "font-medium text-ink-900")} dir={k === 0 ? "auto" : undefined}>
                              {c.display}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          ))}
        </div>

        <footer className="mt-8 border-t border-ink-200 pt-4 text-xs text-ink-500">
          <dl className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
            <div className="flex gap-1.5">
              <dt className="font-semibold text-ink-700">{t("footer.generatedAt")}</dt>
              <dd>{f.dateTime(now)}</dd>
            </div>
            <div className="flex gap-1.5">
              <dt className="font-semibold text-ink-700">{t("footer.generatedBy")}</dt>
              <dd>{user.fullName}</dd>
            </div>
            <div className="flex gap-1.5">
              <dt className="font-semibold text-ink-700">{t("footer.scope")}</dt>
              <dd>{selected.map((id) => l(allSites[id]?.name)).join(", ")}</dd>
            </div>
            <div className="flex gap-1.5">
              <dt className="font-semibold text-ink-700">{t("footer.filters")}</dt>
              <dd>{filterLabel}</dd>
            </div>
          </dl>
          <div className="mt-3">
            <p className="font-semibold text-ink-700">{t("footer.completeness")}</p>
            {doc.notes.length ? (
              <ul className="ms-4 list-disc">
                {[...new Set(doc.notes.map(missingText))].map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            ) : (
              <p>{t("footer.complete")}</p>
            )}
          </div>
          <div className="mt-3">
            <p className="font-semibold text-ink-700">{t("footer.definitions")}</p>
            <ul className="mt-1 flex flex-col gap-0.5">
              {doc.kpis.map((k) => (
                <li key={k}>
                  <span className="font-medium text-ink-700">{label(k)}</span> — {defs[k] ? l(defs[k].formula) : td(`formula.${k}`)}
                </li>
              ))}
            </ul>
          </div>
          <p className="mt-3 text-ink-400">{t("footer.disclaimer")}</p>
        </footer>
      </article>

      <Sheet
        open={filtersOpen}
        onOpenChange={setFiltersOpen}
        title={tc("actions.filters")}
        side="end"
        size="sm"
        footer={<Button onClick={() => setFiltersOpen(false)}>{tc("actions.apply")}</Button>}
      >
        <div className="flex flex-col gap-4">
          <Field label={tc("labels.period")}>
            <Select value={filters.month} onChange={(e) => setFilter({ month: e.target.value })}>
              {months.map((m) => (
                <option key={m} value={m}>
                  {f.monthYear(m)}
                </option>
              ))}
            </Select>
          </Field>
          {siteIds.length > 1 && (
            <Field label={tc("labels.site")}>
              <Select value={filters.site} onChange={(e) => setFilter({ site: e.target.value })}>
                <option value="all">{tc("labels.allSites")}</option>
                {siteIds.map((id) => (
                  <option key={id} value={id}>
                    {l(allSites[id]?.name)}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          {type === "training" && (
            <Field label={t("groupBy")}>
              <Select value={filters.group} onChange={(e) => setFilter({ group: e.target.value as Group })}>
                {(["session", "trainer", "activity"] as const).map((g) => (
                  <option key={g} value={g}>
                    {t(`groups.${g}`)}
                  </option>
                ))}
              </Select>
            </Field>
          )}
        </div>
      </Sheet>
    </div>
  );
}
