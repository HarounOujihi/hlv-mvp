"use client";

import { ScrollText, SlidersHorizontal } from "lucide-react";
import { useMemo, useState } from "react";
import { useTranslations } from "use-intl";
import { FilterChips, SearchInput, Toolbar } from "@/components/common/controls";
import { KpiCard } from "@/components/common/kpi";
import { EmptyState, PageHeader } from "@/components/common/page";
import { Button } from "@/components/ui/button";
import { Field, Select } from "@/components/ui/input";
import { Sheet, useIsDesktop } from "@/components/ui/sheet";
import { useScopedList } from "@/data/scoped";
import { useCollection } from "@/data/store";
import type { Id } from "@/domain/types";
import { now } from "@/lib/clock";
import { useFmt, useL } from "@/lib/i18n";
import { matches } from "@/lib/utils";
import { auditSite } from "./shared";
import { AuditFeed, useOrgLabels } from "./ui";

type Period = "1" | "7" | "30" | "90" | "all";
const DAY = 86_400_000;

interface Filters {
  actor: Id | "";
  family: string;
  site: Id | "";
  entity: string;
}
const EMPTY: Filters = { actor: "", family: "", site: "", entity: "" };

export function AuditPage() {
  const t = useTranslations("org.audit");
  const tc = useTranslations("common");
  const l = useL();
  const f = useFmt();
  const labels = useOrgLabels();
  const desktop = useIsDesktop();
  const entries = useScopedList("audit", "audit.read", auditSite);
  const users = useCollection("users");
  const sites = useCollection("sites");
  const [period, setPeriod] = useState<Period>("30");
  const [q, setQ] = useState("");
  const [filters, setFilters] = useState<Filters>(EMPTY);
  const [sheetOpen, setSheetOpen] = useState(false);

  const inPeriod = useMemo(() => {
    if (period === "all") return entries;
    const from = new Date(now() - Number(period) * DAY).toISOString();
    return entries.filter((e) => new Date(e.at).toISOString() >= from);
  }, [entries, period]);

  const options = useMemo(() => {
    const actors = new Set<Id>();
    const families = new Set<string>();
    const types = new Set<string>();
    const siteIds = new Set<Id>();
    for (const e of entries) {
      if (e.actorId) actors.add(e.actorId);
      families.add(e.action.split(".")[0] ?? e.action);
      types.add(e.entityType);
      if (e.siteId) siteIds.add(e.siteId);
    }
    return {
      actors: [...actors].map((id) => ({ id, name: users[id]?.fullName ?? id })).sort((a, b) => a.name.localeCompare(b.name)),
      families: [...families].sort(),
      types: [...types].sort(),
      sites: [...siteIds].filter((id) => sites[id]),
    };
  }, [entries, users, sites]);

  const rows = useMemo(
    () =>
      inPeriod.filter(
        (e) =>
          (!filters.actor || e.actorId === filters.actor) &&
          (!filters.family || e.action.split(".")[0] === filters.family) &&
          (!filters.site || e.siteId === filters.site) &&
          (!filters.entity || e.entityType === filters.entity) &&
          matches(q, labels.action(e.action), e.action, e.entityId, e.reason, e.actorId ? users[e.actorId]?.fullName : undefined),
      ),
    [inPeriod, filters, q, labels, users],
  );

  const activeFilters = Object.values(filters).filter(Boolean).length;
  const denied = inPeriod.filter((e) => e.action === "access.denied").length;
  const exports = inPeriod.filter((e) => e.action.startsWith("export.") || e.action.startsWith("backup.")).length;

  const filterFields = (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <Field label={t("actor")}>
        <Select value={filters.actor} onChange={(e) => setFilters({ ...filters, actor: e.target.value })}>
          <option value="">{tc("labels.all")}</option>
          {options.actors.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={t("action")}>
        <Select value={filters.family} onChange={(e) => setFilters({ ...filters, family: e.target.value })}>
          <option value="">{tc("labels.all")}</option>
          {options.families.map((fam) => (
            <option key={fam} value={fam}>
              {labels.family(fam)}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={t("site")}>
        <Select value={filters.site} onChange={(e) => setFilters({ ...filters, site: e.target.value })}>
          <option value="">{tc("labels.all")}</option>
          {options.sites.map((id) => (
            <option key={id} value={id}>
              {l(sites[id]?.name)}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={t("entity")}>
        <Select value={filters.entity} onChange={(e) => setFilters({ ...filters, entity: e.target.value })}>
          <option value="">{tc("labels.all")}</option>
          {options.types.map((ty) => (
            <option key={ty} value={ty}>
              {labels.entity(ty)}
            </option>
          ))}
        </Select>
      </Field>
    </div>
  );

  return (
    <div className="animate-fade-in">
      <PageHeader title={t("title")} subtitle={t("subtitle")} />
      <div className="mb-6 grid grid-cols-3 gap-3">
        <KpiCard label={t("kpi.entries")} value={f.number(inPeriod.length)} icon={<ScrollText />} />
        <KpiCard label={t("kpi.denied")} value={f.number(denied)} tone="accent" />
        <KpiCard label={t("kpi.exports")} value={f.number(exports)} tone="sky" />
      </div>
      <Toolbar>
        <SearchInput value={q} onChange={setQ} placeholder={t("search")} className="sm:max-w-xs sm:flex-1" />
        <FilterChips<Period>
          value={period}
          onChange={setPeriod}
          options={(["1", "7", "30", "90", "all"] as Period[]).map((p) => ({ value: p, label: t(`period.${p}`) }))}
        />
        {!desktop && (
          <Button variant="secondary" onClick={() => setSheetOpen(true)}>
            <SlidersHorizontal /> {tc("actions.filters")}
            {activeFilters > 0 && <span className="rounded-full bg-brand-600 px-1.5 text-xs text-white">{activeFilters}</span>}
          </Button>
        )}
      </Toolbar>
      {desktop && <div className="mb-4">{filterFields}</div>}
      <p className="mb-3 text-sm text-ink-500">
        {t("count", { n: rows.length })}
        {activeFilters > 0 && (
          <button type="button" className="ms-2 font-medium text-brand-700 hover:underline" onClick={() => setFilters(EMPTY)}>
            {tc("actions.reset")}
          </button>
        )}
      </p>
      <AuditFeed entries={rows} empty={entries.length === 0 ? <EmptyState icon={<ScrollText />} title={t("empty")} /> : undefined} />
      <Sheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        title={tc("actions.filters")}
        footer={
          <>
            <Button variant="secondary" onClick={() => setFilters(EMPTY)}>
              {tc("actions.reset")}
            </Button>
            <Button onClick={() => setSheetOpen(false)}>{tc("actions.apply")}</Button>
          </>
        }
      >
        {filterFields}
      </Sheet>
    </div>
  );
}
