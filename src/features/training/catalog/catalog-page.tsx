"use client";

import { Clock, LibraryBig, Plus, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Select } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { FilterChips, SearchInput, Toolbar } from "@/components/common/controls";
import { EmptyState, NoResults, PageHeader } from "@/components/common/page";
import { SiteChip, StatusBadge } from "@/components/common/status";
import { useScope, useUser } from "@/data/auth";
import { isVisible, useScopedList } from "@/data/scoped";
import { useDB } from "@/data/store";
import { can } from "@/domain/permissions";
import type { Course, CourseStatus, Modality } from "@/domain/types";
import { today } from "@/lib/clock";
import { useEnum, useFmt, useL, useTranslations } from "@/lib/i18n";
import { cn, matches } from "@/lib/utils";
import { effectiveStatus, href } from "../shared/lib";
import { CourseCover } from "../shared/ui";

export function CatalogPage() {
  const t = useTranslations("training");
  const tc = useTranslations("common");
  const te = useEnum();
  const l = useL();
  const f = useFmt();
  const db = useDB();
  const user = useUser();
  const courses = useScopedList("courses", "catalog.read");
  const sessions = useScopedList("sessions", "catalog.read");
  const scope = useScope("catalog.read");
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("all");
  const [filters, setFilters] = useState({ modality: "", activity: "", site: "", status: "" });
  const [open, setOpen] = useState(false);
  const canManage = can(user, "catalog.manage");
  const day = today();

  const openSessions = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of sessions) {
      const st = effectiveStatus(s, day);
      if (st === "open" || st === "planned" || st === "full" || st === "ongoing") m.set(s.courseId, (m.get(s.courseId) ?? 0) + 1);
    }
    return m;
  }, [sessions, day]);

  const visible = courses.filter((c) => canManage || c.status !== "draft");
  const rows = visible
    .filter((c) => {
      if (q && !matches(q, c.code, c.title.fr, c.title.en, c.title.ar)) return false;
      if (category !== "all" && c.categoryId !== category) return false;
      if (filters.modality && c.modality !== filters.modality) return false;
      if (filters.activity && c.activity !== filters.activity) return false;
      if (filters.site && !c.siteIds.includes(filters.site)) return false;
      if (filters.status && c.status !== filters.status) return false;
      return true;
    })
    .sort((a, b) => (a.status === "archived" ? 1 : 0) - (b.status === "archived" ? 1 : 0) || a.code.localeCompare(b.code));

  const categories = Object.values(db.categories);
  const sites = Object.values(db.sites).filter((s) => isVisible(scope, s.id));
  const activeFilters = Object.values(filters).filter(Boolean).length;
  const fields = (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <Field label={t("sessions.filter.modality")}>
        <Select value={filters.modality} onChange={(e) => setFilters((s) => ({ ...s, modality: e.target.value }))}>
          <option value="">{tc("labels.all")}</option>
          {(["presentiel", "distanciel", "hybride"] as Modality[]).map((m) => (
            <option key={m} value={m}>
              {te("modality", m)}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={t("catalog.activity")}>
        <Select value={filters.activity} onChange={(e) => setFilters((s) => ({ ...s, activity: e.target.value }))}>
          <option value="">{tc("labels.all")}</option>
          {(["formation_pro", "formation_initiale", "b2b"] as Course["activity"][]).map((a) => (
            <option key={a} value={a}>
              {te("courseActivity", a)}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={tc("labels.site")}>
        <Select value={filters.site} onChange={(e) => setFilters((s) => ({ ...s, site: e.target.value }))}>
          <option value="">{tc("labels.allSites")}</option>
          {sites.map((s) => (
            <option key={s.id} value={s.id}>
              {l(s.name)}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={tc("labels.status")}>
        <Select value={filters.status} onChange={(e) => setFilters((s) => ({ ...s, status: e.target.value }))}>
          <option value="">{tc("labels.all")}</option>
          {(["draft", "published", "archived"] as CourseStatus[]).map((s) => (
            <option key={s} value={s}>
              {te("courseStatus", s)}
            </option>
          ))}
        </Select>
      </Field>
    </div>
  );

  return (
    <>
      <PageHeader
        title={t("catalog.title")}
        subtitle={t("catalog.subtitle", { n: visible.length })}
        actions={
          canManage && (
            <Button asChild>
              <Link href={href.courseEdit()}>
                <Plus />
                {t("catalog.new")}
              </Link>
            </Button>
          )
        }
      />
      <Toolbar>
        <SearchInput value={q} onChange={setQ} placeholder={t("catalog.search")} className="sm:max-w-sm sm:flex-1" />
        <Button variant="secondary" className="lg:hidden" onClick={() => setOpen(true)}>
          <SlidersHorizontal />
          {tc("actions.filters")}
          {activeFilters > 0 && <Badge tone="brand">{activeFilters}</Badge>}
        </Button>
      </Toolbar>
      <FilterChips
        className="mb-4"
        value={category}
        onChange={setCategory}
        options={[
          { value: "all", label: tc("labels.all"), count: visible.length },
          ...categories.map((c) => ({
            value: c.id,
            label: (
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full" style={{ background: c.color }} />
                {l(c.name)}
              </span>
            ),
            count: visible.filter((x) => x.categoryId === c.id).length,
          })),
        ]}
      />
      <div className="mb-5 hidden lg:block">{fields}</div>
      <Sheet
        open={open}
        onOpenChange={setOpen}
        title={tc("actions.filters")}
        footer={
          <>
            <Button variant="secondary" onClick={() => setFilters({ modality: "", activity: "", site: "", status: "" })}>
              {tc("actions.reset")}
            </Button>
            <Button onClick={() => setOpen(false)}>{tc("actions.apply")}</Button>
          </>
        }
      >
        {fields}
      </Sheet>

      {visible.length === 0 ? (
        <EmptyState icon={<LibraryBig />} title={t("catalog.empty")} />
      ) : rows.length === 0 ? (
        <NoResults />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {rows.map((c) => {
            const cat = db.categories[c.categoryId];
            const open = openSessions.get(c.id) ?? 0;
            return (
              <li key={c.id} className="animate-fade-in">
                <Link
                  href={href.course(c.id)}
                  className={cn("group flex h-full flex-col overflow-hidden rounded-2xl bg-white shadow-card ring-1 ring-ink-100 transition hover:-translate-y-1 hover:shadow-float", c.status === "archived" && "opacity-70")}
                >
                  <CourseCover course={c} category={cat} className="h-32" />
                  <div className="flex flex-1 flex-col gap-2 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold uppercase tracking-wide" style={{ color: cat?.color }}>
                        {l(cat?.name)}
                      </span>
                      {c.status !== "published" && <StatusBadge group="courseStatus" value={c.status} />}
                    </div>
                    <p className="line-clamp-2 font-semibold leading-snug text-ink-900 group-hover:text-brand-700">{l(c.title)}</p>
                    <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-2">
                      <StatusBadge group="modality" value={c.modality} />
                      <Badge>{te("level", c.level)}</Badge>
                      <Badge tone="neutral">
                        <Clock className="size-3" />
                        {f.hours(c.durationHours)}
                      </Badge>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ink-100 pt-2.5">
                      <span className="flex flex-wrap gap-1">
                        {c.siteIds.map((s) => (
                          <SiteChip key={s} siteId={s} compact />
                        ))}
                      </span>
                      {open > 0 && <span className="text-xs font-medium text-brand-700">{t("catalog.openSessions", { n: open })}</span>}
                    </div>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
