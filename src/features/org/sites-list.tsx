"use client";

import { Building2, MapPin, Plus, Presentation, Users } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useTranslations } from "use-intl";
import { FilterChips, SearchInput, Toolbar } from "@/components/common/controls";
import { DataTable } from "@/components/common/data-table";
import { KpiCard } from "@/components/common/kpi";
import { EmptyState, PageHeader } from "@/components/common/page";
import { StatusBadge } from "@/components/common/status";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useUser } from "@/data/auth";
import { useScopedList } from "@/data/scoped";
import { useDB } from "@/data/store";
import { can } from "@/domain/permissions";
import type { Activity, Site } from "@/domain/types";
import { today } from "@/lib/clock";
import { useEnum, useFmt, useL } from "@/lib/i18n";
import { matches } from "@/lib/utils";
import { ACTIVITIES, siteSelf, siteStats, type SiteStats } from "./shared";

type StatusFilter = "all" | "active" | "inactive";

export function SitesListPage() {
  const t = useTranslations("org.sites");
  const tc = useTranslations("common.labels");
  const te = useEnum();
  const l = useL();
  const f = useFmt();
  const user = useUser();
  const db = useDB();
  const sites = useScopedList("sites", "site.read", siteSelf);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [activity, setActivity] = useState<Activity | "all">("all");

  const stats = useMemo(() => {
    const d = today();
    return new Map(sites.map((s) => [s.id, siteStats(db, s.id, d)]));
  }, [db, sites]);
  const statOf = (s: Site): SiteStats => stats.get(s.id) ?? { headcount: 0, ongoing: 0, upcoming: 0, fill: null, absence: null };

  const rows = useMemo(
    () =>
      sites
        .filter((s) => status === "all" || s.status === status)
        .filter((s) => activity === "all" || s.activities.includes(activity))
        .filter((s) => matches(q, s.code, s.name.fr, s.name.en, s.name.ar, s.city.fr, s.city.ar, s.address))
        .sort((a, b) => (a.status === b.status ? a.code.localeCompare(b.code) : a.status === "active" ? -1 : 1)),
    [sites, status, activity, q],
  );

  const active = sites.filter((s) => s.status === "active");
  const totals = active.reduce((acc, s) => ({ headcount: acc.headcount + statOf(s).headcount, ongoing: acc.ongoing + statOf(s).ongoing, upcoming: acc.upcoming + statOf(s).upcoming }), { headcount: 0, ongoing: 0, upcoming: 0 });
  const canManage = can(user, "site.manage");

  return (
    <div className="animate-fade-in">
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle", { n: sites.length })}
        actions={
          canManage && (
            <Button asChild>
              <Link href="/sites/new/">
                <Plus /> {t("new")}
              </Link>
            </Button>
          )
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label={t("kpi.activeSites")} value={f.number(active.length)} icon={<Building2 />} deltaLabel={t("kpi.inactive", { n: sites.length - active.length })} />
        <KpiCard label={t("kpi.headcount")} value={f.number(totals.headcount)} icon={<Users />} tone="violet" />
        <KpiCard label={t("kpi.ongoing")} value={f.number(totals.ongoing)} icon={<Presentation />} tone="accent" />
        <KpiCard label={t("kpi.upcoming")} value={f.number(totals.upcoming)} icon={<Presentation />} tone="sky" />
      </div>

      <Toolbar>
        <SearchInput value={q} onChange={setQ} placeholder={t("search")} className="sm:max-w-xs sm:flex-1" />
        <FilterChips<StatusFilter>
          value={status}
          onChange={setStatus}
          options={[
            { value: "all", label: tc("all"), count: sites.length },
            { value: "active", label: te("siteStatus", "active"), count: active.length },
            { value: "inactive", label: te("siteStatus", "inactive"), count: sites.length - active.length },
          ]}
        />
      </Toolbar>
      <FilterChips<Activity | "all">
        className="mb-4"
        value={activity}
        onChange={setActivity}
        options={[{ value: "all", label: t("allActivities") }, ...ACTIVITIES.map((a) => ({ value: a, label: te("activity", a), count: sites.filter((s) => s.activities.includes(a)).length }))]}
      />

      <DataTable
        rows={rows}
        rowKey={(s) => s.id}
        rowHref={(s) => `/sites/view/?id=${s.id}`}
        empty={sites.length === 0 ? <EmptyState icon={<Building2 />} title={t("empty")} /> : undefined}
        columns={[
          {
            key: "name",
            header: t("col.site"),
            sortValue: (s) => l(s.name),
            cell: (s) => (
              <span className="flex items-center gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl text-xs font-bold text-white" style={{ background: s.color }}>
                  <bdi>{s.code}</bdi>
                </span>
                <span className="min-w-0">
                  <span className="block truncate">{l(s.name)}</span>
                  <span className="block truncate text-xs font-normal text-ink-500">{l(s.city)}</span>
                </span>
              </span>
            ),
          },
          {
            key: "activities",
            header: t("col.activities"),
            cell: (s) => (
              <span className="flex flex-wrap gap-1">
                {s.activities.map((a) => (
                  <Badge key={a}>{te("activity", a)}</Badge>
                ))}
              </span>
            ),
          },
          { key: "headcount", header: t("col.headcount"), align: "end", sortValue: (s) => statOf(s).headcount, cell: (s) => <span className="tabular">{f.number(statOf(s).headcount)}</span> },
          { key: "ongoing", header: t("col.ongoing"), align: "end", sortValue: (s) => statOf(s).ongoing, cell: (s) => <span className="tabular">{f.number(statOf(s).ongoing)}</span> },
          { key: "fill", header: t("col.fill"), align: "end", sortValue: (s) => statOf(s).fill ?? -1, cell: (s) => <span className="tabular">{f.pct(statOf(s).fill)}</span> },
          { key: "status", header: t("col.status"), sortValue: (s) => s.status, cell: (s) => <StatusBadge group="siteStatus" value={s.status} /> },
        ]}
        card={(s) => {
          const st = statOf(s);
          return (
            <div className="flex gap-3">
              <span className="w-1.5 shrink-0 self-stretch rounded-full" style={{ background: s.color }} />
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-ink-900">{l(s.name)}</div>
                    <div className="flex items-center gap-1 text-sm text-ink-500">
                      <MapPin className="size-3.5" /> {l(s.city)} · <bdi className="font-mono text-xs">{s.code}</bdi>
                    </div>
                  </div>
                  <StatusBadge group="siteStatus" value={s.status} />
                </div>
                <div className="mt-2 flex flex-wrap gap-1">
                  {s.activities.map((a) => (
                    <Badge key={a}>{te("activity", a)}</Badge>
                  ))}
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                  <MiniStat label={t("col.headcount")} value={f.number(st.headcount)} />
                  <MiniStat label={t("col.ongoing")} value={f.number(st.ongoing)} />
                  <MiniStat label={t("col.fill")} value={f.pct(st.fill)} />
                </div>
              </div>
            </div>
          );
        }}
      />
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-ink-50 px-2 py-1.5">
      <div className="text-base font-bold tabular text-ink-900">{value}</div>
      <div className="truncate text-[11px] text-ink-500">{label}</div>
    </div>
  );
}
