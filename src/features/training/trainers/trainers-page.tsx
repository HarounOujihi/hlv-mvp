"use client";

import { Star, UserCog } from "lucide-react";
import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Avatar, ProgressBar } from "@/components/ui/primitives";
import { FilterChips, SearchInput, Toolbar } from "@/components/common/controls";
import { DataTable, type Column } from "@/components/common/data-table";
import { EmptyState, PageHeader } from "@/components/common/page";
import { SiteChip } from "@/components/common/status";
import { useScopedList } from "@/data/scoped";
import { useDB } from "@/data/store";
import { weeklyHours } from "@/domain/rules/conflicts";
import type { Trainer } from "@/domain/types";
import { today } from "@/lib/clock";
import { monthOf } from "@/lib/dates";
import { useEnum, useFmt, useL, useTranslations } from "@/lib/i18n";
import { matches } from "@/lib/utils";
import { evaluationSite, href, personName, slotHours } from "../shared/lib";

interface Row {
  trainer: Trainer;
  monthHours: number;
  weekHours: number;
  rating: number | null;
}

export function TrainersPage() {
  const t = useTranslations("training");
  const tc = useTranslations("common");
  const te = useEnum();
  const l = useL();
  const f = useFmt();
  const db = useDB();
  const trainers = useScopedList("trainers", "trainer.read");
  const evaluations = useScopedList("evaluations", "trainer.read", evaluationSite);
  const [q, setQ] = useState("");
  const [type, setType] = useState<"all" | Trainer["type"]>("all");
  const [specialty, setSpecialty] = useState("all");
  const day = today();

  const rows: Row[] = useMemo(() => {
    const month = monthOf(day);
    const slots = Object.values(db.slots).filter((s) => s.status !== "cancelled");
    return trainers.map((trainer) => {
      const led = new Set(Object.values(db.sessions).filter((s) => s.leadTrainerId === trainer.id).map((s) => s.id));
      const ev = evaluations.filter((e) => led.has(e.sessionId));
      return {
        trainer,
        monthHours: slots.filter((s) => s.trainerId === trainer.id && monthOf(s.date) === month).reduce((h, s) => h + slotHours(s), 0),
        weekHours: weeklyHours(slots, trainer.id, day),
        rating: ev.length ? ev.reduce((a, e) => a + e.ratings.trainer, 0) / ev.length : null,
      };
    });
  }, [trainers, evaluations, db.slots, db.sessions, day]);

  const filtered = rows.filter(
    (r) =>
      (type === "all" || r.trainer.type === type) &&
      (specialty === "all" || r.trainer.specialtyCategoryIds.includes(specialty)) &&
      matches(q, personName(r.trainer), r.trainer.email, r.trainer.phone),
  );

  const specialties = (r: Row) => (
    <span className="flex flex-wrap gap-1">
      {r.trainer.specialtyCategoryIds.map((id) => {
        const c = db.categories[id];
        return c ? (
          <span key={id} className="inline-flex items-center gap-1 rounded-full bg-ink-50 px-2 py-0.5 text-xs text-ink-700 ring-1 ring-inset ring-ink-200">
            <span className="size-1.5 rounded-full" style={{ background: c.color }} />
            {l(c.name)}
          </span>
        ) : null;
      })}
    </span>
  );
  const rating = (r: Row) =>
    r.rating != null ? (
      <span className="inline-flex items-center gap-1 font-semibold tabular">
        <Star className="size-3.5 fill-amber-400 text-amber-400" />
        {f.number(r.rating, 1)}
      </span>
    ) : (
      <span className="text-ink-300">—</span>
    );
  const load = (r: Row) => (
    <span className="flex items-center gap-2">
      <ProgressBar value={r.weekHours / Math.max(1, r.trainer.maxHoursPerWeek)} tone={r.weekHours > r.trainer.maxHoursPerWeek ? "danger" : r.weekHours > r.trainer.maxHoursPerWeek * 0.8 ? "warning" : "brand"} className="h-1.5 w-16" />
      <span className="text-xs tabular text-ink-600">
        {f.number(r.weekHours, 1)}/{r.trainer.maxHoursPerWeek}
      </span>
    </span>
  );

  const columns: Column<Row>[] = [
    {
      key: "name",
      header: t("trainers.trainer"),
      sortValue: (r) => personName(r.trainer),
      cell: (r) => (
        <span className="flex items-center gap-3">
          <Avatar name={personName(r.trainer)} color={r.trainer.avatarColor} size="sm" />
          <span>
            <span className="block">{personName(r.trainer)}</span>
            <span className="block text-xs font-normal text-ink-500" dir="ltr">
              {r.trainer.email}
            </span>
          </span>
        </span>
      ),
    },
    { key: "type", header: tc("labels.type"), cell: (r) => <Badge tone={r.trainer.type === "internal" ? "brand" : "violet"}>{te("trainerType", r.trainer.type)}</Badge>, sortValue: (r) => r.trainer.type },
    { key: "spec", header: t("trainers.specialties"), cell: specialties },
    { key: "sites", header: tc("labels.sites"), cell: (r) => <span className="flex gap-1">{r.trainer.siteIds.map((s) => <SiteChip key={s} siteId={s} compact />)}</span> },
    { key: "month", header: t("trainers.monthHours"), align: "end", sortValue: (r) => r.monthHours, cell: (r) => <span className="tabular">{f.hours(r.monthHours)}</span> },
    { key: "week", header: t("trainers.weekLoad"), sortValue: (r) => r.weekHours / Math.max(1, r.trainer.maxHoursPerWeek), cell: load },
    { key: "rating", header: t("trainers.rating"), align: "end", sortValue: (r) => r.rating ?? 0, cell: rating },
  ];

  const usedSpecialties = [...new Set(trainers.flatMap((tr) => tr.specialtyCategoryIds))].map((id) => db.categories[id]).filter((c) => !!c);

  return (
    <>
      <PageHeader title={t("trainers.title")} subtitle={t("trainers.subtitle", { n: trainers.length })} />
      <Toolbar>
        <SearchInput value={q} onChange={setQ} className="sm:max-w-xs sm:flex-1" />
        <FilterChips
          value={type}
          onChange={setType}
          options={[
            { value: "all", label: tc("labels.all"), count: rows.length },
            { value: "internal", label: te("trainerType", "internal"), count: rows.filter((r) => r.trainer.type === "internal").length },
            { value: "external", label: te("trainerType", "external"), count: rows.filter((r) => r.trainer.type === "external").length },
          ]}
        />
      </Toolbar>
      <FilterChips
        className="mb-4"
        value={specialty}
        onChange={setSpecialty}
        options={[{ value: "all", label: t("trainers.allSpecialties") }, ...usedSpecialties.map((c) => ({ value: c.id, label: l(c.name) }))]}
      />
      {trainers.length === 0 ? (
        <EmptyState icon={<UserCog />} title={t("trainers.empty")} />
      ) : (
        <DataTable
          rows={filtered}
          columns={columns}
          rowKey={(r) => r.trainer.id}
          rowHref={(r) => href.trainer(r.trainer.id)}
          initialSort={{ key: "name", dir: "asc" }}
          card={(r) => (
            <div className="flex items-start gap-3">
              <Avatar name={personName(r.trainer)} color={r.trainer.avatarColor} />
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-semibold text-ink-900">{personName(r.trainer)}</p>
                  {rating(r)}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <Badge tone={r.trainer.type === "internal" ? "brand" : "violet"}>{te("trainerType", r.trainer.type)}</Badge>
                  {r.trainer.siteIds.map((s) => (
                    <SiteChip key={s} siteId={s} compact />
                  ))}
                </div>
                <div className="mt-2">{specialties(r)}</div>
                <div className="mt-2 flex items-center justify-between gap-2 text-xs text-ink-500">
                  <span>
                    {t("trainers.monthHours")} · <b className="text-ink-800 tabular">{f.hours(r.monthHours)}</b>
                  </span>
                  {load(r)}
                </div>
              </div>
            </div>
          )}
        />
      )}
    </>
  );
}
