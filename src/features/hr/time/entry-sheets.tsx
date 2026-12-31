"use client";

import { CalendarPlus, FilePlus2, Palmtree, PencilLine, UserX } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useTranslations } from "use-intl";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { useUser } from "@/data/auth";
import { useCollection } from "@/data/store";
import { can } from "@/domain/permissions";
import { isPayrollLocked, scheduleDay } from "@/domain/rules/hr";
import type { Employee, ISODate, TimeEntry } from "@/domain/types";
import { today } from "@/lib/clock";
import { useFmt, useL } from "@/lib/i18n";
import { addManualEntry, justifyWithLeave } from "../actions";
import { fullName, periodFor } from "../data";
import { EmployeeCell } from "../ui";
import { CorrectionSheet, EntryDetail, useNotifyResult } from "./shared";

export interface EntryTarget {
  employee: Employee;
  date: ISODate;
  entryId?: string;
}

type Mode = "detail" | "correct" | "absence" | "manual" | "justify";

/** Detail sheet of an employee/day + the correction flows it opens (one sheet at a time). */
export function useEntrySheets(): { open: (target: EntryTarget, mode?: Mode) => void; element: ReactNode } {
  const [state, setState] = useState<{ target: EntryTarget; mode: Mode } | null>(null);
  const entries = useCollection("timeEntries");
  const target = state?.target;
  const entry = target ? (target.entryId ? entries[target.entryId] : Object.values(entries).find((e) => e.employeeId === target.employee.id && e.date === target.date)) : undefined;
  const close = (o: boolean) => {
    if (!o) setState(null);
  };
  const element = state && target && (
    <>
      {state.mode === "detail" && <DetailSheet target={target} entry={entry} onClose={() => setState(null)} onMode={(mode) => setState({ target, mode })} />}
      {state.mode === "correct" && entry && <CorrectionSheet key={`c-${entry.id}`} open onOpenChange={close} entry={entry} />}
      {state.mode === "absence" && entry && <CorrectionSheet key={`a-${entry.id}`} open onOpenChange={close} entry={entry} mode="absence" />}
      {state.mode === "manual" && <ManualEntrySheet target={target} onClose={() => setState(null)} />}
      {state.mode === "justify" && entry && <JustifySheet entry={entry} employee={target.employee} onClose={() => setState(null)} />}
    </>
  );
  return { open: (t, mode = "detail") => setState({ target: t, mode }), element };
}

export function useEntryPermissions(employee: Employee, date: ISODate) {
  const user = useUser();
  const periods = useCollection("payrollPeriods");
  const period = periodFor(periods, employee.siteId, date);
  return {
    locked: !!period && isPayrollLocked(period.status),
    canCorrect: can(user, "time.correct.request", employee.siteId),
    canJustify: can(user, "leave.approve.hr", employee.siteId),
  };
}

function DetailSheet({ target, entry, onClose, onMode }: { target: EntryTarget; entry: TimeEntry | undefined; onClose: () => void; onMode: (m: Mode) => void }) {
  const t = useTranslations("hr");
  const schedules = useCollection("workSchedules");
  const { locked, canCorrect, canJustify } = useEntryPermissions(target.employee, target.date);
  const slot = scheduleDay(schedules[target.employee.workScheduleId], target.date);
  const past = target.date <= today();
  return (
    <Sheet open onOpenChange={(o) => !o && onClose()} title={<EmployeeCell employee={target.employee} size="md" />} size="md" side="end">
      <EntryDetail
        entry={entry}
        date={target.date}
        expected={slot ? { start: slot.start, end: slot.end } : undefined}
        actions={
          <div className="flex flex-col gap-2 border-t border-ink-100 pt-4">
            {locked && <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">{t("time.lockedPeriod")}</p>}
            {!locked && canCorrect && past && (
              <div className="grid gap-2 sm:grid-cols-2">
                {entry ? (
                  <Button variant="secondary" onClick={() => onMode("correct")}>
                    <PencilLine />
                    {t("time.correct")}
                  </Button>
                ) : (
                  <Button variant="secondary" onClick={() => onMode("manual")}>
                    <FilePlus2 />
                    {t("time.manualEntry")}
                  </Button>
                )}
                {entry?.anomalies.includes("absent_unjustified") && entry.status === "anomaly" && (
                  <Button variant="danger-soft" onClick={() => onMode("absence")}>
                    <UserX />
                    {t("time.markAbsent")}
                  </Button>
                )}
                {entry && entry.status === "anomaly" && canJustify && (
                  <Button variant="soft" onClick={() => onMode("justify")}>
                    <Palmtree />
                    {t("time.justifyLeave")}
                  </Button>
                )}
              </div>
            )}
          </div>
        }
      />
    </Sheet>
  );
}

function ManualEntrySheet({ target, onClose }: { target: EntryTarget; onClose: () => void }) {
  const t = useTranslations("hr");
  const tc = useTranslations("common");
  const f = useFmt();
  const user = useUser();
  const notify = useNotifyResult();
  const schedules = useCollection("workSchedules");
  const slot = scheduleDay(schedules[target.employee.workScheduleId], target.date);
  const [clockIn, setClockIn] = useState(slot?.start ?? "08:00");
  const [clockOut, setClockOut] = useState(slot?.end ?? "17:00");
  const [reason, setReason] = useState("");
  const [touched, setTouched] = useState(false);
  const invalid = reason.trim().length < 5 || !clockIn || (!!clockOut && clockOut <= clockIn);
  const submit = () => {
    setTouched(true);
    if (invalid) return;
    if (notify(addManualEntry(user, target.employee.id, target.date, clockIn, clockOut || null, reason), t("time.manualSaved"))) onClose();
  };
  return (
    <Sheet
      open
      onOpenChange={(o) => !o && onClose()}
      title={t("time.manualEntry")}
      description={`${fullName(target.employee)} · ${f.dateLong(target.date)}`}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {tc("actions.cancel")}
          </Button>
          <Button onClick={submit}>
            <CalendarPlus />
            {tc("actions.save")}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label={t("time.field.clockIn")} required>
            <Input type="time" dir="ltr" value={clockIn} onChange={(e) => setClockIn(e.target.value)} />
          </Field>
          <Field label={t("time.field.clockOut")} error={touched && clockOut && clockOut <= clockIn ? t("time.orderInvalid") : undefined}>
            <Input type="time" dir="ltr" value={clockOut} onChange={(e) => setClockOut(e.target.value)} />
          </Field>
        </div>
        <Field label={tc("labels.reasonRequired")} required error={touched && reason.trim().length < 5 ? tc("reasonTooShort") : undefined}>
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t("time.reasonPlaceholder")} />
        </Field>
      </div>
    </Sheet>
  );
}

function JustifySheet({ entry, employee, onClose }: { entry: TimeEntry; employee: Employee; onClose: () => void }) {
  const t = useTranslations("hr");
  const tc = useTranslations("common");
  const f = useFmt();
  const l = useL();
  const user = useUser();
  const notify = useNotifyResult();
  const types = Object.values(useCollection("leaveTypes")).filter((x) => x.code !== "ABS_INJ");
  const [typeId, setTypeId] = useState(types.find((x) => x.code === "MAL")?.id ?? types[0]?.id ?? "");
  const [reason, setReason] = useState("");
  const [touched, setTouched] = useState(false);
  const submit = () => {
    setTouched(true);
    if (reason.trim().length < 5) return;
    if (notify(justifyWithLeave(user, entry.id, typeId, reason), t("time.justifiedSaved"))) onClose();
  };
  return (
    <Sheet
      open
      onOpenChange={(o) => !o && onClose()}
      title={t("time.justifyLeave")}
      description={`${fullName(employee)} · ${f.dateLong(entry.date)}`}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {tc("actions.cancel")}
          </Button>
          <Button onClick={submit}>{tc("actions.confirm")}</Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label={t("leave.type")}>
          <Select value={typeId} onChange={(e) => setTypeId(e.target.value)}>
            {types.map((x) => (
              <option key={x.id} value={x.id}>
                {l(x.label)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={tc("labels.reasonRequired")} required error={touched && reason.trim().length < 5 ? tc("reasonTooShort") : undefined}>
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t("time.justifyPlaceholder")} />
        </Field>
        <p className="text-xs text-ink-500">{t("time.justifyHint")}</p>
      </div>
    </Sheet>
  );
}
