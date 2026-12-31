"use client";

import { ChevronLeft, ChevronRight, Clock, LogIn, LogOut } from "lucide-react";
import { useCallback, useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { useTranslations } from "use-intl";
import { Timeline } from "@/components/common/controls";
import { StatusBadge } from "@/components/common/status";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { useUser } from "@/data/auth";
import { useCollection } from "@/data/store";
import { can } from "@/domain/permissions";
import { expectedMinutes, scheduleDay, withSchedule, workedMinutes } from "@/domain/rules/hr";
import type { Correction, HHmm, ISODate, TimeEntry, WorkSchedule } from "@/domain/types";
import { addMonths, eachDay, monthEnd, monthStart, weekday } from "@/lib/dates";
import { today } from "@/lib/clock";
import { useEnum, useFmt } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { decideTimeCorrection, requestTimeCorrection, type ActionResult, type TimeChanges } from "../actions";

export type DayKind = "ok" | "late" | "anomaly" | "leave" | "absent" | "corrected" | "holiday" | "rest" | "future" | "missing" | "pending" | "inprogress";

export const DAY_STYLES: Record<DayKind, string> = {
  ok: "bg-emerald-400 text-white",
  late: "bg-amber-300 text-amber-950",
  anomaly: "bg-rose-500 text-white",
  pending: "bg-rose-200 text-rose-900 ring-2 ring-inset ring-rose-400",
  leave: "bg-violet-400 text-white",
  absent: "bg-rose-800 text-white",
  corrected: "bg-sky-400 text-white",
  holiday: "bg-brand-100 text-brand-800",
  rest: "bg-ink-50 text-ink-300",
  future: "bg-white text-ink-400 ring-1 ring-inset ring-ink-100",
  missing: "bg-[repeating-linear-gradient(135deg,var(--color-ink-100)_0_4px,white_4px_8px)] text-ink-500 ring-1 ring-inset ring-ink-200",
  inprogress: "bg-emerald-100 text-emerald-800 ring-2 ring-inset ring-emerald-400",
};

const LEGEND_KINDS: DayKind[] = ["ok", "late", "anomaly", "corrected", "leave", "absent", "holiday", "missing"];

export function classifyDay(entry: TimeEntry | undefined, date: ISODate, slot: boolean, holiday: boolean, now: ISODate): DayKind {
  if (holiday) return "holiday";
  if (entry?.status === "justified") return "leave";
  if (!slot && !entry?.clockIn) return "rest";
  if (date > now) return "future";
  if (!entry) return date === now ? "inprogress" : "missing";
  if (date === now && entry.status !== "anomaly") return "inprogress";
  if (entry.status === "anomaly") return entry.corrections.some((c) => c.status === "pending") ? "pending" : "anomaly";
  if (entry.status === "corrected") return entry.anomalies.includes("absent_unjustified") && !entry.clockIn ? "absent" : "corrected";
  if (entry.anomalies.includes("late")) return "late";
  return "ok";
}

export function useDayKindLabel(): (k: DayKind) => string {
  const t = useTranslations("hr");
  return (k) => t(`time.kind.${k}`);
}

/** Month calendar heatmap (plans/07 §A Présence). */
export function MonthHeatmap({
  entries, schedule, holidays, initialMonth, onDay, className,
}: {
  entries: TimeEntry[];
  schedule: WorkSchedule | undefined;
  holidays: ReadonlySet<ISODate>;
  initialMonth?: string;
  onDay?: (date: ISODate, entry: TimeEntry | undefined) => void;
  className?: string;
}) {
  const f = useFmt();
  const t = useTranslations("hr");
  const label = useDayKindLabel();
  const now = today();
  const [month, setMonth] = useState(initialMonth ?? now.slice(0, 7));
  const byDate = useMemo(() => new Map(entries.map((e) => [e.date, e])), [entries]);
  const days = eachDay(monthStart(month), monthEnd(month));
  const lead = weekday(days[0] ?? monthStart(month)) - 1;
  const weekdays = eachDay("2027-01-04", "2027-01-10");
  const counts = new Map<DayKind, number>();
  const cells = days.map((d) => {
    const kind = classifyDay(byDate.get(d), d, !!scheduleDay(schedule, d), holidays.has(d), now);
    counts.set(kind, (counts.get(kind) ?? 0) + 1);
    return { d, kind };
  });

  return (
    <div className={className}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <Button variant="ghost" size="icon-sm" onClick={() => setMonth((m) => addMonths(m, -1))} aria-label={t("common.prevMonth")}>
          <ChevronLeft className="rtl:-scale-x-100" />
        </Button>
        <span className="font-semibold capitalize text-ink-900">{f.monthYear(month)}</span>
        <Button variant="ghost" size="icon-sm" onClick={() => setMonth((m) => addMonths(m, 1))} aria-label={t("common.nextMonth")}>
          <ChevronRight className="rtl:-scale-x-100" />
        </Button>
      </div>
      <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
        {weekdays.map((d) => (
          <div key={d} className="pb-1 text-center text-[11px] font-medium uppercase text-ink-400">
            {f.weekdayShort(d)}
          </div>
        ))}
        {Array.from({ length: lead }, (_, i) => (
          <div key={`lead-${i}`} />
        ))}
        {cells.map(({ d, kind }) => (
          <button
            key={d}
            type="button"
            disabled={!onDay}
            onClick={() => onDay?.(d, byDate.get(d))}
            title={`${f.date(d)} · ${label(kind)}`}
            className={cn(
              "flex aspect-square min-h-9 items-center justify-center rounded-lg text-xs font-semibold tabular transition enabled:hover:scale-105 enabled:active:scale-95",
              DAY_STYLES[kind],
              d === now && "outline-2 outline-offset-1 outline-ink-900",
            )}
          >
            {+d.slice(8, 10)}
          </button>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1.5">
        {LEGEND_KINDS.filter((k) => counts.get(k)).map((k) => (
          <span key={k} className="inline-flex items-center gap-1.5 text-xs text-ink-600">
            <span className={cn("size-3 rounded", DAY_STYLES[k])} />
            {label(k)} <span className="text-ink-400 tabular">{counts.get(k)}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

export function minutesLabel(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${h}h${String(m).padStart(2, "0")}`;
}

/** Expected vs actual vs justified view of one entry, with its corrections. */
export function EntryDetail({ entry, date, expected, actions }: { entry: TimeEntry | undefined; date: ISODate; expected?: { start: HHmm; end: HHmm }; actions?: ReactNode }) {
  const t = useTranslations("hr");
  const te = useEnum();
  const f = useFmt();
  const start = entry?.expectedStart ?? expected?.start;
  const end = entry?.expectedEnd ?? expected?.end;
  const planned = entry && start && end ? expectedMinutes({ expectedStart: start, expectedEnd: end, breakMinutes: entry.breakMinutes }) : undefined;
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-3 gap-2 text-center">
        <Layer title={t("time.expected")} tone="ink" value={start && end ? <bdi dir="ltr">{`${start}–${end}`}</bdi> : t("time.restDay")} sub={planned != null ? minutesLabel(planned) : undefined} />
        <Layer
          title={t("time.actual")}
          tone="brand"
          value={
            entry?.clockIn || entry?.clockOut ? (
              <bdi dir="ltr">{`${entry.clockIn ?? "--:--"}–${entry.clockOut ?? "--:--"}`}</bdi>
            ) : (
              "—"
            )
          }
          sub={entry && workedMinutes(entry) > 0 ? minutesLabel(workedMinutes(entry)) : undefined}
        />
        <Layer title={t("time.justified")} tone="violet" value={entry?.status === "justified" ? t("time.kind.leave") : "—"} />
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-sm text-ink-500">{f.dateLong(date)}</span>
        {entry && <StatusBadge group="timeStatus" value={entry.status} />}
        {entry && <Badge>{te("timeSource", entry.source)}</Badge>}
        {entry?.anomalies.map((a) => (
          <StatusBadge key={a} group="anomaly" value={a} />
        ))}
      </div>
      {entry && entry.corrections.length > 0 && <CorrectionsTimeline entry={entry} />}
      {actions}
    </div>
  );
}

function Layer({ title, value, sub, tone }: { title: ReactNode; value: ReactNode; sub?: ReactNode; tone: "ink" | "brand" | "violet" }) {
  const tones = { ink: "bg-ink-50 text-ink-800", brand: "bg-brand-50 text-brand-800", violet: "bg-violet-50 text-violet-800" };
  return (
    <div className={cn("rounded-xl px-2 py-2.5", tones[tone])}>
      <div className="text-[11px] font-semibold uppercase tracking-wide opacity-70">{title}</div>
      <div className="mt-0.5 text-sm font-bold tabular">{value}</div>
      {sub && <div className="text-xs opacity-70 tabular">{sub}</div>}
    </div>
  );
}

function useCorrectionFieldLabel(): (field: string) => string {
  const t = useTranslations("hr");
  return (field) => (field === "clockIn" || field === "clockOut" || field === "absence" ? t(`time.field.${field}`) : field);
}

export function CorrectionsTimeline({ entry }: { entry: TimeEntry }) {
  const t = useTranslations("hr");
  const f = useFmt();
  const users = useCollection("users");
  const user = useUser();
  const fieldLabel = useCorrectionFieldLabel();
  const notify = useNotifyResult();
  const canApprove = can(user, "time.correct.approve", entry.siteId);
  const decide = (i: number, d: "approved" | "rejected") => notify(decideTimeCorrection(user, entry.id, i, d), d === "approved" ? t("time.correctionApproved") : t("time.correctionRejected"));
  return (
    <div>
      <div className="mb-2 text-sm font-semibold text-ink-900">{t("time.corrections")}</div>
      <Timeline
        items={entry.corrections.map((c, i) => ({
          id: `${i}`,
          tone: c.status === "approved" ? "success" : c.status === "rejected" ? "danger" : "warning",
          title: (
            <span className="flex flex-wrap items-center gap-1.5">
              {fieldLabel(c.field)}
              <CorrectionDiff c={c} />
              <StatusBadge group="correctionStatus" value={c.status} />
            </span>
          ),
          meta: `${users[c.by]?.fullName ?? "—"} · ${f.dateTime(c.at)}${c.approvedBy && c.status !== "pending" ? ` · ${t("time.decidedBy", { name: users[c.approvedBy]?.fullName ?? "—" })}` : ""}`,
          body: (
            <>
              <p dir="auto" className="rounded-lg bg-ink-50 px-2.5 py-1.5 text-ink-700">
                {c.reason}
              </p>
              {c.status === "pending" && canApprove && c.by !== user.id && (
                <div className="mt-2 flex gap-2">
                  <Button size="sm" onClick={() => decide(i, "approved")}>
                    {t("actions.approve")}
                  </Button>
                  <Button size="sm" variant="danger-soft" onClick={() => decide(i, "rejected")}>
                    {t("actions.reject")}
                  </Button>
                </div>
              )}
            </>
          ),
        }))}
      />
    </div>
  );
}

function CorrectionDiff({ c }: { c: Pick<Correction, "before" | "after" | "field"> }) {
  const t = useTranslations("hr");
  const show = (v: Correction["before"]) => (v == null || v === "" ? "∅" : c.field === "absence" ? t("time.absenceConfirmed") : String(v));
  return (
    <span className="inline-flex items-center gap-1 rounded-md bg-white px-1.5 py-0.5 font-mono text-xs ring-1 ring-ink-200" dir="ltr">
      <span className="text-rose-600 line-through">{show(c.before)}</span>
      <span className="text-ink-400">→</span>
      <span className="text-emerald-700">{show(c.after)}</span>
    </span>
  );
}

/** Toast for an action result (shared by every HR form); true on success. */
export function useNotifyResult(): (res: ActionResult, success: string) => boolean {
  const t = useTranslations("hr");
  return useCallback(
    (res, success) => {
      if (res.ok) {
        toast.success(success);
        return true;
      }
      toast.error(t(`errors.${res.error}`));
      return false;
    },
    [t],
  );
}

/**
 * Correction form: proposed times + mandatory reason (plans/07 §B).
 * `mode="self"` is the employee's "report an error".
 */
export function CorrectionSheet({
  open, onOpenChange, entry, mode = "correct",
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  entry: TimeEntry;
  mode?: "correct" | "self" | "absence";
}) {
  const t = useTranslations("hr");
  const tc = useTranslations("common");
  const user = useUser();
  const notify = useNotifyResult();
  const employees = useCollection("employees");
  const schedules = useCollection("workSchedules");
  const planned = withSchedule(entry, schedules[employees[entry.employeeId]?.workScheduleId ?? ""]);
  const [clockIn, setClockIn] = useState(entry.clockIn ?? planned.expectedStart ?? "");
  const [clockOut, setClockOut] = useState(entry.clockOut ?? planned.expectedEnd ?? "");
  const [reason, setReason] = useState("");
  const [touched, setTouched] = useState(false);
  const willApply = mode !== "self" && can(user, "time.correct.approve", entry.siteId) && user.employeeId !== entry.employeeId;
  const reasonInvalid = reason.trim().length < 5;
  const orderInvalid = mode !== "absence" && !!clockIn && !!clockOut && clockOut <= clockIn;

  const submit = () => {
    setTouched(true);
    if (reasonInvalid || orderInvalid) return;
    const changes: TimeChanges = mode === "absence" ? { absence: "unjustified" } : { clockIn: clockIn || null, clockOut: clockOut || null };
    const ok = notify(requestTimeCorrection(user, entry.id, changes, reason), willApply ? t("time.correctionApplied") : t("time.correctionSent"));
    if (ok) onOpenChange(false);
  };

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={mode === "self" ? t("time.reportError") : mode === "absence" ? t("time.markAbsent") : t("time.correctTitle")}
      description={willApply ? t("time.correctionWillApply") : t("time.correctionWillWait")}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            {tc("actions.cancel")}
          </Button>
          <Button variant={mode === "absence" ? "danger" : "primary"} onClick={submit}>
            {mode === "self" ? tc("actions.submit") : tc("actions.confirm")}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {mode === "absence" ? (
          <p className="rounded-xl bg-rose-50 px-3 py-2.5 text-sm text-rose-800">{t("time.markAbsentBody")}</p>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <Field label={<span className="inline-flex items-center gap-1"><LogIn className="size-3.5" />{t("time.field.clockIn")}</span>} hint={entry.clockIn ? t("time.wasValue", { v: entry.clockIn }) : t("time.wasEmpty")}>
              <Input type="time" dir="ltr" value={clockIn} onChange={(e) => setClockIn(e.target.value)} />
            </Field>
            <Field
              label={<span className="inline-flex items-center gap-1"><LogOut className="size-3.5" />{t("time.field.clockOut")}</span>}
              hint={entry.clockOut ? t("time.wasValue", { v: entry.clockOut }) : t("time.wasEmpty")}
              error={touched && orderInvalid ? t("time.orderInvalid") : undefined}
            >
              <Input type="time" dir="ltr" value={clockOut} onChange={(e) => setClockOut(e.target.value)} />
            </Field>
          </div>
        )}
        <Field label={tc("labels.reasonRequired")} required error={touched && reasonInvalid ? tc("reasonTooShort") : undefined}>
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t("time.reasonPlaceholder")} aria-invalid={touched && reasonInvalid} />
        </Field>
        <p className="flex items-start gap-2 text-xs text-ink-500">
          <Clock className="mt-0.5 size-3.5 shrink-0" />
          {t("time.correctionTrace")}
        </p>
      </div>
    </Sheet>
  );
}
