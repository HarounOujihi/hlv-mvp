"use client";

import { AlertTriangle, ArrowUpRight, Minus, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useTranslations } from "use-intl";
import { ConfirmSheet } from "@/components/common/controls";
import { StatusBadge } from "@/components/common/status";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { useUser } from "@/data/auth";
import { useDB } from "@/data/store";
import { can } from "@/domain/permissions";
import {
  computePayrollLine, CORRECTABLE_FIELDS, HR_RULES, isCorrectableField, isPayrollLocked, type CorrectableField, type PayrollDayKind,
} from "@/domain/rules/hr";
import type { Id, PayrollLine, PayrollPeriod, User } from "@/domain/types";
import { addDays, monthEnd } from "@/lib/dates";
import { today } from "@/lib/clock";
import { useFmt } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { addPayrollItem, decideLineCorrection, removePayrollItem, requestLineCorrection } from "../actions";
import { holidaysFor } from "../data";
import { EmployeeCell, LeaveTypeChip, RuleBadge } from "../ui";
import { useNotifyResult } from "../time/shared";

/** Indicative cost is sensitive: HR (sensitive read) and finance only. */
export function canSeeCost(user: User, siteId: Id): boolean {
  return can(user, "employee.read_sensitive", siteId) || can(user, "finance.read", siteId);
}

export function canEditPayroll(user: User, siteId: Id): boolean {
  return can(user, "payroll.check_site", siteId) || can(user, "payroll.validate_hr", siteId);
}

export function useFieldLabel(): (f: string) => string {
  const t = useTranslations("hr");
  return (f) => (isCorrectableField(f) || f === "expectedHours" ? t(`payroll.field.${f}`) : f);
}

const DAY_COLORS: Record<PayrollDayKind, string> = {
  worked: "bg-emerald-400",
  leave: "bg-violet-400",
  holiday: "bg-brand-200",
  absent: "bg-rose-800",
  anomaly: "bg-rose-500",
  missing: "bg-[repeating-linear-gradient(135deg,var(--color-ink-200)_0_3px,white_3px_6px)] ring-1 ring-inset ring-ink-200",
  future: "bg-ink-100",
};

/** Line detail: "d'où vient ce chiffre ?" with sources, manual items and corrections. */
export function LineSheet({ line, period, onClose }: { line: PayrollLine; period: PayrollPeriod; onClose: () => void }) {
  const t = useTranslations("hr");
  const tc = useTranslations("common");
  const f = useFmt();
  const db = useDB();
  const user = useUser();
  const notify = useNotifyResult();
  const fieldLabel = useFieldLabel();
  const emp = db.employees[line.employeeId];
  const locked = isPayrollLocked(period.status);
  const editable = !locked && canEditPayroll(user, line.siteId);
  const showCost = canSeeCost(user, line.siteId);
  const [dialog, setDialog] = useState<null | "correct" | { kind: "bonuses" | "deductions"; index: number }>(null);
  const [itemKind, setItemKind] = useState<"bonuses" | "deductions">("bonuses");
  const [itemLabel, setItemLabel] = useState("");
  const [itemAmount, setItemAmount] = useState("");
  const [itemReason, setItemReason] = useState("");

  const breakdown = useMemo(() => {
    if (!emp) return undefined;
    const contract = db.contracts[emp.currentContractId];
    if (!contract) return undefined;
    const now = today();
    const asOf = period.month < now.slice(0, 7) ? monthEnd(period.month) : addDays(now, -1);
    return computePayrollLine({
      month: period.month,
      asOf,
      employee: emp,
      contract,
      schedule: db.workSchedules[emp.workScheduleId],
      holidays: holidaysFor(db, period.siteId),
      entries: Object.values(db.timeEntries).filter((e) => e.employeeId === emp.id && e.date.startsWith(period.month)),
      leaves: line.sourceLeaveIds.flatMap((id) => {
        const request = db.leaveRequests[id];
        const type = request && db.leaveTypes[request.typeId];
        return request && type && request.status === "approved" ? [{ request, type }] : [];
      }),
      bonuses: line.bonuses,
      deductions: line.deductions,
    });
  }, [db, emp, line, period]);

  if (!emp) return null;
  const corrected = new Map(line.corrections.filter((c) => c.status === "approved").map((c) => [c.field, c]));
  const figure = (key: CorrectableField | "expectedHours", unit: "h" | "d") => {
    const v = line[key];
    const c = corrected.get(key);
    return (
      <div key={key} className={cn("rounded-xl px-3 py-2.5", c ? "bg-amber-50 ring-1 ring-inset ring-amber-200" : "bg-ink-50")}>
        <div className="text-xs text-ink-500">{fieldLabel(key)}</div>
        <div className="text-lg font-bold tabular text-ink-900">{unit === "h" ? f.hours(v) : f.number(v, 1)}</div>
        {c && (
          <div className="text-[11px] font-medium text-amber-800" dir="ltr">
            {String(c.before)} → {String(c.after)}
          </div>
        )}
      </div>
    );
  };

  const addItem = () => {
    const amount = Math.round(Number(itemAmount.replace(",", ".")) * 1000);
    if (!itemLabel.trim() || !(amount > 0)) return;
    if (period.status !== "open" && itemReason.trim().length < 5) return;
    if (notify(addPayrollItem(user, line.id, itemKind, itemLabel, amount, itemReason), t("payroll.itemAdded"))) {
      setItemLabel("");
      setItemAmount("");
      setItemReason("");
    }
  };

  const sourceLeaves = line.sourceLeaveIds.map((id) => db.leaveRequests[id]).filter((r) => !!r);
  const anomalyEntries = breakdown?.anomalyEntryIds.map((id) => db.timeEntries[id]).filter((e) => !!e) ?? [];

  return (
    <>
    <Sheet open onOpenChange={(o) => !o && !dialog && onClose()} title={<EmployeeCell employee={emp} size="md" />} description={t("payroll.lineHint", { month: f.monthYear(period.month) })} side="end" size="xl">
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center gap-1.5">
          <StatusBadge group="payrollLineStatus" value={line.status} />
          {line.corrections.length > 0 && <Badge tone="warning">{t("payroll.amended")}</Badge>}
          <span className="text-xs text-ink-500">{t("payroll.computedAt", { at: f.dateTime(line.computedAt) })}</span>
          <RuleBadge>{t("rules.payroll", { version: HR_RULES.version })}</RuleBadge>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {figure("expectedHours", "h")}
          {figure("workedHours", "h")}
          {figure("overtimeHours", "h")}
          {figure("paidLeaveDays", "d")}
          {figure("sickDays", "d")}
          {figure("unpaidLeaveDays", "d")}
          {figure("trainingDays", "d")}
          {figure("justifiedAbsenceDays", "d")}
          {figure("unjustifiedAbsenceDays", "d")}
        </div>

        {breakdown && (
          <section>
            <h3 className="mb-2 text-sm font-semibold text-ink-900">{t("payroll.daysTitle")}</h3>
            <div className="flex flex-wrap gap-1" dir="ltr">
              {breakdown.days.map((d) => (
                <span key={d.date} title={`${f.date(d.date)} · ${t(`payroll.dayKind.${d.kind}`)}`} className={cn("flex size-7 items-center justify-center rounded-md text-[10px] font-semibold text-white tabular", DAY_COLORS[d.kind], (d.kind === "missing" || d.kind === "future" || d.kind === "holiday") && "text-ink-600")}>
                  {+d.date.slice(8, 10)}
                </span>
              ))}
            </div>
            <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-ink-600">
              {(Object.keys(DAY_COLORS) as PayrollDayKind[]).filter((k) => breakdown.days.some((d) => d.kind === k)).map((k) => (
                <span key={k} className="inline-flex items-center gap-1.5">
                  <span className={cn("size-3 rounded", DAY_COLORS[k])} />
                  {t(`payroll.dayKind.${k}`)} · {breakdown.days.filter((d) => d.kind === k).length}
                </span>
              ))}
            </div>
            {breakdown.missingDays > 0 && <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">{t("payroll.missingDays", { n: breakdown.missingDays })}</p>}
          </section>
        )}

        <section>
          <h3 className="mb-2 text-sm font-semibold text-ink-900">{t("payroll.sourcesTitle")}</h3>
          {sourceLeaves.length === 0 && anomalyEntries.length === 0 && <p className="text-sm text-ink-500">{t("payroll.noSources")}</p>}
          <ul className="flex flex-col gap-1.5">
            {sourceLeaves.map((r) => (
              <li key={r.id}>
                <Link href={`/hr/leave/view/?id=${r.id}`} className="flex items-center gap-2 rounded-xl bg-violet-50 px-3 py-2 text-sm text-violet-900 transition hover:bg-violet-100">
                  <LeaveTypeChip type={db.leaveTypes[r.typeId]} />
                  <span className="flex-1">
                    {f.date(r.startDate)} → {f.date(r.endDate)} · {t("leave.daysCount", { n: r.days })}
                  </span>
                  <bdi dir="ltr" className="font-mono text-xs opacity-70">{r.id}</bdi>
                  <ArrowUpRight className="size-4 rtl:-scale-x-100" />
                </Link>
              </li>
            ))}
            {anomalyEntries.map((e) => (
              <li key={e.id}>
                <Link href={`/hr/time/?tab=day&site=${e.siteId}&date=${e.date}`} className="flex items-center gap-2 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-900 transition hover:bg-rose-100">
                  <AlertTriangle className="size-4" />
                  <span className="flex-1">{f.date(e.date)}</span>
                  {e.anomalies.map((a) => (
                    <StatusBadge key={a} group="anomaly" value={a} />
                  ))}
                  <ArrowUpRight className="size-4 rtl:-scale-x-100" />
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section>
          <h3 className="mb-2 text-sm font-semibold text-ink-900">{t("payroll.itemsTitle")}</h3>
          <ul className="flex flex-col divide-y divide-ink-100 rounded-xl ring-1 ring-ink-100">
            {(["bonuses", "deductions"] as const).flatMap((kind) =>
              line[kind].map((it, i) => (
                <li key={`${kind}${i}`} className="flex items-center gap-2 px-3 py-2 text-sm">
                  {kind === "bonuses" ? <Plus className="size-4 text-emerald-600" /> : <Minus className="size-4 text-rose-600" />}
                  <span dir="auto" className="flex-1 text-ink-800">
                    {it.label}
                  </span>
                  <span className="font-semibold tabular">{f.tnd(it.amountMillimes)}</span>
                  {editable && (
                    <Button variant="ghost" size="icon-sm" onClick={() => (period.status === "open" ? notify(removePayrollItem(user, line.id, kind, i, ""), t("payroll.itemRemoved")) : setDialog({ kind, index: i }))} aria-label={tc("actions.remove")}>
                      <Trash2 />
                    </Button>
                  )}
                </li>
              )),
            )}
            {line.bonuses.length + line.deductions.length === 0 && <li className="px-3 py-2 text-sm text-ink-500">{t("payroll.noItems")}</li>}
          </ul>
          {editable && (
            <div className="mt-3 grid gap-2 rounded-xl bg-ink-50 p-3 sm:grid-cols-[auto_1fr_8rem_auto]">
              <Select value={itemKind} onChange={(e) => setItemKind(e.target.value as "bonuses" | "deductions")}>
                <option value="bonuses">{t("payroll.bonus")}</option>
                <option value="deductions">{t("payroll.deduction")}</option>
              </Select>
              <Input dir="auto" value={itemLabel} onChange={(e) => setItemLabel(e.target.value)} placeholder={t("payroll.itemLabel")} />
              <Input dir="ltr" inputMode="decimal" value={itemAmount} onChange={(e) => setItemAmount(e.target.value)} placeholder={t("payroll.amountTnd")} />
              <Button onClick={addItem}>
                <Plus />
                {tc("actions.add")}
              </Button>
              {period.status !== "open" && (
                <Textarea className="min-h-16 sm:col-span-4" value={itemReason} onChange={(e) => setItemReason(e.target.value)} placeholder={t("payroll.itemReasonRequired")} />
              )}
            </div>
          )}
        </section>

        {showCost && breakdown && (
          <section className="rounded-2xl bg-brand-50 p-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-brand-900">{t("payroll.costTitle")}</h3>
              <span className="text-xl font-bold tabular text-brand-900">{f.tnd(line.indicativeCostMillimes)}</span>
            </div>
            <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-brand-900/80">
              <dt>{t("payroll.costGross")}</dt>
              <dd className="text-end tabular">{f.tnd(breakdown.grossMillimes)}</dd>
              <dt>{t("payroll.costOvertime", { rate: HR_RULES.overtimeRate })}</dt>
              <dd className="text-end tabular">{f.tnd(breakdown.overtimeMillimes)}</dd>
              <dt>{t("payroll.costAbsence")}</dt>
              <dd className="text-end tabular">−{f.tnd(breakdown.absenceDeductionMillimes)}</dd>
              <dt>{t("payroll.costEmployer", { rate: HR_RULES.employerRate })}</dt>
              <dd className="text-end">
                <RuleBadge />
              </dd>
            </dl>
          </section>
        )}

        <section>
          <div className="mb-2 flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-ink-900">{t("payroll.correctionsTitle")}</h3>
            {locked && canEditPayroll(user, line.siteId) && (
              <Button size="sm" variant="secondary" onClick={() => setDialog("correct")}>
                {t("payroll.correct")}
              </Button>
            )}
          </div>
          {locked && <p className="mb-2 text-xs text-ink-500">{t("payroll.lockedHint")}</p>}
          <LineCorrections line={line} />
        </section>
      </div>
    </Sheet>
      {dialog === "correct" && <CorrectLineSheet line={line} onClose={() => setDialog(null)} />}
      {dialog && dialog !== "correct" && (
        <ConfirmSheet
          open
          onOpenChange={(o) => !o && setDialog(null)}
          title={t("payroll.removeItem")}
          tone="danger"
          requireReason
          onConfirm={(reason) => notify(removePayrollItem(user, line.id, dialog.kind, dialog.index, reason), t("payroll.itemRemoved"))}
        />
      )}
    </>
  );
}

function LineCorrections({ line }: { line: PayrollLine }) {
  const t = useTranslations("hr");
  const f = useFmt();
  const db = useDB();
  const user = useUser();
  const notify = useNotifyResult();
  const fieldLabel = useFieldLabel();
  const canApprove = can(user, "payroll.validate_hr", line.siteId);
  if (line.corrections.length === 0) return <p className="text-sm text-ink-500">{t("payroll.noCorrections")}</p>;
  return (
    <ul className="flex flex-col gap-2">
      {line.corrections.map((c, i) => (
        <li key={i} className="rounded-xl bg-white p-3 ring-1 ring-ink-100">
          <div className="flex flex-wrap items-center gap-1.5 text-sm">
            <span className="font-medium text-ink-900">{fieldLabel(c.field)}</span>
            <span className="inline-flex items-center gap-1 rounded-md bg-ink-50 px-1.5 py-0.5 font-mono text-xs" dir="ltr">
              <span className="text-rose-600 line-through">{String(c.before)}</span>→<span className="text-emerald-700">{String(c.after)}</span>
            </span>
            <StatusBadge group="correctionStatus" value={c.status} />
          </div>
          <p dir="auto" className="mt-1.5 text-sm text-ink-700">
            {c.reason}
          </p>
          <div className="mt-1 text-xs text-ink-500">
            {db.users[c.by]?.fullName ?? "—"} · {f.dateTime(c.at)}
            {c.approvedBy && c.status !== "pending" && ` · ${t("time.decidedBy", { name: db.users[c.approvedBy]?.fullName ?? "—" })}`}
          </div>
          {c.status === "pending" && canApprove && (
            <div className="mt-2 flex gap-2">
              <Button size="sm" onClick={() => notify(decideLineCorrection(user, line.id, i, "approved"), t("time.correctionApproved"))}>
                {t("actions.approve")}
              </Button>
              <Button size="sm" variant="danger-soft" onClick={() => notify(decideLineCorrection(user, line.id, i, "rejected"), t("time.correctionRejected"))}>
                {t("actions.reject")}
              </Button>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

function CorrectLineSheet({ line, onClose }: { line: PayrollLine; onClose: () => void }) {
  const t = useTranslations("hr");
  const tc = useTranslations("common");
  const user = useUser();
  const notify = useNotifyResult();
  const fieldLabel = useFieldLabel();
  const [field, setField] = useState<CorrectableField>("paidLeaveDays");
  const [value, setValue] = useState(String(line.paidLeaveDays));
  const [reason, setReason] = useState("");
  const [touched, setTouched] = useState(false);
  const num = Number(value.replace(",", "."));
  const invalid = !Number.isFinite(num) || num < 0 || num === line[field] || reason.trim().length < 5;
  const submit = () => {
    setTouched(true);
    if (invalid) return;
    if (notify(requestLineCorrection(user, line.id, field, num, reason), t("payroll.correctionSent"))) onClose();
  };
  return (
    <Sheet
      open
      onOpenChange={(o) => !o && onClose()}
      title={t("payroll.correctTitle")}
      description={t("payroll.correctHint")}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {tc("actions.cancel")}
          </Button>
          <Button onClick={submit}>{tc("actions.submit")}</Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label={t("payroll.fieldLabel")}>
          <Select
            value={field}
            onChange={(e) => {
              const v = e.target.value as CorrectableField;
              setField(v);
              setValue(String(line[v]));
            }}
          >
            {CORRECTABLE_FIELDS.map((k) => (
              <option key={k} value={k}>
                {fieldLabel(k)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("payroll.newValue")} hint={t("payroll.currentValue", { v: line[field] })} error={touched && num === line[field] ? t("payroll.sameValue") : undefined}>
          <Input dir="ltr" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} />
        </Field>
        <Field label={tc("labels.reasonRequired")} required error={touched && reason.trim().length < 5 ? tc("reasonTooShort") : undefined}>
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
      </div>
    </Sheet>
  );
}
