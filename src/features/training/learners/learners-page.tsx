"use client";

import { GraduationCap, SlidersHorizontal, UserRoundPlus, UsersRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Select } from "@/components/ui/input";
import { Avatar } from "@/components/ui/primitives";
import { Sheet } from "@/components/ui/sheet";
import { FilterChips, SearchInput, Toolbar } from "@/components/common/controls";
import { DataTable, type Column } from "@/components/common/data-table";
import { EmptyState, PageHeader } from "@/components/common/page";
import { SiteChip } from "@/components/common/status";
import { useUser } from "@/data/auth";
import { useScopedList } from "@/data/scoped";
import { useDB } from "@/data/store";
import { can } from "@/domain/permissions";
import { SEAT_STATUSES } from "@/domain/rules/training";
import type { Learner } from "@/domain/types";
import { useEnum, useFmt, useTranslations } from "@/lib/i18n";
import { matches } from "@/lib/utils";
import { href, personName } from "../shared/lib";
import { normPhone, QuickCreateLearnerSheet } from "./quick-create";

type Activity = "all" | "active" | "completed" | "none";

interface Row {
  learner: Learner;
  active: number;
  completed: number;
  duplicate: boolean;
}

export function LearnersPage() {
  const t = useTranslations("training");
  const tc = useTranslations("common");
  const te = useEnum();
  const f = useFmt();
  const db = useDB();
  const user = useUser();
  const router = useRouter();
  const learners = useScopedList("learners", "learner.read");
  const enrollments = useScopedList("enrollments", "learner.read");
  const [q, setQ] = useState("");
  const [kind, setKind] = useState<"all" | Learner["kind"]>("all");
  const [activity, setActivity] = useState<Activity>("all");
  const [company, setCompany] = useState("");
  const [filterOpen, setFilterOpen] = useState(false);
  const [creating, setCreating] = useState(false);

  const rows: Row[] = useMemo(() => {
    const byLearner = new Map<string, { active: number; completed: number }>();
    for (const e of enrollments) {
      const r = byLearner.get(e.learnerId) ?? { active: 0, completed: 0 };
      if (e.status === "completed") r.completed++;
      else if (SEAT_STATUSES[e.status] || e.status === "pending" || e.status === "waitlisted") r.active++;
      byLearner.set(e.learnerId, r);
    }
    const emails = new Map<string, number>();
    const phones = new Map<string, number>();
    for (const l of learners) {
      if (l.email) emails.set(l.email.toLowerCase(), (emails.get(l.email.toLowerCase()) ?? 0) + 1);
      const p = normPhone(l.phone);
      if (p.length >= 8) phones.set(p, (phones.get(p) ?? 0) + 1);
    }
    return learners.map((learner) => ({
      learner,
      active: byLearner.get(learner.id)?.active ?? 0,
      completed: byLearner.get(learner.id)?.completed ?? 0,
      duplicate: (!!learner.email && (emails.get(learner.email.toLowerCase()) ?? 0) > 1) || (phones.get(normPhone(learner.phone)) ?? 0) > 1,
    }));
  }, [learners, enrollments]);

  const filtered = rows.filter((r) => {
    const l = r.learner;
    if (q && !matches(q, personName(l), l.email, l.phone)) return false;
    if (kind !== "all" && l.kind !== kind) return false;
    if (company && l.companyId !== company) return false;
    if (activity === "active") return r.active > 0;
    if (activity === "completed") return r.completed > 0;
    if (activity === "none") return r.active === 0 && r.completed === 0;
    return true;
  });
  const companies = useMemo(() => [...new Set(learners.map((l) => l.companyId).filter((c): c is string => !!c))].map((id) => db.companies[id]).filter((c) => !!c), [learners, db.companies]);
  const duplicates = rows.filter((r) => r.duplicate).length;

  const columns: Column<Row>[] = [
    {
      key: "name",
      header: t("participants.learner"),
      sortValue: (r) => personName(r.learner),
      cell: (r) => (
        <span className="flex items-center gap-3">
          <Avatar name={personName(r.learner)} size="sm" />
          <span>
            <span className="block">{personName(r.learner)}</span>
            <span className="block text-xs font-normal text-ink-500" dir="ltr">
              {r.learner.email || r.learner.phone}
            </span>
          </span>
          {r.duplicate && <Badge tone="warning">{t("learners.duplicate")}</Badge>}
        </span>
      ),
    },
    { key: "kind", header: t("learners.kind"), cell: (r) => te("learnerKind", r.learner.kind), sortValue: (r) => r.learner.kind },
    { key: "company", header: t("b2b.company"), cell: (r) => (r.learner.companyId ? (db.companies[r.learner.companyId]?.name ?? "—") : "—") },
    { key: "site", header: tc("labels.site"), cell: (r) => <SiteChip siteId={r.learner.siteId} compact /> },
    { key: "active", header: t("learners.active"), align: "end", sortValue: (r) => r.active, cell: (r) => <span className="tabular">{r.active}</span> },
    { key: "completed", header: t("learners.completed"), align: "end", sortValue: (r) => r.completed, cell: (r) => <span className="tabular">{r.completed}</span> },
    { key: "created", header: t("learners.createdAt"), align: "end", sortValue: (r) => r.learner.createdAt, cell: (r) => <span className="text-ink-500 tabular">{f.date(r.learner.createdAt)}</span> },
  ];

  const filterFields = (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label={t("learners.kind")}>
        <Select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
          <option value="all">{tc("labels.all")}</option>
          {(["individual", "b2b", "initial"] as const).map((k) => (
            <option key={k} value={k}>
              {te("learnerKind", k)}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={t("b2b.company")}>
        <Select value={company} onChange={(e) => setCompany(e.target.value)}>
          <option value="">{tc("labels.all")}</option>
          {companies.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
      </Field>
    </div>
  );

  return (
    <>
      <PageHeader
        title={t("learners.title")}
        subtitle={t("learners.subtitle", { n: learners.length })}
        actions={
          can(user, "learner.manage") && (
            <Button onClick={() => setCreating(true)}>
              <UserRoundPlus />
              {t("learners.quickCreate")}
            </Button>
          )
        }
      />
      <Toolbar>
        <SearchInput value={q} onChange={setQ} placeholder={t("learners.search")} className="sm:max-w-xs sm:flex-1" />
        <FilterChips<Activity>
          className="sm:flex-1"
          value={activity}
          onChange={setActivity}
          options={[
            { value: "all", label: tc("labels.all"), count: rows.length },
            { value: "active", label: t("learners.filterActive"), count: rows.filter((r) => r.active > 0).length },
            { value: "completed", label: t("learners.filterCompleted"), count: rows.filter((r) => r.completed > 0).length },
            { value: "none", label: t("learners.filterNone"), count: rows.filter((r) => !r.active && !r.completed).length },
          ]}
        />
        <Button variant="secondary" className="lg:hidden" onClick={() => setFilterOpen(true)}>
          <SlidersHorizontal />
          {tc("actions.filters")}
        </Button>
      </Toolbar>
      <div className="mb-4 hidden max-w-2xl lg:block">{filterFields}</div>
      {duplicates > 0 && (
        <p className="mb-4 flex items-center gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900 ring-1 ring-amber-200">
          <UsersRound className="size-4" />
          {t("learners.duplicatesBanner", { n: duplicates })}
        </p>
      )}
      <Sheet open={filterOpen} onOpenChange={setFilterOpen} title={tc("actions.filters")} footer={<Button onClick={() => setFilterOpen(false)}>{tc("actions.apply")}</Button>}>
        {filterFields}
      </Sheet>
      {learners.length === 0 ? (
        <EmptyState icon={<GraduationCap />} title={t("learners.empty")} />
      ) : (
        <DataTable
          rows={filtered}
          columns={columns}
          rowKey={(r) => r.learner.id}
          rowHref={(r) => href.learner(r.learner.id)}
          initialSort={{ key: "name", dir: "asc" }}
          card={(r) => (
            <div className="flex items-center gap-3">
              <Avatar name={personName(r.learner)} />
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2 font-semibold text-ink-900">
                  <span className="truncate">{personName(r.learner)}</span>
                  {r.duplicate && <Badge tone="warning">{t("learners.duplicate")}</Badge>}
                </p>
                <p className="truncate text-xs text-ink-500">
                  {te("learnerKind", r.learner.kind)}
                  {r.learner.companyId && ` · ${db.companies[r.learner.companyId]?.name ?? ""}`}
                </p>
                <div className="mt-1.5 flex items-center gap-2 text-xs">
                  <SiteChip siteId={r.learner.siteId} compact />
                  <Badge tone="brand">{t("learners.activeN", { n: r.active })}</Badge>
                  <Badge tone="success">{t("learners.completedN", { n: r.completed })}</Badge>
                </div>
              </div>
            </div>
          )}
        />
      )}
      {creating && <QuickCreateLearnerSheet open onOpenChange={setCreating} onCreated={(id) => router.push(href.learner(id))} onUseExisting={(id) => router.push(href.learner(id))} />}
    </>
  );
}
