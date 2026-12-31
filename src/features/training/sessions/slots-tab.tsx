"use client";

import { AlertOctagon, BookOpen, CalendarX2, MapPin, MoreVertical, PencilLine, TriangleAlert, UserCog, XCircle } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Avatar, Menu, MenuContent, MenuItem, MenuTrigger } from "@/components/ui/primitives";
import { EmptyState } from "@/components/common/page";
import { StatusBadge } from "@/components/common/status";
import { useUser } from "@/data/auth";
import { useDB } from "@/data/store";
import { can } from "@/domain/permissions";
import { isOverridden } from "@/domain/rules/conflicts";
import type { Session, SessionSlot } from "@/domain/types";
import { today } from "@/lib/clock";
import { useFmt, useL, useTranslations } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { ConflictCard, useConflicts } from "../shared/conflicts";
import { personName } from "../shared/lib";
import { SlotCancelSheet, SlotEditSheet } from "../shared/slot-sheets";
import type { SessionData } from "./session-data";

export function SlotsTab({ session, data }: { session: Session; data: SessionData }) {
  const t = useTranslations("training");
  const db = useDB();
  const user = useUser();
  const f = useFmt();
  const l = useL();
  const { bySlot } = useConflicts();
  const [editing, setEditing] = useState<{ slot: SessionSlot; suggest: boolean } | null>(null);
  const [cancelling, setCancelling] = useState<SessionSlot | null>(null);
  const day = today();
  const manage = can(user, "slot.manage", session.siteId) && session.status !== "closed" && session.status !== "cancelled";
  const seated = data.seated.length;

  if (data.slots.length === 0) return <EmptyState icon={<CalendarX2 />} title={t("slots.empty")} />;

  return (
    <ol className="relative flex flex-col gap-3">
      <span className="absolute inset-y-2 start-[27px] w-0.5 bg-ink-100" aria-hidden />
      {data.slots.map((s, i) => {
        const conflicts = bySlot.get(s.id) ?? [];
        const isToday = s.date === day;
        const past = s.date < day;
        const present = data.attendance.filter((a) => a.slotId === s.id && (a.status === "present" || a.status === "late")).length;
        const marked = data.attendance.filter((a) => a.slotId === s.id).length;
        const editable = manage && (s.status === "scheduled" || s.status === "in_progress");
        return (
          <li key={s.id} className="relative flex gap-3 animate-fade-in">
            <div
              className={cn(
                "z-10 flex size-14 shrink-0 flex-col items-center justify-center rounded-2xl text-center ring-4 ring-sand-100",
                s.status === "cancelled" ? "bg-ink-100 text-ink-400" : s.status === "done" ? "bg-emerald-500 text-white" : isToday ? "bg-accent-500 text-white" : "bg-white text-ink-800 shadow-card",
              )}
            >
              <span className="text-[10px] uppercase opacity-80">{f.weekdayShort(s.date)}</span>
              <span className="text-lg font-bold leading-none tabular">{s.date.slice(8, 10)}</span>
            </div>
            <div className={cn("min-w-0 flex-1 rounded-2xl bg-white p-3.5 shadow-card ring-1 ring-ink-100", isToday && "ring-2 ring-accent-300", s.status === "cancelled" && "opacity-70")}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-ink-400">
                    {t("slots.number", { n: i + 1 })} · <bdi>{f.dateShort(s.date)} · {s.start}–{s.end}</bdi>
                    {isToday && <span className="ms-2 rounded-full bg-accent-50 px-1.5 text-accent-700">{t("slots.today")}</span>}
                  </p>
                  <p className={cn("mt-0.5 font-semibold text-ink-900", s.status === "cancelled" && "line-through")}>{l(s.topic)}</p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {conflicts.some((c) => c.severity === "error") ? <AlertOctagon className="size-4 text-rose-600" /> : conflicts.length ? <TriangleAlert className="size-4 text-amber-500" /> : null}
                  <StatusBadge group="slotStatus" value={s.status} />
                  {editable && (
                    <Menu>
                      <MenuTrigger asChild>
                        <Button variant="ghost" size="icon-sm" aria-label={t("slots.actions")}>
                          <MoreVertical />
                        </Button>
                      </MenuTrigger>
                      <MenuContent>
                        <MenuItem onSelect={() => setEditing({ slot: s, suggest: true })}>
                          <PencilLine />
                          {t("slot.reschedule")}
                        </MenuItem>
                        <MenuItem onSelect={() => setEditing({ slot: s, suggest: false })}>
                          <UserCog />
                          {t("slot.changeTrainerRoom")}
                        </MenuItem>
                        <MenuItem onSelect={() => setCancelling(s)} className="text-rose-700">
                          <XCircle />
                          {t("slot.cancelAction")}
                        </MenuItem>
                      </MenuContent>
                    </Menu>
                  )}
                </div>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-600">
                <span className="inline-flex items-center gap-1.5">
                  <Avatar name={personName(db.trainers[s.trainerId])} color={db.trainers[s.trainerId]?.avatarColor} size="xs" />
                  {personName(db.trainers[s.trainerId])}
                </span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="size-3 text-ink-400" />
                  {s.roomId ? l(db.rooms[s.roomId]?.name) : "—"}
                </span>
                {s.lessonIds.length > 0 && (
                  <span className="inline-flex items-center gap-1">
                    <BookOpen className="size-3 text-ink-400" />
                    {t("slots.lessons", { n: s.lessonIds.length })}
                  </span>
                )}
                {(s.status === "done" || s.status === "in_progress" || (past && marked > 0)) && (
                  <span className={cn("rounded-full px-2 py-0.5 font-semibold", present / Math.max(1, seated) < 0.8 ? "bg-amber-50 text-amber-800" : "bg-emerald-50 text-emerald-700")}>
                    {t("slots.presentOf", { present, total: seated })}
                  </span>
                )}
                {past && s.status === "scheduled" && <span className="rounded-full bg-rose-50 px-2 py-0.5 font-semibold text-rose-700">{t("slots.notClosed")}</span>}
              </div>
              {s.cancelReason && <p className="mt-2 rounded-lg bg-ink-50 px-2 py-1 text-xs text-ink-600">{s.cancelReason}</p>}
              {s.notes && <p className="mt-2 rounded-lg bg-sand-100 px-2 py-1 text-xs text-ink-700" dir="auto">{s.notes}</p>}
              {conflicts.length > 0 && (
                <div className="mt-3 flex flex-col gap-2">
                  {conflicts.map((c) => (
                    <ConflictCard key={c.key} conflict={c} overridden={isOverridden(c, db.slots)} className="shadow-none ring-ink-100" />
                  ))}
                </div>
              )}
            </div>
          </li>
        );
      })}
      {editing && (
        <SlotEditSheet
          key={`${editing.slot.id}-${editing.suggest}`}
          slot={editing.slot}
          open
          onOpenChange={(o) => !o && setEditing(null)}
          initial={editing.suggest ? (bySlot.get(editing.slot.id) ?? []).find((c) => c.suggestion?.slotId === editing.slot.id)?.suggestion : undefined}
        />
      )}
      {cancelling && <SlotCancelSheet slot={cancelling} open onOpenChange={(o) => !o && setCancelling(null)} />}
    </ol>
  );
}
