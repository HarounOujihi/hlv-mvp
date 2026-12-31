"use client";

import { AlertTriangle, CalendarOff, CalendarRange, Plus, Save, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { useFormatter, useTranslations } from "use-intl";
import { ConfirmSheet } from "@/components/common/controls";
import { EmptyState, PageHeader, Section } from "@/components/common/page";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field, Input, Textarea } from "@/components/ui/input";
import { Switch } from "@/components/ui/primitives";
import { Sheet } from "@/components/ui/sheet";
import { newId } from "@/data/actions";
import { useUser } from "@/data/auth";
import { useDB } from "@/data/store";
import type { HHmm, Trainer } from "@/domain/types";
import { today } from "@/lib/clock";
import { addDays, atLocal } from "@/lib/dates";
import { useFmt, useL } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { updateAvailability } from "../actions";
import { useMySlots, useMyTrainer } from "../hooks";
import { availabilityCollisions, hasOverlap, slotContext } from "../logic";

type Range = { start: HHmm; end: HHmm };
const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7];
/** A Monday, used only to print weekday names. */
const REF_MONDAY = "2027-01-11";

export function TeachAvailabilityPage() {
  const t = useTranslations("lms.teach.availability");
  const trainer = useMyTrainer();
  if (!trainer) return <EmptyState icon={<CalendarRange />} title={t("noProfile")} />;
  return <AvailabilityEditor key={trainer.id} trainer={trainer} />;
}

function AvailabilityEditor({ trainer }: { trainer: Trainer }) {
  const t = useTranslations("lms.teach.availability");
  const format = useFormatter();
  const f = useFmt();
  const l = useL();
  const db = useDB();
  const user = useUser();
  const slots = useMySlots();
  const initial = useMemo(() => {
    const m: Record<number, Range[]> = {};
    for (const wd of WEEKDAYS) m[wd] = trainer.availability.filter((a) => a.weekday === wd).map(({ start, end }) => ({ start, end }));
    return m;
  }, [trainer.availability]);
  const [week, setWeek] = useState(initial);
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);

  const flat = useMemo(() => WEEKDAYS.flatMap((wd) => (week[wd] ?? []).map((r) => ({ weekday: wd, ...r }))), [week]);
  const dirty = JSON.stringify(flat) !== JSON.stringify(trainer.availability.map(({ weekday, start, end }) => ({ weekday, start, end })));
  const invalidDays = WEEKDAYS.filter((wd) => {
    const rs = week[wd] ?? [];
    return rs.some((r) => r.start >= r.end) || hasOverlap(rs);
  });
  const collisions = useMemo(() => availabilityCollisions({ availability: flat, unavailability: trainer.unavailability }, slots, today()), [flat, trainer.unavailability, slots]);
  const dayName = (wd: number) => format.dateTime(new Date(atLocal(addDays(REF_MONDAY, wd - 1), "12:00")), { weekday: "long" });

  const setDay = (wd: number, ranges: Range[]) => setWeek({ ...week, [wd]: ranges });

  const save = () => {
    const { result, collisions: n } = updateAvailability(user, trainer, { availability: flat, unavailability: trainer.unavailability }, "trainer.availability");
    if (!result.ok) return toast.error(t("forbidden"));
    if (n > 0) toast.warning(t("savedWithConflicts", { n }));
    else toast.success(t("saved"));
  };

  const remove = (id: string) => {
    const { result } = updateAvailability(user, trainer, { availability: trainer.availability, unavailability: trainer.unavailability.filter((u) => u.id !== id) }, "trainer.unavailability_remove");
    if (!result.ok) return toast.error(t("forbidden"));
    toast.success(t("removed"));
  };

  const periods = [...trainer.unavailability].sort((a, b) => a.from.localeCompare(b.from));

  return (
    <div className="animate-fade-in pb-24 lg:pb-0">
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
        actions={
          <Button onClick={save} disabled={!dirty || invalidDays.length > 0} className="hidden lg:inline-flex">
            <Save />
            {t("save")}
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Section title={t("weekTitle")} description={t("weekHint")}>
          <Card>
            <CardContent className="flex flex-col divide-y divide-ink-100 py-1">
              {WEEKDAYS.map((wd) => {
                const ranges = week[wd] ?? [];
                const on = ranges.length > 0;
                const invalid = invalidDays.includes(wd);
                return (
                  <div key={wd} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start">
                    <label className="flex min-h-11 w-40 shrink-0 items-center gap-3">
                      <Switch checked={on} onCheckedChange={(c) => setDay(wd, c ? [{ start: "08:00", end: "17:00" }] : [])} />
                      <span className={cn("font-medium capitalize", on ? "text-ink-900" : "text-ink-400")}>{dayName(wd)}</span>
                    </label>
                    <div className="flex flex-1 flex-col gap-2">
                      {!on && <span className="flex min-h-11 items-center text-sm text-ink-400">{t("off")}</span>}
                      {ranges.map((r, i) => (
                        <div key={i} className="flex items-center gap-2" dir="ltr">
                          <Input type="time" value={r.start} aria-label={t("from")} aria-invalid={invalid} onChange={(e) => setDay(wd, ranges.map((x, j) => (j === i ? { ...x, start: e.target.value } : x)))} className="w-28" />
                          <span className="text-ink-400">–</span>
                          <Input type="time" value={r.end} aria-label={t("to")} aria-invalid={invalid} onChange={(e) => setDay(wd, ranges.map((x, j) => (j === i ? { ...x, end: e.target.value } : x)))} className="w-28" />
                          <Button variant="ghost" size="icon" aria-label={t("removeRange")} onClick={() => setDay(wd, ranges.filter((_, j) => j !== i))}>
                            <Trash2 />
                          </Button>
                        </div>
                      ))}
                      {on && (
                        <Button variant="link" size="sm" className="self-start" onClick={() => setDay(wd, [...ranges, { start: "14:00", end: "18:00" }])}>
                          <Plus />
                          {t("addRange")}
                        </Button>
                      )}
                      {invalid && <p className="text-xs font-medium text-rose-600">{t("invalidRange")}</p>}
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>
          {collisions.length > 0 && (
            <div className="mt-3 rounded-2xl bg-amber-50 p-4 text-sm text-amber-900 ring-1 ring-amber-100">
              <div className="mb-2 flex items-center gap-2 font-semibold">
                <AlertTriangle className="size-4" />
                {t("conflicts", { n: collisions.length })}
              </div>
              <ul className="flex flex-col gap-1">
                {collisions.slice(0, 5).map(({ slot, reason }) => {
                  const { course } = slotContext(db, slot);
                  return (
                    <li key={slot.id} className="flex flex-wrap gap-x-2">
                      <span className="font-medium">{f.dateShort(slot.date)}</span>
                      <bdi dir="ltr">
                        {slot.start}–{slot.end}
                      </bdi>
                      <span className="truncate">{course ? l(course.title) : ""}</span>
                      <span className="text-amber-700">· {t(`reason.${reason}`)}</span>
                    </li>
                  );
                })}
              </ul>
              <p className="mt-2 text-xs text-amber-800">{t("conflictsNote")}</p>
            </div>
          )}
        </Section>

        <Section
          title={t("unavailTitle")}
          description={t("unavailHint")}
          actions={
            <Button variant="soft" size="sm" onClick={() => setAdding(true)}>
              <Plus />
              {t("declare")}
            </Button>
          }
        >
          {periods.length === 0 ? (
            <EmptyState icon={<CalendarOff />} title={t("noUnavail")} />
          ) : (
            <ul className="flex flex-col gap-2">
              {periods.map((u) => (
                <li key={u.id} className={cn("flex items-center gap-3 rounded-2xl bg-white p-3 shadow-card ring-1 ring-ink-100", u.to < today() && "opacity-60")}>
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
                    <CalendarOff className="size-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="font-medium text-ink-900">{u.from === u.to ? f.dateLong(u.from) : `${f.dateShort(u.from)} → ${f.dateShort(u.to)}`}</div>
                    <div className="truncate text-sm text-ink-500" dir="auto">
                      {u.reason}
                    </div>
                  </div>
                  <Button variant="ghost" size="icon" aria-label={t("remove")} onClick={() => setRemoving(u.id)}>
                    <Trash2 />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>

      {dirty && (
        <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 border-t border-ink-200/70 bg-white/95 px-4 py-3 backdrop-blur lg:hidden">
          <div className="mx-auto flex max-w-xl gap-2">
            <Button variant="secondary" className="flex-1" size="lg" onClick={() => setWeek(initial)}>
              {t("reset")}
            </Button>
            <Button className="flex-1" size="lg" onClick={save} disabled={invalidDays.length > 0}>
              <Save />
              {t("save")}
            </Button>
          </div>
        </div>
      )}

      <AddUnavailability open={adding} onOpenChange={setAdding} trainer={trainer} />
      <ConfirmSheet
        open={removing !== null}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={t("removeTitle")}
        tone="danger"
        confirmLabel={t("remove")}
        onConfirm={() => {
          if (removing) remove(removing);
        }}
      />
    </div>
  );
}

function AddUnavailability({ open, onOpenChange, trainer }: { open: boolean; onOpenChange: (o: boolean) => void; trainer: Trainer }) {
  const t = useTranslations("lms.teach.availability");
  const tc = useTranslations("common.actions");
  const user = useUser();
  const slots = useMySlots();
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [reason, setReason] = useState("");
  const [touched, setTouched] = useState(false);
  const invalidDates = to < from;
  const invalidReason = reason.trim().length < 3;
  const preview = useMemo(
    () => availabilityCollisions({ availability: [], unavailability: [{ id: "preview", from, to, reason }] }, slots, today()).length,
    [from, to, reason, slots],
  );

  const submit = () => {
    setTouched(true);
    if (invalidDates || invalidReason) return;
    const next = { availability: trainer.availability, unavailability: [...trainer.unavailability, { id: newId("una"), from, to, reason: reason.trim() }] };
    const { result, collisions } = updateAvailability(user, trainer, next, "trainer.unavailability_add");
    if (!result.ok) return toast.error(t("forbidden"));
    if (collisions > 0) toast.warning(t("savedWithConflicts", { n: collisions }));
    else toast.success(t("saved"));
    setReason("");
    setTouched(false);
    onOpenChange(false);
  };

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={t("declareTitle")}
      description={t("declareHint")}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            {tc("cancel")}
          </Button>
          <Button onClick={submit}>{t("declare")}</Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label={t("from")} htmlFor="una-from">
            <Input id="una-from" type="date" value={from} min={today()} onChange={(e) => setFrom(e.target.value)} />
          </Field>
          <Field label={t("to")} htmlFor="una-to" error={touched && invalidDates ? t("invalidDates") : undefined}>
            <Input id="una-to" type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} aria-invalid={touched && invalidDates} />
          </Field>
        </div>
        <Field label={t("reasonLabel")} htmlFor="una-reason" required error={touched && invalidReason ? t("reasonRequired") : undefined}>
          <Textarea id="una-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t("reasonPlaceholder")} />
        </Field>
        {preview > 0 && (
          <p className="flex gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            {t("previewConflicts", { n: preview })}
          </p>
        )}
      </div>
    </Sheet>
  );
}
