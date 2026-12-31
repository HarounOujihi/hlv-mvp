"use client";

import { AlertOctagon, CalendarDays, ChevronLeft, ChevronRight, ClipboardCheck, ExternalLink, MapPin, PencilLine, TriangleAlert, XCircle } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo, useState, type CSSProperties } from "react";
import { Button } from "@/components/ui/button";
import { Avatar, Segmented } from "@/components/ui/primitives";
import { Sheet, useIsDesktop } from "@/components/ui/sheet";
import { EmptyState, InfoList, InfoRow, PageHeader } from "@/components/common/page";
import { SiteChip, StatusBadge } from "@/components/common/status";
import { useUser } from "@/data/auth";
import { useScopedList } from "@/data/scoped";
import { useDB } from "@/data/store";
import { can } from "@/domain/permissions";
import type { Conflict } from "@/domain/rules/conflicts";
import type { Id, ISODate, SessionSlot } from "@/domain/types";
import { today } from "@/lib/clock";
import { addDays, startOfWeek } from "@/lib/dates";
import { useFmt, useL, useTranslations } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { ConflictCard, useConflicts } from "../shared/conflicts";
import { categoryColor, href, personName } from "../shared/lib";
import { SlotCancelSheet, SlotEditSheet } from "../shared/slot-sheets";

type View = "day" | "week";
type Axis = "room" | "trainer" | "site";

const HATCH: CSSProperties = { backgroundImage: "repeating-linear-gradient(135deg, rgb(0 0 0 / 0.06) 0 6px, transparent 6px 12px)" };

export function PlanningPage() {
  const t = useTranslations("training");
  const params = useSearchParams();
  const desktop = useIsDesktop();
  const [date, setDate] = useState<ISODate>(() => params.get("date") ?? today());
  const [view, setView] = useState<View | null>(null);
  const [axis, setAxis] = useState<Axis>("room");
  const [selected, setSelected] = useState<Id | null>(null);
  const effectiveView: View = view ?? (desktop ? "week" : "day");
  const slots = useScopedList("slots", "session.read");
  const { bySlot } = useConflicts();
  const monday = startOfWeek(date);
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(monday, i)), [monday]);

  const byDay = useMemo(() => {
    const m = new Map<ISODate, SessionSlot[]>();
    for (const s of slots) {
      if (s.date < monday || s.date > addDays(monday, 6)) continue;
      const list = m.get(s.date);
      if (list) list.push(s);
      else m.set(s.date, [s]);
    }
    for (const list of m.values()) list.sort((a, b) => a.start.localeCompare(b.start));
    return m;
  }, [slots, monday]);

  const selectedSlot = selected ? slots.find((s) => s.id === selected) : undefined;
  const shift = (n: number) => setDate((d) => addDays(d, n));

  return (
    <>
      <PageHeader
        title={t("planning.title")}
        subtitle={t("planning.subtitle")}
        actions={
          <Segmented<View>
            value={effectiveView}
            onChange={setView}
            options={[
              { value: "day", label: t("planning.day") },
              { value: "week", label: t("planning.week") },
            ]}
          />
        }
      />
      <WeekNav date={date} monday={monday} onShift={(n) => shift(effectiveView === "day" ? n : n * 7)} onToday={() => setDate(today())} view={effectiveView} />
      <DayStrip days={days} selected={date} onSelect={setDate} counts={byDay} />

      {effectiveView === "day" ? (
        <DayAgenda slots={byDay.get(date) ?? []} conflicts={bySlot} onOpen={setSelected} />
      ) : desktop ? (
        <>
          <div className="mb-3 flex items-center justify-end">
            <Segmented<Axis>
              size="sm"
              value={axis}
              onChange={setAxis}
              options={[
                { value: "room", label: t("planning.axis.room") },
                { value: "trainer", label: t("planning.axis.trainer") },
                { value: "site", label: t("planning.axis.site") },
              ]}
            />
          </div>
          <ResourceWeek days={days} byDay={byDay} axis={axis} conflicts={bySlot} onOpen={setSelected} />
        </>
      ) : (
        <CompactWeek days={days} byDay={byDay} conflicts={bySlot} onOpen={setSelected} onPickDay={(d) => { setDate(d); setView("day"); }} />
      )}
      <Legend />
      {selectedSlot && <SlotDetailSheet slot={selectedSlot} conflicts={bySlot.get(selectedSlot.id) ?? []} onClose={() => setSelected(null)} />}
    </>
  );
}

function WeekNav({ date, monday, onShift, onToday, view }: { date: ISODate; monday: ISODate; onShift: (n: number) => void; onToday: () => void; view: View }) {
  const t = useTranslations("training");
  const f = useFmt();
  return (
    <div className="mb-3 flex items-center justify-between gap-2">
      <div className="flex items-center gap-1">
        <Button variant="secondary" size="icon" onClick={() => onShift(-1)} aria-label={t("planning.previous")}>
          <ChevronLeft className="rtl:-scale-x-100" />
        </Button>
        <Button variant="secondary" size="icon" onClick={() => onShift(1)} aria-label={t("planning.next")}>
          <ChevronRight className="rtl:-scale-x-100" />
        </Button>
        <Button variant="ghost" size="sm" onClick={onToday}>
          {t("planning.today")}
        </Button>
      </div>
      <p className="truncate text-sm font-semibold text-ink-800">
        {view === "day" ? f.dateLong(date) : <bdi>{t("planning.weekOf", { date: f.dateShort(monday) })}</bdi>}
      </p>
    </div>
  );
}

function DayStrip({ days, selected, onSelect, counts }: { days: ISODate[]; selected: ISODate; onSelect: (d: ISODate) => void; counts: Map<ISODate, SessionSlot[]> }) {
  const f = useFmt();
  const now = today();
  return (
    <div className="scrollbar-none -mx-4 mb-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      {days.map((d) => {
        const n = (counts.get(d) ?? []).filter((s) => s.status !== "cancelled").length;
        const active = d === selected;
        return (
          <button
            key={d}
            type="button"
            onClick={() => onSelect(d)}
            className={cn(
              "flex min-h-16 min-w-14 flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl px-2 py-2 text-xs transition-all",
              active ? "bg-ink-900 text-white shadow-float" : "bg-white text-ink-600 ring-1 ring-ink-100 hover:bg-ink-50",
              d === now && !active && "ring-2 ring-brand-400",
            )}
          >
            <span className="uppercase opacity-70">{f.weekdayShort(d)}</span>
            <span className="text-lg font-bold tabular">{d.slice(8, 10)}</span>
            <span className={cn("h-1.5 rounded-full", n ? (active ? "w-4 bg-brand-300" : "w-4 bg-brand-500") : "w-1.5 bg-transparent")} />
          </button>
        );
      })}
    </div>
  );
}

function useSlotInfo() {
  const db = useDB();
  const l = useL();
  return (s: SessionSlot) => {
    const session = db.sessions[s.sessionId];
    const course = session ? db.courses[session.courseId] : undefined;
    const category = course ? db.categories[course.categoryId] : undefined;
    return {
      session,
      course,
      color: categoryColor(category),
      title: l(course?.title),
      code: course?.code ?? "",
      room: s.roomId ? l(db.rooms[s.roomId]?.name) : "",
      trainer: db.trainers[s.trainerId],
    };
  };
}

function DayAgenda({ slots, conflicts, onOpen }: { slots: SessionSlot[]; conflicts: Map<Id, Conflict[]>; onOpen: (id: Id) => void }) {
  const t = useTranslations("training");
  const info = useSlotInfo();
  if (slots.length === 0) return <EmptyState icon={<CalendarDays />} title={t("planning.emptyDay")} body={t("planning.emptyDayBody")} />;
  return (
    <ol className="grid gap-2.5 lg:grid-cols-2">
      {slots.map((s) => {
        const i = info(s);
        const c = conflicts.get(s.id) ?? [];
        const hasError = c.some((x) => x.severity === "error");
        const cancelled = s.status === "cancelled";
        return (
          <li key={s.id} className="animate-fade-in">
            <button
              type="button"
              onClick={() => onOpen(s.id)}
              style={cancelled ? HATCH : undefined}
              className={cn(
                "flex w-full items-stretch gap-3 rounded-2xl bg-white p-3 text-start shadow-card ring-1 transition active:scale-[0.99]",
                hasError ? "ring-2 ring-rose-500" : c.length ? "ring-2 ring-amber-400" : "ring-ink-100",
                cancelled && "opacity-70",
              )}
            >
              <span className="w-1.5 shrink-0 rounded-full" style={{ background: i.color }} />
              <span className="flex w-14 shrink-0 flex-col text-sm tabular" dir="ltr">
                <span className="font-bold text-ink-900">{s.start}</span>
                <span className="text-ink-400">{s.end}</span>
              </span>
              <span className="min-w-0 flex-1">
                <span className={cn("line-clamp-1 font-semibold text-ink-900", cancelled && "line-through")}>{i.title}</span>
                <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-500">
                  <span className="font-mono" dir="ltr">
                    {i.code}
                  </span>
                  {i.room && (
                    <span className="inline-flex items-center gap-0.5">
                      <MapPin className="size-3" />
                      {i.room}
                    </span>
                  )}
                  <SiteChip siteId={s.siteId} compact />
                </span>
                <span className="mt-1.5 flex items-center gap-2">
                  {i.trainer && <Avatar name={personName(i.trainer)} color={i.trainer.avatarColor} size="xs" />}
                  <span className="truncate text-xs text-ink-600">{personName(i.trainer)}</span>
                  <StatusBadge group="slotStatus" value={s.status} className="ms-auto" />
                </span>
              </span>
              {c.length > 0 && (hasError ? <AlertOctagon className="size-5 shrink-0 text-rose-600" /> : <TriangleAlert className="size-5 shrink-0 text-amber-500" />)}
            </button>
          </li>
        );
      })}
    </ol>
  );
}

function SlotChip({ slot, conflicts, onOpen, showTrainer }: { slot: SessionSlot; conflicts: Conflict[]; onOpen: (id: Id) => void; showTrainer?: boolean }) {
  const info = useSlotInfo();
  const i = info(slot);
  const hasError = conflicts.some((x) => x.severity === "error");
  const cancelled = slot.status === "cancelled";
  return (
    <button
      type="button"
      onClick={() => onOpen(slot.id)}
      title={i.title}
      style={{ borderInlineStartColor: i.color, ...(cancelled ? HATCH : {}) }}
      className={cn(
        "w-full rounded-lg border-s-4 bg-white px-1.5 py-1 text-start text-[11px] leading-tight shadow-soft ring-1 transition hover:shadow-card",
        hasError ? "ring-2 ring-rose-500" : conflicts.length ? "ring-2 ring-amber-400" : "ring-ink-100",
        cancelled && "opacity-60",
      )}
    >
      <span className="block font-semibold tabular text-ink-900" dir="ltr">
        {slot.start}–{slot.end}
      </span>
      <span className={cn("block truncate font-mono text-ink-600", cancelled && "line-through")} dir="ltr">
        {i.code}
      </span>
      {showTrainer && <span className="block truncate text-ink-500">{personName(i.trainer)}</span>}
    </button>
  );
}

function CompactWeek({ days, byDay, conflicts, onOpen, onPickDay }: { days: ISODate[]; byDay: Map<ISODate, SessionSlot[]>; conflicts: Map<Id, Conflict[]>; onOpen: (id: Id) => void; onPickDay: (d: ISODate) => void }) {
  const f = useFmt();
  const now = today();
  return (
    <div className="grid grid-cols-7 gap-1">
      {days.map((d) => (
        <div key={d} className={cn("flex min-h-40 flex-col gap-1 rounded-xl p-1", d === now ? "bg-brand-50" : "bg-white/60")}>
          <button type="button" onClick={() => onPickDay(d)} className="flex flex-col items-center py-1 text-[10px] uppercase text-ink-500">
            {f.weekdayShort(d)}
            <span className="text-sm font-bold text-ink-900 tabular">{d.slice(8, 10)}</span>
          </button>
          {(byDay.get(d) ?? []).map((s) => (
            <SlotChip key={s.id} slot={s} conflicts={conflicts.get(s.id) ?? []} onOpen={onOpen} />
          ))}
        </div>
      ))}
    </div>
  );
}

function ResourceWeek({ days, byDay, axis, conflicts, onOpen }: { days: ISODate[]; byDay: Map<ISODate, SessionSlot[]>; axis: Axis; conflicts: Map<Id, Conflict[]>; onOpen: (id: Id) => void }) {
  const t = useTranslations("training");
  const db = useDB();
  const l = useL();
  const f = useFmt();
  const now = today();
  const week = days.flatMap((d) => byDay.get(d) ?? []);
  const keyOf = (s: SessionSlot) => (axis === "room" ? (s.roomId ?? "—") : axis === "trainer" ? s.trainerId : s.siteId);
  const resources = [...new Set(week.map(keyOf))]
    .map((id) => {
      const room = axis === "room" ? db.rooms[id] : undefined;
      return {
        id,
        label: axis === "room" ? l(room?.name) || t("planning.noRoom") : axis === "trainer" ? personName(db.trainers[id]) : l(db.sites[id]?.name),
        sub: room ? (room.siteId ? db.sites[room.siteId]?.code : t("planning.virtual")) : undefined,
        color: axis === "trainer" ? db.trainers[id]?.avatarColor : axis === "site" ? db.sites[id]?.color : undefined,
      };
    })
    .sort((a, b) => a.label.localeCompare(b.label));
  if (resources.length === 0) return <EmptyState icon={<CalendarDays />} title={t("planning.emptyWeek")} />;
  return (
    <div className="overflow-x-auto rounded-2xl bg-white shadow-card ring-1 ring-ink-100">
      <table className="w-full min-w-[960px] table-fixed border-collapse text-sm">
        <thead>
          <tr className="bg-ink-50/70 text-xs text-ink-500">
            <th className="w-44 px-3 py-2 text-start font-semibold">{t(`planning.axis.${axis}`)}</th>
            {days.map((d) => (
              <th key={d} className={cn("px-2 py-2 text-center font-semibold", d === now && "bg-brand-50 text-brand-700")}>
                <span className="uppercase">{f.weekdayShort(d)}</span> <span className="tabular">{d.slice(8, 10)}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-ink-100">
          {resources.map((r) => (
            <tr key={r.id}>
              <th scope="row" className="px-3 py-2 text-start align-top font-medium text-ink-800">
                <span className="flex items-center gap-2">
                  {r.color && <span className="size-2.5 shrink-0 rounded-full" style={{ background: r.color }} />}
                  <span className="truncate">{r.label}</span>
                </span>
                {r.sub && <span className="text-xs font-normal text-ink-400">{r.sub}</span>}
              </th>
              {days.map((d) => (
                <td key={d} className={cn("px-1 py-1.5 align-top", d === now && "bg-brand-50/40")}>
                  <div className="flex flex-col gap-1">
                    {(byDay.get(d) ?? [])
                      .filter((s) => keyOf(s) === r.id)
                      .map((s) => (
                        <SlotChip key={s.id} slot={s} conflicts={conflicts.get(s.id) ?? []} onOpen={onOpen} showTrainer={axis !== "trainer"} />
                      ))}
                  </div>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Legend() {
  const t = useTranslations("training");
  return (
    <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-ink-500">
      <span className="inline-flex items-center gap-1.5">
        <span className="size-3 rounded ring-2 ring-rose-500" />
        {t("planning.legend.error")}
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="size-3 rounded ring-2 ring-amber-400" />
        {t("planning.legend.warning")}
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="size-3 rounded bg-white ring-1 ring-ink-200" style={HATCH} />
        {t("planning.legend.cancelled")}
      </span>
      <span>{t("planning.legend.category")}</span>
    </div>
  );
}

function SlotDetailSheet({ slot, conflicts, onClose }: { slot: SessionSlot; conflicts: Conflict[]; onClose: () => void }) {
  const t = useTranslations("training");
  const tc = useTranslations("common");
  const db = useDB();
  const user = useUser();
  const f = useFmt();
  const l = useL();
  const [mode, setMode] = useState<"view" | "edit" | "cancel">("view");
  const session = db.sessions[slot.sessionId];
  const course = session ? db.courses[session.courseId] : undefined;
  const trainer = db.trainers[slot.trainerId];
  const present = Object.values(db.attendance).filter((a) => a.slotId === slot.id && (a.status === "present" || a.status === "late")).length;
  const canManage = can(user, "slot.manage", slot.siteId);
  const editable = canManage && (slot.status === "scheduled" || slot.status === "in_progress");

  return (
    <>
      <Sheet
        open={mode === "view"}
        onOpenChange={(o) => !o && onClose()}
        title={l(course?.title)}
        description={session?.code}
        side="end"
        footer={
          <>
            <Button asChild variant="secondary">
              <Link href={href.session(slot.sessionId)}>
                <ExternalLink />
                {t("planning.openSession")}
              </Link>
            </Button>
            <Button asChild variant="soft">
              <Link href={href.session(slot.sessionId, "attendance")}>
                <ClipboardCheck />
                {t("planning.attendance")}
              </Link>
            </Button>
          </>
        }
      >
        <InfoList>
          <InfoRow label={tc("labels.date")}>{f.dateLong(slot.date)}</InfoRow>
          <InfoRow label={tc("labels.time")}>
            <bdi>
              {slot.start}–{slot.end}
            </bdi>
          </InfoRow>
          <InfoRow label={tc("labels.site")}>
            <SiteChip siteId={slot.siteId} />
          </InfoRow>
          <InfoRow label={t("slot.room")}>{slot.roomId ? l(db.rooms[slot.roomId]?.name) : "—"}</InfoRow>
          <InfoRow label={t("slot.trainer")}>{personName(trainer)}</InfoRow>
          <InfoRow label={tc("labels.status")}>
            <StatusBadge group="slotStatus" value={slot.status} />
          </InfoRow>
          <InfoRow label={t("slot.topic")}>{l(slot.topic) || "—"}</InfoRow>
          {slot.status === "done" && <InfoRow label={t("slot.presentCount")}>{present}</InfoRow>}
          {slot.cancelReason && <InfoRow label={tc("labels.reason")}>{slot.cancelReason}</InfoRow>}
        </InfoList>
        {conflicts.length > 0 && (
          <div className="mt-4 flex flex-col gap-2">
            {conflicts.map((c) => (
              <ConflictCard key={c.key} conflict={c} overridden={c.severity === "warning" && !!slot.conflictOverrides?.includes(c.key)} />
            ))}
          </div>
        )}
        {editable && (
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Button variant="secondary" onClick={() => setMode("edit")}>
              <PencilLine />
              {t("slot.reschedule")}
            </Button>
            <Button variant="danger-soft" onClick={() => setMode("cancel")}>
              <XCircle />
              {t("slot.cancelAction")}
            </Button>
          </div>
        )}
      </Sheet>
      {mode === "edit" && (
        <SlotEditSheet
          slot={slot}
          open
          onOpenChange={(o) => !o && setMode("view")}
          initial={conflicts.find((c) => c.suggestion?.slotId === slot.id)?.suggestion}
        />
      )}
      <SlotCancelSheet slot={slot} open={mode === "cancel"} onOpenChange={(o) => !o && setMode("view")} />
    </>
  );
}
