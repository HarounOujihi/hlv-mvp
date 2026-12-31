"use client";

import { CalendarCheck2, CalendarX2, Paperclip, Send, TriangleAlert } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { useTranslations } from "use-intl";
import { Timeline, type TimelineItem } from "@/components/common/controls";
import { StatusBadge } from "@/components/common/status";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Checkbox, ProgressRing } from "@/components/ui/primitives";
import { Sheet } from "@/components/ui/sheet";
import { useUser } from "@/data/auth";
import { useCollection } from "@/data/store";
import { accruedFor, balanceView, findOverlap, HR_RULES, leaveDayCount } from "@/domain/rules/hr";
import type { Employee, ISODate, LeaveBalance, LeaveRequest, LeaveType } from "@/domain/types";
import { addDays, weekday } from "@/lib/dates";
import { today } from "@/lib/clock";
import { useEnum, useFmt, useL } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { submitLeave } from "../actions";
import { useHolidaySet } from "../data";
import { RuleBadge } from "../ui";
import { useNotifyResult } from "../time/shared";

/** Balance cards per leave type (plans/07 §C). */
export function BalanceCards({ balances, requests, className }: { balances: LeaveBalance[]; requests: LeaveRequest[]; className?: string }) {
  const t = useTranslations("hr");
  const f = useFmt();
  const l = useL();
  const types = useCollection("leaveTypes");
  const year = +today().slice(0, 4);
  const current = balances.filter((b) => b.year === year);
  const otherTaken = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of requests) if (r.status === "approved" && r.startDate.startsWith(String(year))) m.set(r.typeId, (m.get(r.typeId) ?? 0) + r.days);
    return m;
  }, [requests, year]);
  const extra = [...otherTaken.entries()].filter(([typeId]) => !current.some((b) => b.typeId === typeId));

  return (
    <div className={cn("grid gap-3 sm:grid-cols-2 lg:grid-cols-3", className)}>
      {current.map((b) => {
        const type = types[b.typeId];
        const v = balanceView(b);
        const counts = !!type?.countsAgainstBalance;
        return (
          <div key={b.id} className="flex items-center gap-4 rounded-2xl bg-white p-4 shadow-card ring-1 ring-ink-100">
            <ProgressRing value={counts && v.entitled > 0 ? Math.max(0, v.projected) / v.entitled : 0} size={64} color={type?.color}>
              <span className="text-base font-bold">{f.number(counts ? v.available : v.taken, 1)}</span>
            </ProgressRing>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="size-2 rounded-full" style={{ background: type?.color }} />
                <span className="truncate font-semibold text-ink-900">{l(type?.label)}</span>
              </div>
              {counts ? (
                <>
                  <div className="text-xs text-ink-500">{t("leave.balanceAvailable", { n: v.available })}</div>
                  <div className="mt-1 flex flex-wrap gap-x-3 text-xs text-ink-500">
                    <span>{t("leave.balanceEntitled", { n: v.entitled })}</span>
                    <span>{t("leave.balanceTaken", { n: v.taken })}</span>
                    {v.pending > 0 && <span className="text-amber-700">{t("leave.balancePending", { n: v.pending })}</span>}
                  </div>
                </>
              ) : (
                <div className="text-xs text-ink-500">{t("leave.takenThisYear", { n: v.taken })}</div>
              )}
            </div>
          </div>
        );
      })}
      {extra.map(([typeId, n]) => (
        <div key={typeId} className="flex items-center gap-3 rounded-2xl bg-white p-4 shadow-card ring-1 ring-ink-100">
          <span className="flex size-10 items-center justify-center rounded-xl text-white" style={{ background: types[typeId]?.color }}>
            <CalendarCheck2 className="size-5" />
          </span>
          <div>
            <div className="font-semibold text-ink-900">{l(types[typeId]?.label)}</div>
            <div className="text-xs text-ink-500">{t("leave.takenThisYear", { n })}</div>
          </div>
        </div>
      ))}
      <div className="flex items-center gap-2 text-xs text-ink-500 sm:col-span-2 lg:col-span-3">
        <RuleBadge>{t("rules.accrual", { n: HR_RULES.accrualDaysPerMonth })}</RuleBadge>
        {t("leave.balanceNote")}
      </div>
    </div>
  );
}

function nextWorkingDay(d: ISODate, holidays: ReadonlySet<ISODate>): ISODate {
  let x = addDays(d, 1);
  while (weekday(x) > 5 || holidays.has(x)) x = addDays(x, 1);
  return x;
}

/** "Nouvelle demande" sheet with live working-day count, balance after request and overlap block. */
export function LeaveRequestSheet({
  open, onOpenChange, employee, requests, balances,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  employee: Employee;
  requests: LeaveRequest[];
  balances: LeaveBalance[];
}) {
  const t = useTranslations("hr");
  const tc = useTranslations("common");
  const f = useFmt();
  const l = useL();
  const user = useUser();
  const notify = useNotifyResult();
  const typesRec = useCollection("leaveTypes");
  const holidayRecs = useCollection("holidays");
  const holidays = useHolidaySet(employee.siteId);
  const types = Object.values(typesRec).filter((x) => x.code !== "ABS_INJ");
  const start0 = nextWorkingDay(today(), holidays);
  const [typeId, setTypeId] = useState(types.find((x) => x.code === "CP")?.id ?? types[0]?.id ?? "");
  const [start, setStart] = useState<ISODate>(start0);
  const [end, setEnd] = useState<ISODate>(start0);
  const [halfStart, setHalfStart] = useState(false);
  const [halfEnd, setHalfEnd] = useState(false);
  const [reason, setReason] = useState("");
  const [doc, setDoc] = useState("");
  const [touched, setTouched] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const type: LeaveType | undefined = typesRec[typeId];

  const days = leaveDayCount(start, end, holidays, { start: halfStart, end: halfEnd });
  const balance = balances.find((b) => b.typeId === typeId && b.year === +start.slice(0, 4));
  const view = balance ? balanceView(balance) : type?.countsAgainstBalance ? balanceView({ opening: 0, accrued: accruedFor(+start.slice(0, 4), today()), taken: 0, pending: 0 }) : undefined;
  const after = view ? view.projected - days : undefined;
  const overlap = findOverlap(requests, employee.id, start, end);
  const holidaysIn = Object.values(holidayRecs).filter((h) => h.date >= start && h.date <= end && weekday(h.date) <= 5 && (!h.siteId || h.siteId === employee.siteId));
  const errors = {
    order: end < start,
    past: start < today(),
    days: days <= 0,
    doc: !!type?.requiresDocument && !doc,
  };
  const invalid = errors.order || errors.past || errors.days || errors.doc || !!overlap;

  const submit = () => {
    setTouched(true);
    if (invalid || !type) return;
    const res = submitLeave(user, { employeeId: employee.id, typeId, startDate: start, endDate: end, days, reason, documentName: doc || undefined });
    if (notify(res, t("leave.submitted"))) onOpenChange(false);
  };

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={t("leave.newRequest")}
      description={t("leave.newRequestHint")}
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            {tc("actions.cancel")}
          </Button>
          <Button onClick={submit} disabled={!!overlap}>
            <Send className="rtl:-scale-x-100" />
            {tc("actions.submit")}
          </Button>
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
        <div className="grid grid-cols-2 gap-3">
          <Field label={tc("labels.from")} error={touched && errors.past ? t("leave.errorPast") : undefined}>
            <Input
              type="date"
              dir="ltr"
              value={start}
              min={today()}
              onChange={(e) => {
                const v = e.target.value;
                if (!v) return;
                setStart(v);
                if (end < v) setEnd(v);
              }}
            />
          </Field>
          <Field label={tc("labels.to")} error={touched && errors.order ? tc("validation.dateOrder") : undefined}>
            <Input type="date" dir="ltr" value={end} min={start} onChange={(e) => e.target.value && setEnd(e.target.value)} />
          </Field>
        </div>
        <div className="flex flex-wrap gap-4 text-sm text-ink-700">
          <label className="inline-flex items-center gap-2">
            <Checkbox checked={halfStart} onCheckedChange={(v) => setHalfStart(v === true)} />
            {t("leave.halfStart")}
          </label>
          {end !== start && (
            <label className="inline-flex items-center gap-2">
              <Checkbox checked={halfEnd} onCheckedChange={(v) => setHalfEnd(v === true)} />
              {t("leave.halfEnd")}
            </label>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-2xl bg-brand-50 px-4 py-3">
            <div className="text-xs font-medium text-brand-800">{t("leave.workingDays")}</div>
            <div className="text-2xl font-bold tabular text-brand-900">{f.number(days, 1)}</div>
            {holidaysIn.length > 0 && <div className="text-xs text-brand-800/80">{t("leave.holidaysExcluded", { n: holidaysIn.length })}</div>}
          </div>
          <div className={cn("rounded-2xl px-4 py-3", after == null ? "bg-ink-50" : after < 0 ? "bg-rose-50" : "bg-emerald-50")}>
            <div className="text-xs font-medium text-ink-600">{t("leave.balanceAfter")}</div>
            <div className={cn("text-2xl font-bold tabular", after == null ? "text-ink-400" : after < 0 ? "text-rose-700" : "text-emerald-800")}>{after == null ? "—" : f.number(after, 1)}</div>
            {after == null && <div className="text-xs text-ink-500">{t("leave.noBalance")}</div>}
            {after != null && after < 0 && <div className="text-xs text-rose-700">{t("leave.negativeWarning")}</div>}
          </div>
        </div>
        {holidaysIn.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {holidaysIn.map((h) => (
              <span key={h.id} className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2 py-0.5 text-xs text-brand-800">
                <CalendarX2 className="size-3" />
                {f.dateShort(h.date)} · {l(h.label)}
              </span>
            ))}
          </div>
        )}
        {overlap && (
          <div className="flex items-start gap-2 rounded-xl bg-rose-50 px-3 py-2.5 text-sm text-rose-800 ring-1 ring-inset ring-rose-200">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" />
            {t("leave.overlapBlocked", { from: f.date(overlap.startDate), to: f.date(overlap.endDate) })}
          </div>
        )}

        <Field label={t("leave.reason")} hint={tc("labels.optional")}>
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} className="min-h-20" />
        </Field>
        {type?.requiresDocument && (
          <Field label={t("leave.document")} hint={t("leave.documentHint")} error={touched && errors.doc ? t("leave.documentMissing") : undefined}>
            <input ref={fileRef} type="file" className="hidden" onChange={(e) => setDoc(e.target.files?.[0]?.name ?? "")} />
            <Button variant="secondary" onClick={() => fileRef.current?.click()}>
              <Paperclip />
              <span className="truncate">{doc || t("leave.attach")}</span>
            </Button>
          </Field>
        )}
        <p className="text-xs text-ink-500">{t("leave.circuitHint")}</p>
      </div>
    </Sheet>
  );
}

/** Approval chain of a request (submission → site → HR). */
export function ApprovalTimeline({ request }: { request: LeaveRequest }) {
  const t = useTranslations("hr");
  const te = useEnum();
  const f = useFmt();
  const users = useCollection("users");
  const items: TimelineItem[] = [];
  if (request.submittedAt) items.push({ id: "submit", tone: "brand", title: t("leave.stepSubmitted"), meta: f.dateTime(request.submittedAt) });
  const closed = request.status === "rejected" || request.status === "cancelled";
  for (const a of request.approvals) {
    // A step never reached on a refused/cancelled request is not "pending" any more.
    const skipped = closed && a.decision === "pending";
    items.push({
      id: `s${a.step}`,
      tone: a.decision === "approved" ? "success" : a.decision === "rejected" ? "danger" : skipped ? "neutral" : "warning",
      title: (
        <span className="flex flex-wrap items-center gap-1.5">
          {t("leave.stepRole", { step: a.step, role: te("role", a.role) })}
          {!skipped && <StatusBadge group="approvalDecision" value={a.decision} />}
        </span>
      ),
      meta: a.actorId ? `${users[a.actorId]?.fullName ?? "—"}${a.at ? ` · ${f.dateTime(a.at)}` : ""}` : undefined,
      body: a.comment ? (
        <p dir="auto" className="rounded-lg bg-ink-50 px-2.5 py-1.5">
          {a.comment}
        </p>
      ) : undefined,
    });
  }
  if (request.status === "cancelled") {
    items.push({ id: "cancel", tone: "neutral", title: te("leaveStatus", "cancelled"), body: request.cancelReason ? <p dir="auto">{request.cancelReason}</p> : undefined });
  }
  return <Timeline items={items} />;
}
