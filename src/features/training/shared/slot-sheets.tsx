"use client";

import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { ConfirmSheet } from "@/components/common/controls";
import { useUser } from "@/data/auth";
import { useDB } from "@/data/store";
import { contextFromDB, detectConflicts } from "@/domain/rules/conflicts";
import type { SessionSlot } from "@/domain/types";
import { nowTime, today } from "@/lib/clock";
import { minutesOf } from "@/lib/dates";
import { useFmt, useL, useTranslations } from "@/lib/i18n";
import { cancelSlot, updateSlot, type SlotPatch } from "./actions";
import { ConflictChecklist, conflictsCleared, useConflictText } from "./conflicts";
import { personName } from "./lib";

/** Reschedule / change trainer or room with a live conflict re-check (plans/06 §B3, §C2). */
export function SlotEditSheet({ slot, open, onOpenChange, initial }: { slot: SessionSlot; open: boolean; onOpenChange: (o: boolean) => void; initial?: SlotPatch }) {
  const t = useTranslations("training");
  const tc = useTranslations("common");
  const db = useDB();
  const user = useUser();
  const l = useL();
  const text = useConflictText();
  const [form, setForm] = useState(() => ({
    date: initial?.date ?? slot.date,
    start: initial?.start ?? slot.start,
    end: initial?.end ?? slot.end,
    roomId: initial?.roomId ?? slot.roomId ?? "",
    trainerId: initial?.trainerId ?? slot.trainerId,
  }));
  const [reason, setReason] = useState("");
  const [confirmed, setConfirmed] = useState<Set<string>>(new Set());

  const trainers = useMemo(
    () => Object.values(db.trainers).filter((tr) => tr.siteIds.includes(slot.siteId)).sort((a, b) => personName(a).localeCompare(personName(b))),
    [db.trainers, slot.siteId],
  );
  const rooms = useMemo(() => Object.values(db.rooms).filter((r) => r.active && (r.siteId === slot.siteId || r.siteId === null)), [db.rooms, slot.siteId]);

  const timeValid = minutesOf(form.end) > minutesOf(form.start);
  const conflicts = useMemo(() => {
    if (!timeValid) return [];
    const candidate = { ...slot, ...form, roomId: form.roomId || undefined };
    return detectConflicts([candidate], contextFromDB(db, { notBefore: today(), nowTime: nowTime() })).filter((c) => c.slotIds.includes(slot.id));
  }, [db, slot, form, timeValid]);

  const changed = form.date !== slot.date || form.start !== slot.start || form.end !== slot.end || (form.roomId || undefined) !== slot.roomId || form.trainerId !== slot.trainerId;
  const reasonOk = reason.trim().length >= 5;
  const canSave = changed && timeValid && reasonOk && conflictsCleared(conflicts, confirmed);

  const save = () => {
    const patch: SlotPatch = { date: form.date, start: form.start, end: form.end, roomId: form.roomId || undefined, trainerId: form.trainerId };
    const overrides = conflicts.filter((c) => c.severity === "warning").map((c) => ({ conflict: c, text: text.detail(c) }));
    const res = updateSlot(user, slot, patch, reason.trim(), overrides);
    if (res.ok) {
      toast.success(t("slot.updated"));
      onOpenChange(false);
    } else toast.error(tc("states.forbiddenTitle"));
  };
  const set = (k: keyof typeof form, v: string) => {
    setForm((s) => ({ ...s, [k]: v }));
    setConfirmed(new Set());
  };

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={t("slot.editTitle")}
      description={t("slot.editHint")}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            {tc("actions.cancel")}
          </Button>
          <Button onClick={save} disabled={!canSave}>
            {tc("actions.save")}
          </Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label={tc("labels.date")} className="sm:col-span-1">
          <Input type="date" dir="ltr" value={form.date} onChange={(e) => set("date", e.target.value)} />
        </Field>
        <Field label={t("slot.start")}>
          <Input type="time" dir="ltr" value={form.start} onChange={(e) => set("start", e.target.value)} />
        </Field>
        <Field label={t("slot.end")} error={!timeValid ? t("slot.timeOrder") : undefined}>
          <Input type="time" dir="ltr" value={form.end} onChange={(e) => set("end", e.target.value)} />
        </Field>
        <Field label={t("slot.trainer")} className="sm:col-span-3 lg:col-span-1">
          <Select value={form.trainerId} onChange={(e) => set("trainerId", e.target.value)}>
            {trainers.map((tr) => (
              <option key={tr.id} value={tr.id}>
                {personName(tr)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("slot.room")} className="sm:col-span-3 lg:col-span-2">
          <Select value={form.roomId} onChange={(e) => set("roomId", e.target.value)}>
            <option value="">{tc("labels.none")}</option>
            {rooms.map((r) => (
              <option key={r.id} value={r.id}>
                {l(r.name)} · {r.capacity}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <div className="mt-4">
        <p className="mb-2 text-sm font-semibold text-ink-800">{t("conflict.liveCheck")}</p>
        <ConflictChecklist conflicts={conflicts} confirmed={confirmed} onToggle={(k, on) => setConfirmed((s) => { const n = new Set(s); if (on) n.add(k); else n.delete(k); return n; })} />
      </div>
      <Field label={tc("labels.reasonRequired")} required className="mt-4" error={reason && !reasonOk ? tc("reasonTooShort") : undefined}>
        <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder={tc("labels.reasonPlaceholder")} />
      </Field>
    </Sheet>
  );
}

export function SlotCancelSheet({ slot, open, onOpenChange }: { slot: SessionSlot; open: boolean; onOpenChange: (o: boolean) => void }) {
  const t = useTranslations("training");
  const tc = useTranslations("common");
  const user = useUser();
  const f = useFmt();
  return (
    <ConfirmSheet
      open={open}
      onOpenChange={onOpenChange}
      title={t("slot.cancelTitle")}
      description={t("slot.cancelBody", { date: f.dateLong(slot.date), start: slot.start })}
      tone="danger"
      requireReason
      confirmLabel={t("slot.cancelAction")}
      onConfirm={(reason) => {
        const res = cancelSlot(user, slot, reason);
        if (res.ok) toast.success(t("slot.cancelled"));
        else toast.error(tc("states.forbiddenTitle"));
      }}
    />
  );
}
