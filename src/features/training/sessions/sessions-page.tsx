"use client";

import { AlertTriangle, Plus, Presentation, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Select } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { FilterChips, SearchInput, Toolbar } from "@/components/common/controls";
import { EmptyState, NoResults, PageHeader, Section } from "@/components/common/page";
import { useUser } from "@/data/auth";
import { useScopedList } from "@/data/scoped";
import { useDB } from "@/data/store";
import { can } from "@/domain/permissions";
import { seatsTaken } from "@/domain/rules/training";
import type { Modality, SessionStatus } from "@/domain/types";
import { today } from "@/lib/clock";
import { addDays, startOfWeek } from "@/lib/dates";
import { useEnum, useL, useTranslations } from "@/lib/i18n";
import { matches } from "@/lib/utils";
import { useConflicts } from "../shared/conflicts";
import { effectiveStatus, href, LOW_FILL, personName, sessionGroup, type SessionGroup } from "../shared/lib";
import { SessionCard } from "../shared/ui";

type Quick = "all" | "today" | "week" | "alerts";
const GROUP_ORDER: SessionGroup[] = ["ongoing", "open", "upcoming", "done", "cancelled"];
const STATUSES: SessionStatus[] = ["draft", "planned", "open", "full", "ongoing", "completed", "closed", "cancelled"];

export function SessionsPage() {
  const t = useTranslations("training");
  const tc = useTranslations("common");
  const te = useEnum();
  const l = useL();
  const db = useDB();
  const user = useUser();
  const sessions = useScopedList("sessions", "session.read");
  const enrollments = useScopedList("enrollments", "session.read");
  const slots = useScopedList("slots", "session.read");
  const { bySlot } = useConflicts();
  const [q, setQ] = useState("");
  const [quick, setQuick] = useState<Quick>("all");
  const [filters, setFilters] = useState({ course: "", trainer: "", modality: "", status: "" });
  const [filterOpen, setFilterOpen] = useState(false);
  const day = today();

  const rows = useMemo(() => {
    const weekStart = startOfWeek(day);
    const weekEnd = addDays(weekStart, 6);
    const slotsBySession = new Map<string, typeof slots>();
    for (const s of slots) {
      const list = slotsBySession.get(s.sessionId);
      if (list) list.push(s);
      else slotsBySession.set(s.sessionId, [s]);
    }
    return sessions
      .map((s) => {
        const status = effectiveStatus(s, day);
        const own = (slotsBySession.get(s.id) ?? []).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
        const taken = seatsTaken(enrollments, s.id);
        const next = own.find((x) => x.status !== "cancelled" && x.status !== "done" && x.date >= day);
        const conflict = own.some((x) => (bySlot.get(x.id) ?? []).some((c) => c.severity === "error"));
        const lowFill = (status === "open" || status === "planned") && s.startDate <= addDays(day, 21) && (taken < s.minParticipants || taken / Math.max(1, s.capacity) < LOW_FILL);
        return { s, status, taken, next, conflict, lowFill, today: own.some((x) => x.date === day && x.status !== "cancelled"), week: own.some((x) => x.date >= weekStart && x.date <= weekEnd && x.status !== "cancelled") };
      })
      .sort((a, b) => a.s.startDate.localeCompare(b.s.startDate));
  }, [sessions, slots, enrollments, bySlot, day]);

  const filtered = rows.filter((r) => {
    const course = db.courses[r.s.courseId];
    if (q && !matches(q, r.s.code, course?.title.fr, course?.title.en, course?.title.ar, course?.code)) return false;
    if (filters.course && r.s.courseId !== filters.course) return false;
    if (filters.trainer && r.s.leadTrainerId !== filters.trainer && !r.s.coTrainerIds.includes(filters.trainer)) return false;
    if (filters.modality && r.s.modality !== filters.modality) return false;
    if (filters.status && r.status !== filters.status) return false;
    if (quick === "today") return r.today;
    if (quick === "week") return r.week;
    if (quick === "alerts") return r.conflict || r.lowFill;
    return true;
  });

  const courseOptions = useMemo(() => [...new Set(sessions.map((s) => s.courseId))].map((id) => db.courses[id]).filter((c) => !!c), [sessions, db.courses]);
  const trainerOptions = useMemo(() => [...new Set(sessions.map((s) => s.leadTrainerId))].map((id) => db.trainers[id]).filter((x) => !!x), [sessions, db.trainers]);
  const activeFilters = Object.values(filters).filter(Boolean).length;
  const canCreate = can(user, "session.manage");

  const filterFields = (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <Field label={t("sessions.filter.course")}>
        <Select value={filters.course} onChange={(e) => setFilters((f) => ({ ...f, course: e.target.value }))}>
          <option value="">{tc("labels.all")}</option>
          {courseOptions.map((c) => (
            <option key={c.id} value={c.id}>
              {c.code} · {l(c.title)}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={t("sessions.filter.trainer")}>
        <Select value={filters.trainer} onChange={(e) => setFilters((f) => ({ ...f, trainer: e.target.value }))}>
          <option value="">{tc("labels.all")}</option>
          {trainerOptions.map((tr) => (
            <option key={tr.id} value={tr.id}>
              {personName(tr)}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={t("sessions.filter.modality")}>
        <Select value={filters.modality} onChange={(e) => setFilters((f) => ({ ...f, modality: e.target.value }))}>
          <option value="">{tc("labels.all")}</option>
          {(["presentiel", "distanciel", "hybride"] as Modality[]).map((m) => (
            <option key={m} value={m}>
              {te("modality", m)}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={tc("labels.status")}>
        <Select value={filters.status} onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value }))}>
          <option value="">{tc("labels.all")}</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {te("sessionStatus", s)}
            </option>
          ))}
        </Select>
      </Field>
    </div>
  );

  return (
    <>
      <PageHeader
        title={t("sessions.title")}
        subtitle={t("sessions.subtitle", { n: sessions.length })}
        actions={
          canCreate && (
            <Button asChild className="hidden sm:inline-flex">
              <Link href={href.newSession()}>
                <Plus />
                {t("sessions.new")}
              </Link>
            </Button>
          )
        }
      />
      <Toolbar>
        <SearchInput value={q} onChange={setQ} placeholder={t("sessions.search")} className="sm:max-w-xs sm:flex-1" />
        <FilterChips<Quick>
          className="sm:flex-1"
          value={quick}
          onChange={setQuick}
          options={[
            { value: "all", label: tc("labels.all"), count: rows.length },
            { value: "today", label: tc("labels.today"), count: rows.filter((r) => r.today).length },
            { value: "week", label: tc("labels.thisWeek"), count: rows.filter((r) => r.week).length },
            { value: "alerts", label: t("sessions.alerts"), count: rows.filter((r) => r.conflict || r.lowFill).length },
          ]}
        />
        <Button variant="secondary" className="lg:hidden" onClick={() => setFilterOpen(true)}>
          <SlidersHorizontal />
          {tc("actions.filters")}
          {activeFilters > 0 && <Badge tone="brand">{activeFilters}</Badge>}
        </Button>
      </Toolbar>
      <div className="mb-5 hidden lg:block">{filterFields}</div>
      <Sheet
        open={filterOpen}
        onOpenChange={setFilterOpen}
        title={tc("actions.filters")}
        footer={
          <>
            <Button variant="secondary" onClick={() => setFilters({ course: "", trainer: "", modality: "", status: "" })}>
              {tc("actions.reset")}
            </Button>
            <Button onClick={() => setFilterOpen(false)}>{tc("actions.apply")}</Button>
          </>
        }
      >
        {filterFields}
      </Sheet>

      {sessions.length === 0 ? (
        <EmptyState icon={<Presentation />} title={t("sessions.emptyTitle")} body={t("sessions.emptyBody")} />
      ) : filtered.length === 0 ? (
        <NoResults />
      ) : (
        GROUP_ORDER.map((g) => {
          const list = filtered.filter((r) => sessionGroup(r.status) === g);
          if (list.length === 0) return null;
          const ordered = g === "done" || g === "cancelled" ? [...list].reverse() : list;
          return (
            <Section key={g} title={<span className="flex items-center gap-2">{t(`sessions.group.${g}`)} <Badge>{list.length}</Badge></span>}>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {ordered.map((r) => (
                  <SessionCard
                    key={r.s.id}
                    session={r.s}
                    status={r.status}
                    taken={r.taken}
                    nextSlot={r.next}
                    alert={
                      <>
                        {r.conflict && (
                          <Badge tone="danger">
                            <AlertTriangle className="size-3" />
                            {t("sessions.conflictBadge")}
                          </Badge>
                        )}
                        {r.lowFill && <Badge tone="warning">{t("sessions.lowFill")}</Badge>}
                      </>
                    }
                  />
                ))}
              </div>
            </Section>
          );
        })
      )}
      {canCreate && (
        <Link
          href={href.newSession()}
          aria-label={t("sessions.new")}
          className="fixed bottom-24 end-4 z-30 flex size-14 items-center justify-center rounded-2xl bg-brand-600 text-white shadow-float transition active:scale-95 sm:hidden"
        >
          <Plus className="size-6" />
        </Link>
      )}
    </>
  );
}
