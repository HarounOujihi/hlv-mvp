"use client";

import type { Draft } from "immer";
import { appendNotification, commit, newId, usersWith, type CommitResult } from "@/data/actions";
import { getDB } from "@/data/store";
import { can, type Permission } from "@/domain/permissions";
import {
  accruedFor, buildApprovals, cancelPolicy, checkTransition, computePayrollLine, currentStep, decideLeave, detectAnomalies, entryStatus,
  findOverlap, HR_RULES, indicativeCost, isCorrectableField, isPayrollLocked, lineStatusFor, leaveDates, nextMatricule, onPayroll,
  PENDING_LEAVE, previousPayrollStatus, scheduleDay, stepPermission, TRANSITION_PERMISSION, canRecompute, withSchedule, type CorrectableField, type ImportRow,
} from "@/domain/rules/hr";
import type {
  Contract, ContractType, Correction, DB, DocumentRef, Employee, HHmm, Id, ISODate, LeaveRequest, LocalizedText, PayrollLine, PayrollStatus,
  TimeEntry, User,
} from "@/domain/types";
import { addDays, monthEnd } from "@/lib/dates";
import { nowISO, today } from "@/lib/clock";
import { approvedLeaveOn, asOfNow, dmy, fullName, holidaysFor, periodFor } from "./data";

export type ActionResult = CommitResult | { ok: false; error: "locked" | "invalid" | "overlap" | "exists" | "blocked"; detail?: string };

type D = Draft<DB>;

function notifyAll(draft: D, userIds: Iterable<Id>, n: Omit<Parameters<typeof appendNotification>[1], "userId">): void {
  for (const userId of new Set(userIds)) appendNotification(draft, { ...n, userId });
}

const recipients = (perm: Permission, siteId: Id, exclude: Id): Id[] => usersWith(perm, siteId).filter((u) => u.id !== exclude).map((u) => u.id);

function userOfEmployee(db: DB | D, employeeId: Id): Id | undefined {
  return Object.values(db.users).find((u) => u.employeeId === employeeId)?.id;
}

// ───────────── Time ─────────────

/** Re-runs anomaly detection after any change to an entry or to the leave covering it. */
function reevaluate(draft: D, e: Draft<TimeEntry>): void {
  const justified = !!approvedLeaveOn(draft.leaveRequests, e.employeeId, e.date) || holidaysFor(draft, e.siteId).has(e.date);
  const schedule = draft.workSchedules[draft.employees[e.employeeId]?.workScheduleId ?? ""];
  const anomalies = detectAnomalies(withSchedule(e, schedule), { justified, asOf: asOfNow(), graceMinutes: draft.sites[e.siteId]?.settings.attendanceGraceMinutes });
  const approved = e.corrections.filter((c) => c.status === "approved");
  const absenceConfirmed = approved.some((c) => c.field === "absence") && anomalies.length === 1 && anomalies[0] === "absent_unjustified";
  e.anomalies = anomalies;
  e.status = absenceConfirmed ? "corrected" : entryStatus(anomalies, { justified, corrected: approved.length > 0 });
}

function isLockedFor(db: DB, siteId: Id, date: ISODate): boolean {
  const p = periodFor(db.payrollPeriods, siteId, date);
  return !!p && isPayrollLocked(p.status);
}

export type TimeField = "clockIn" | "clockOut" | "absence";
export type TimeChanges = Partial<Record<TimeField, string | null>>;

function applyCorrection(e: Draft<TimeEntry>, c: Correction): void {
  if (c.field === "clockIn" || c.field === "clockOut") {
    if (c.after == null || c.after === "") delete e[c.field];
    else e[c.field] = String(c.after);
    if (e.source === "badge") e.source = "manual";
  }
}

/**
 * Correction of an entry (plans/07 §B). Reason mandatory. Applied at once when the author may approve
 * corrections (and is not correcting their own entry); otherwise pending for HR.
 */
export function requestTimeCorrection(user: User, entryId: Id, changes: TimeChanges, reason: string): ActionResult {
  const db = getDB();
  const entry = db.timeEntries[entryId];
  if (!entry || !reason.trim()) return { ok: false, error: "invalid" };
  if (isLockedFor(db, entry.siteId, entry.date)) return { ok: false, error: "locked" };
  const own = !!user.employeeId && user.employeeId === entry.employeeId;
  const perm: Permission = own && !can(user, "time.correct.request", entry.siteId) ? "time.self" : "time.correct.request";
  const autoApprove = !own && can(user, "time.correct.approve", entry.siteId);
  const at = nowISO();
  const corrections: Correction[] = [];
  for (const [field, after] of Object.entries(changes) as [TimeField, string | null][]) {
    const before = field === "absence" ? null : (entry[field] ?? null);
    if (field !== "absence" && (after ?? null) === before) continue;
    const c: Correction = { field, before, after: after ?? null, reason: reason.trim(), by: user.id, at, status: autoApprove ? "approved" : "pending" };
    if (autoApprove) c.approvedBy = user.id;
    corrections.push(c);
  }
  if (corrections.length === 0) return { ok: false, error: "invalid" };
  const approvers = autoApprove ? [] : recipients("time.correct.approve", entry.siteId, user.id);
  const emp = db.employees[entry.employeeId];
  return commit(
    user,
    {
      perm,
      action: autoApprove ? "time.correct" : "time.correct.request",
      entityType: "timeEntry",
      entityId: entryId,
      siteId: entry.siteId,
      before: { clockIn: entry.clockIn ?? null, clockOut: entry.clockOut ?? null, status: entry.status },
      after: changes,
      reason: reason.trim(),
    },
    (draft) => {
      const e = draft.timeEntries[entryId];
      if (!e) return;
      for (const c of corrections) {
        e.corrections.push(c);
        if (autoApprove) applyCorrection(e, c);
      }
      reevaluate(draft, e);
      notifyAll(draft, approvers, {
        type: "time.correction",
        title: { key: "hr.notif.correctionRequestedTitle" },
        body: { key: "hr.notif.correctionRequestedBody", params: { name: emp ? fullName(emp) : "", date: dmy(entry.date) } },
        link: "/hr/time/?tab=anomalies",
        severity: "warning",
      });
    },
  );
}

export function decideTimeCorrection(user: User, entryId: Id, index: number, decision: "approved" | "rejected", comment?: string): ActionResult {
  const db = getDB();
  const entry = db.timeEntries[entryId];
  const c = entry?.corrections[index];
  if (!entry || !c || c.status !== "pending") return { ok: false, error: "invalid" };
  if (isLockedFor(db, entry.siteId, entry.date)) return { ok: false, error: "locked" };
  return commit(
    user,
    {
      perm: "time.correct.approve",
      action: decision === "approved" ? "time.correct.approve" : "time.correct.reject",
      entityType: "timeEntry",
      entityId: entryId,
      siteId: entry.siteId,
      before: { [c.field]: c.before },
      after: { [c.field]: c.after },
      reason: comment || c.reason,
    },
    (draft) => {
      const e = draft.timeEntries[entryId];
      const dc = e?.corrections[index];
      if (!e || !dc) return;
      dc.status = decision;
      dc.approvedBy = user.id;
      if (decision === "approved") applyCorrection(e, dc);
      reevaluate(draft, e);
      if (c.by !== user.id) {
        appendNotification(draft, {
          userId: c.by,
          type: "time.correction",
          title: { key: decision === "approved" ? "hr.notif.correctionApprovedTitle" : "hr.notif.correctionRejectedTitle" },
          body: { key: "hr.notif.correctionDecidedBody", params: { date: dmy(entry.date) } },
          link: c.by === userOfEmployee(db, entry.employeeId) ? "/me/time/" : "/hr/time/?tab=anomalies",
          severity: decision === "approved" ? "info" : "warning",
        });
      }
    },
  );
}

/** Adds the missing entry of an employee/day (source manual), then corrects it with the given times. */
export function addManualEntry(user: User, employeeId: Id, date: ISODate, clockIn: HHmm, clockOut: HHmm | null, reason: string): ActionResult {
  const db = getDB();
  const emp = db.employees[employeeId];
  if (!emp || !reason.trim()) return { ok: false, error: "invalid" };
  if (Object.values(db.timeEntries).some((e) => e.employeeId === employeeId && e.date === date)) return { ok: false, error: "exists" };
  if (isLockedFor(db, emp.siteId, date)) return { ok: false, error: "locked" };
  const id = newId("te");
  const slot = scheduleDay(db.workSchedules[emp.workScheduleId], date);
  const res = commit(
    user,
    { perm: "time.correct.request", action: "time.manual_entry", entityType: "timeEntry", entityId: id, siteId: emp.siteId, after: { date, clockIn, clockOut }, reason: reason.trim() },
    (draft) => {
      const e: TimeEntry = { id, siteId: emp.siteId, employeeId, date, breakMinutes: slot?.breakMinutes ?? 0, source: "manual", status: "ok", anomalies: [], corrections: [] };
      if (slot) {
        e.expectedStart = slot.start;
        e.expectedEnd = slot.end;
      }
      draft.timeEntries[id] = e;
      const created = draft.timeEntries[id];
      if (created) reevaluate(draft, created);
    },
  );
  if (!res.ok) return res;
  return requestTimeCorrection(user, id, clockOut ? { clockIn, clockOut } : { clockIn }, reason);
}

/** CSV import: valid rows become entries (source import), the batch keeps the rejected rows. */
export function importTimeRows(user: User, siteId: Id, fileName: string, rows: ImportRow[], errorMessage: (r: ImportRow) => string): ActionResult & { batchId?: Id } {
  const valid = rows.filter((r) => r.errors.length === 0 && r.employeeId && r.date && r.clockIn);
  const rejected = rows.filter((r) => r.errors.length > 0);
  const batchId = newId("imp");
  const db = getDB();
  const res = commit(
    user,
    { perm: "time.import", action: "time.import", entityType: "timeImport", entityId: batchId, siteId, meta: { fileName, rows: rows.length, accepted: valid.length, rejected: rejected.length } },
    (draft) => {
      for (const r of valid) {
        const emp = draft.employees[r.employeeId ?? ""];
        if (!emp || !r.date || !r.clockIn) continue;
        const slot = scheduleDay(db.workSchedules[emp.workScheduleId], r.date);
        let e = r.existingEntryId ? draft.timeEntries[r.existingEntryId] : undefined;
        if (!e) {
          const id = newId("te");
          draft.timeEntries[id] = { id, siteId: emp.siteId, employeeId: emp.id, date: r.date, breakMinutes: slot?.breakMinutes ?? 0, source: "import", status: "ok", anomalies: [], corrections: [] };
          e = draft.timeEntries[id];
          if (e && slot) {
            e.expectedStart = slot.start;
            e.expectedEnd = slot.end;
          }
        }
        if (!e) continue;
        e.source = "import";
        e.clockIn = r.clockIn;
        if (r.clockOut) e.clockOut = r.clockOut;
        reevaluate(draft, e);
      }
      draft.timeImports[batchId] = {
        id: batchId, siteId, fileName, importedAt: nowISO(), importedBy: user.id, rows: rows.length, accepted: valid.length, rejected: rejected.length,
        errors: rejected.map((r) => ({ row: r.row, message: errorMessage(r) })),
      };
    },
  );
  return res.ok ? { ...res, batchId } : res;
}

// ───────────── Leave ─────────────

function ensureBalance(draft: D, employeeId: Id, typeId: Id, year: number) {
  let b = Object.values(draft.leaveBalances).find((x) => x.employeeId === employeeId && x.typeId === typeId && x.year === year);
  if (!b) {
    const id = newId("lb");
    draft.leaveBalances[id] = { id, employeeId, typeId, year, opening: 0, accrued: accruedFor(year, today()), taken: 0, pending: 0 };
    b = draft.leaveBalances[id];
  }
  return b;
}

function adjustBalance(draft: D, lr: Pick<LeaveRequest, "employeeId" | "typeId" | "startDate" | "days">, delta: { taken?: number; pending?: number }): void {
  if (!draft.leaveTypes[lr.typeId]?.countsAgainstBalance) return;
  const b = ensureBalance(draft, lr.employeeId, lr.typeId, +lr.startDate.slice(0, 4));
  if (!b) return;
  b.taken = Math.max(0, b.taken + (delta.taken ?? 0));
  b.pending = Math.max(0, b.pending + (delta.pending ?? 0));
}

/** Approved leave marks the matching time-entry days `justified` (creating them when absent). */
function justifyEntries(draft: D, lr: LeaveRequest): void {
  const emp = draft.employees[lr.employeeId];
  if (!emp) return;
  const schedule = draft.workSchedules[emp.workScheduleId];
  const holidays = holidaysFor(draft, emp.siteId);
  for (const date of leaveDates(lr, holidays)) {
    const slot = scheduleDay(schedule, date);
    if (!slot) continue;
    let e = Object.values(draft.timeEntries).find((x) => x.employeeId === lr.employeeId && x.date === date);
    if (!e) {
      const id = newId("te");
      draft.timeEntries[id] = {
        id, siteId: emp.siteId, employeeId: emp.id, date, expectedStart: slot.start, expectedEnd: slot.end, breakMinutes: slot.breakMinutes,
        source: "manual", status: "justified", anomalies: [], corrections: [],
      };
      e = draft.timeEntries[id];
    }
    if (e) reevaluate(draft, e);
  }
}

/** After an approved leave is cancelled: future placeholder days disappear, past days are re-evaluated. */
function unjustifyEntries(draft: D, lr: LeaveRequest): void {
  const now = today();
  for (const e of Object.values(draft.timeEntries)) {
    if (e.employeeId !== lr.employeeId || e.date < lr.startDate || e.date > lr.endDate) continue;
    if (e.date > now && !e.clockIn && !e.clockOut && e.source === "manual") delete draft.timeEntries[e.id];
    else reevaluate(draft, e);
  }
}

export interface LeaveInput {
  employeeId: Id;
  typeId: Id;
  startDate: ISODate;
  endDate: ISODate;
  days: number;
  reason?: string;
  documentName?: string;
}

export function submitLeave(user: User, input: LeaveInput): ActionResult & { id?: Id } {
  const db = getDB();
  const emp = db.employees[input.employeeId];
  if (!emp || user.employeeId !== emp.id || input.days <= 0 || input.endDate < input.startDate) return { ok: false, error: "invalid" };
  const clash = findOverlap(Object.values(db.leaveRequests), emp.id, input.startDate, input.endDate);
  if (clash) return { ok: false, error: "overlap", detail: clash.id };
  const id = newId("lv");
  const skipSite = can(user, "leave.approve.site", emp.siteId);
  const lr: LeaveRequest = {
    id, siteId: emp.siteId, employeeId: emp.id, typeId: input.typeId, startDate: input.startDate, endDate: input.endDate, days: input.days,
    status: "submitted", approvals: buildApprovals(skipSite), submittedAt: nowISO(),
  };
  if (input.reason?.trim()) lr.reason = input.reason.trim();
  const first = lr.approvals[0];
  const firstPerm = first && stepPermission(first);
  const approvers = firstPerm ? recipients(firstPerm, emp.siteId, user.id) : [];
  const res = commit(
    user,
    { perm: "leave.request_self", action: "leave.submit", entityType: "leaveRequest", entityId: id, siteId: emp.siteId, after: lr, meta: input.documentName ? { document: input.documentName } : undefined },
    (draft) => {
      draft.leaveRequests[id] = lr;
      adjustBalance(draft, lr, { pending: lr.days });
      notifyAll(draft, approvers, {
        type: "leave.submitted",
        title: { key: "hr.notif.leaveSubmittedTitle" },
        body: { key: "hr.notif.leaveSubmittedBody", params: { name: fullName(emp), from: dmy(lr.startDate), to: dmy(lr.endDate), days: lr.days } },
        link: `/hr/leave/view/?id=${id}`,
      });
    },
  );
  return res.ok ? { ...res, id } : res;
}

export function decideLeaveRequest(user: User, id: Id, decision: "approved" | "rejected", comment?: string): ActionResult {
  const db = getDB();
  const lr = db.leaveRequests[id];
  const step = lr && currentStep(lr);
  const perm = step && stepPermission(step);
  if (!lr || !step || !perm) return { ok: false, error: "invalid" };
  if (user.employeeId === lr.employeeId) return { ok: false, error: "blocked" };
  const next = decideLeave(lr, { decision, actorId: user.id, at: nowISO(), comment });
  if (!next) return { ok: false, error: "invalid" };
  const emp = db.employees[lr.employeeId];
  const requester = userOfEmployee(db, lr.employeeId);
  const nextStep = next.approvals.find((a) => a.decision === "pending");
  const nextPerm = next.status === "manager_approved" && nextStep ? stepPermission(nextStep) : undefined;
  const nextApprovers = nextPerm ? recipients(nextPerm, lr.siteId, user.id) : [];
  const params = { name: emp ? fullName(emp) : "", from: dmy(lr.startDate), to: dmy(lr.endDate), days: lr.days };
  return commit(
    user,
    {
      perm,
      action: decision === "approved" ? `leave.approve.${step.role === "site_manager" ? "site" : "hr"}` : "leave.reject",
      entityType: "leaveRequest",
      entityId: id,
      siteId: lr.siteId,
      before: { status: lr.status },
      after: { status: next.status, step: step.step },
      reason: comment?.trim() || undefined,
    },
    (draft) => {
      const d = draft.leaveRequests[id];
      if (!d) return;
      d.approvals = next.approvals;
      d.status = next.status;
      if (next.status === "approved") {
        adjustBalance(draft, lr, { pending: -lr.days, taken: lr.days });
        justifyEntries(draft, { ...lr, ...next });
      }
      if (next.status === "rejected") adjustBalance(draft, lr, { pending: -lr.days });
      notifyAll(draft, nextApprovers, {
        type: "leave.submitted",
        title: { key: "hr.notif.leaveNextStepTitle" },
        body: { key: "hr.notif.leaveSubmittedBody", params },
        link: `/hr/leave/view/?id=${id}`,
      });
      if (requester && requester !== user.id) {
        const key = next.status === "approved" ? "leaveApproved" : next.status === "rejected" ? "leaveRejected" : "leaveProgress";
        appendNotification(draft, {
          userId: requester,
          type: `leave.${next.status}`,
          title: { key: `hr.notif.${key}Title` },
          body: { key: `hr.notif.${key}Body`, params },
          link: "/me/leave/",
          severity: next.status === "rejected" ? "warning" : "info",
        });
      }
    },
  );
}

export function cancelLeave(user: User, id: Id, reason: string): ActionResult {
  const db = getDB();
  const lr = db.leaveRequests[id];
  if (!lr) return { ok: false, error: "invalid" };
  const isRequester = user.employeeId === lr.employeeId;
  const isHr = can(user, "leave.approve.hr", lr.siteId);
  const policy = cancelPolicy(lr, { isRequester, isHr });
  if (!policy.allowed || (policy.reasonRequired && !reason.trim())) return { ok: false, error: "invalid" };
  const wasApproved = lr.status === "approved";
  const wasPending = PENDING_LEAVE.includes(lr.status);
  const requester = userOfEmployee(db, lr.employeeId);
  const emp = db.employees[lr.employeeId];
  return commit(
    user,
    {
      perm: isRequester && !wasApproved ? "leave.request_self" : "leave.approve.hr",
      action: "leave.cancel",
      entityType: "leaveRequest",
      entityId: id,
      siteId: lr.siteId,
      before: { status: lr.status },
      after: { status: "cancelled" },
      reason: reason.trim() || undefined,
    },
    (draft) => {
      const d = draft.leaveRequests[id];
      if (!d) return;
      d.status = "cancelled";
      if (reason.trim()) d.cancelReason = reason.trim();
      if (wasPending) adjustBalance(draft, lr, { pending: -lr.days });
      if (wasApproved) {
        adjustBalance(draft, lr, { taken: -lr.days });
        unjustifyEntries(draft, lr);
      }
      if (requester && requester !== user.id) {
        appendNotification(draft, {
          userId: requester,
          type: "leave.cancelled",
          title: { key: "hr.notif.leaveCancelledTitle" },
          body: { key: "hr.notif.leaveCancelledBody", params: { name: emp ? fullName(emp) : "", from: dmy(lr.startDate), to: dmy(lr.endDate), days: lr.days } },
          link: "/me/leave/",
          severity: "warning",
        });
      }
    },
  );
}

/** HR justifies an anomaly day with a leave recorded directly as approved (HR step only). */
export function justifyWithLeave(user: User, entryId: Id, typeId: Id, reason: string): ActionResult {
  const db = getDB();
  const entry = db.timeEntries[entryId];
  if (!entry || !reason.trim() || !db.leaveTypes[typeId]) return { ok: false, error: "invalid" };
  if (isLockedFor(db, entry.siteId, entry.date)) return { ok: false, error: "locked" };
  if (findOverlap(Object.values(db.leaveRequests), entry.employeeId, entry.date, entry.date)) return { ok: false, error: "overlap" };
  const id = newId("lv");
  const at = nowISO();
  const lr: LeaveRequest = {
    id, siteId: entry.siteId, employeeId: entry.employeeId, typeId, startDate: entry.date, endDate: entry.date, days: 1, reason: reason.trim(),
    status: "approved", submittedAt: at, approvals: [{ step: 1, role: "hr_manager", actorId: user.id, decision: "approved", at, comment: reason.trim() }],
  };
  return commit(
    user,
    { perm: "leave.approve.hr", action: "leave.justify_absence", entityType: "leaveRequest", entityId: id, siteId: entry.siteId, after: lr, reason: reason.trim(), meta: { entryId } },
    (draft) => {
      draft.leaveRequests[id] = lr;
      adjustBalance(draft, lr, { taken: 1 });
      justifyEntries(draft, lr);
    },
  );
}

// ───────────── Payroll ─────────────

const payrollEditPerm = (user: User, siteId: Id): Permission => (can(user, "payroll.validate_hr", siteId) ? "payroll.validate_hr" : "payroll.check_site");

/** Open anomalies, pending time corrections and data gaps of a site/month (blocking issues). */
export function periodIssues(db: DB, siteId: Id, month: string): { anomalies: TimeEntry[]; pendingTime: TimeEntry[] } {
  const now = today();
  const entries = Object.values(db.timeEntries).filter((e) => e.siteId === siteId && e.date.startsWith(month) && e.date <= now);
  return {
    anomalies: entries.filter((e) => e.status === "anomaly"),
    pendingTime: entries.filter((e) => e.corrections.some((c) => c.status === "pending")),
  };
}

function refreshCost(draft: D, line: Draft<PayrollLine>): void {
  const contract = draft.contracts[draft.employees[line.employeeId]?.currentContractId ?? ""];
  if (!contract) return;
  line.indicativeCostMillimes = indicativeCost({
    grossMillimes: contract.grossMonthlyMillimes,
    weeklyHours: contract.weeklyHours,
    overtimeHours: line.overtimeHours,
    unpaidDays: line.unpaidLeaveDays + line.unjustifiedAbsenceDays,
    bonuses: line.bonuses,
    deductions: line.deductions,
  }).cost;
}

export function recomputePeriod(user: User, periodId: Id): ActionResult & { lines?: number } {
  const db = getDB();
  const period = db.payrollPeriods[periodId];
  if (!period || !canRecompute(period.status)) return { ok: false, error: "invalid" };
  const now = today();
  const asOf = period.month < now.slice(0, 7) ? monthEnd(period.month) : addDays(now, -1);
  const holidays = holidaysFor(db, period.siteId);
  const employees = Object.values(db.employees).filter((e) => onPayroll(e, period.siteId, period.month));
  const prevMonth = (() => {
    const [y, m] = period.month.split("-").map(Number) as [number, number];
    return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
  })();
  const prevPeriod = Object.values(db.payrollPeriods).find((p) => p.siteId === period.siteId && p.month === prevMonth);
  const existing = Object.values(db.payrollLines).filter((l) => l.periodId === periodId);
  const computedAt = nowISO();
  return {
    ...commit(
      user,
      {
        perm: payrollEditPerm(user, period.siteId),
        action: "payroll.recompute",
        entityType: "payrollPeriod",
        entityId: periodId,
        siteId: period.siteId,
        meta: { ruleVersion: HR_RULES.version, lines: employees.length, month: period.month },
      },
      (draft) => {
        const keep = new Set<Id>();
        for (const emp of employees) {
          const contract = draft.contracts[emp.currentContractId];
          if (!contract) continue;
          const prev = existing.find((l) => l.employeeId === emp.id);
          const carried = prev ?? (prevPeriod ? Object.values(db.payrollLines).find((l) => l.periodId === prevPeriod.id && l.employeeId === emp.id) : undefined);
          const bonuses = carried?.bonuses ?? [];
          const deductions = prev?.deductions ?? [];
          const leaves = Object.values(draft.leaveRequests)
            .filter((r) => r.employeeId === emp.id && r.status === "approved" && r.startDate <= monthEnd(period.month) && r.endDate >= `${period.month}-01`)
            .flatMap((request) => {
              const type = draft.leaveTypes[request.typeId];
              return type ? [{ request, type }] : [];
            });
          const c = computePayrollLine({
            month: period.month,
            asOf,
            employee: emp,
            contract,
            schedule: draft.workSchedules[emp.workScheduleId],
            holidays,
            entries: Object.values(draft.timeEntries).filter((e) => e.employeeId === emp.id && e.date.startsWith(period.month)),
            leaves,
            bonuses,
            deductions,
          });
          const id = prev?.id ?? `pl_${emp.id.slice(4)}_${period.month.replace("-", "")}`;
          keep.add(id);
          draft.payrollLines[id] = {
            id, periodId, siteId: period.siteId, employeeId: emp.id,
            expectedHours: c.expectedHours, workedHours: c.workedHours, overtimeHours: c.overtimeHours,
            justifiedAbsenceDays: c.justifiedAbsenceDays, unjustifiedAbsenceDays: c.unjustifiedAbsenceDays, paidLeaveDays: c.paidLeaveDays,
            sickDays: c.sickDays, unpaidLeaveDays: c.unpaidLeaveDays, trainingDays: c.trainingDays,
            bonuses: bonuses.map((b) => ({ ...b })), deductions: deductions.map((b) => ({ ...b })),
            indicativeCostMillimes: c.indicativeCostMillimes, anomalies: c.anomalies, sourceLeaveIds: c.sourceLeaveIds,
            status: lineStatusFor(period.status), corrections: prev?.corrections.map((x) => ({ ...x })) ?? [], computedAt,
          };
        }
        for (const l of existing) if (!keep.has(l.id)) delete draft.payrollLines[l.id];
      },
    ),
    lines: employees.length,
  };
}

export function transitionPeriod(user: User, periodId: Id, to: PayrollStatus, comment?: string): ActionResult {
  const db = getDB();
  const period = db.payrollPeriods[periodId];
  if (!period || to === "open") return { ok: false, error: "invalid" };
  const lines = Object.values(db.payrollLines).filter((l) => l.periodId === periodId);
  const issues = periodIssues(db, period.siteId, period.month);
  const check = checkTransition(period, to, {
    lines: lines.length,
    openAnomalies: issues.anomalies.length,
    pendingCorrections: issues.pendingTime.length + lines.reduce((s, l) => s + l.corrections.filter((c) => c.status === "pending").length, 0),
  });
  if (!check.ok) return { ok: false, error: "blocked", detail: check.reason };
  const notifyPerm: Permission | undefined = to === "site_checked" ? "payroll.validate_hr" : to === "hr_validated" ? "payroll.check_site" : undefined;
  const targets = notifyPerm ? recipients(notifyPerm, period.siteId, user.id) : [];
  const site = db.sites[period.siteId];
  return commit(
    user,
    { perm: TRANSITION_PERMISSION[to], action: `payroll.${to}`, entityType: "payrollPeriod", entityId: periodId, siteId: period.siteId, before: { status: period.status }, after: { status: to }, reason: comment?.trim() || undefined },
    (draft) => {
      const p = draft.payrollPeriods[periodId];
      if (!p) return;
      p.status = to;
      p.transitions.push({ to, by: user.id, at: nowISO(), ...(comment?.trim() ? { comment: comment.trim() } : {}) });
      for (const l of Object.values(draft.payrollLines)) if (l.periodId === periodId) l.status = lineStatusFor(to);
      notifyAll(draft, targets, {
        type: "payroll.transition",
        title: { key: to === "site_checked" ? "hr.notif.periodCheckedTitle" : "hr.notif.periodValidatedTitle" },
        body: { key: "hr.notif.periodBody", params: { site: site?.code ?? "", month: `${period.month.slice(5, 7)}/${period.month.slice(0, 4)}` } },
        link: `/hr/payroll/period/?id=${periodId}`,
      });
    },
  );
}

export function reopenPeriod(user: User, periodId: Id, reason: string): ActionResult {
  const period = getDB().payrollPeriods[periodId];
  const prev = period && previousPayrollStatus(period.status);
  if (!period || !prev || !reason.trim()) return { ok: false, error: "invalid" };
  return commit(
    user,
    { perm: "payroll.reopen", action: "payroll.reopen", entityType: "payrollPeriod", entityId: periodId, siteId: period.siteId, before: { status: period.status }, after: { status: prev }, reason: reason.trim() },
    (draft) => {
      const p = draft.payrollPeriods[periodId];
      if (!p) return;
      p.status = prev;
      p.transitions.push({ to: prev, by: user.id, at: nowISO(), comment: reason.trim() });
      for (const l of Object.values(draft.payrollLines)) if (l.periodId === periodId) l.status = lineStatusFor(prev);
    },
  );
}

export function addPayrollItem(user: User, lineId: Id, kind: "bonuses" | "deductions", label: string, amountMillimes: number, reason: string): ActionResult {
  const db = getDB();
  const line = db.payrollLines[lineId];
  const period = line && db.payrollPeriods[line.periodId];
  if (!line || !period || !label.trim() || amountMillimes <= 0) return { ok: false, error: "invalid" };
  if (isPayrollLocked(period.status)) return { ok: false, error: "locked" };
  if (period.status !== "open" && !reason.trim()) return { ok: false, error: "invalid" };
  const item = { label: label.trim(), amountMillimes: Math.round(amountMillimes) };
  return commit(
    user,
    { perm: payrollEditPerm(user, line.siteId), action: `payroll.item.add`, entityType: "payrollLine", entityId: lineId, siteId: line.siteId, after: { kind, ...item }, reason: reason.trim() || undefined },
    (draft) => {
      const l = draft.payrollLines[lineId];
      if (!l) return;
      l[kind].push(item);
      refreshCost(draft, l);
    },
  );
}

export function removePayrollItem(user: User, lineId: Id, kind: "bonuses" | "deductions", index: number, reason: string): ActionResult {
  const db = getDB();
  const line = db.payrollLines[lineId];
  const period = line && db.payrollPeriods[line.periodId];
  const item = line?.[kind][index];
  if (!line || !period || !item) return { ok: false, error: "invalid" };
  if (isPayrollLocked(period.status)) return { ok: false, error: "locked" };
  if (period.status !== "open" && !reason.trim()) return { ok: false, error: "invalid" };
  return commit(
    user,
    { perm: payrollEditPerm(user, line.siteId), action: "payroll.item.remove", entityType: "payrollLine", entityId: lineId, siteId: line.siteId, before: { kind, ...item }, reason: reason.trim() || undefined },
    (draft) => {
      const l = draft.payrollLines[lineId];
      if (!l) return;
      l[kind].splice(index, 1);
      refreshCost(draft, l);
    },
  );
}

/** Post-validation correction (workflow A): always recorded as pending, approved by HR. */
export function requestLineCorrection(user: User, lineId: Id, field: CorrectableField, after: number, reason: string): ActionResult {
  const db = getDB();
  const line = db.payrollLines[lineId];
  const period = line && db.payrollPeriods[line.periodId];
  if (!line || !period || !isCorrectableField(field) || !reason.trim() || !Number.isFinite(after) || after < 0) return { ok: false, error: "invalid" };
  if (!isPayrollLocked(period.status)) return { ok: false, error: "invalid" };
  const emp = db.employees[line.employeeId];
  const approvers = recipients("payroll.validate_hr", line.siteId, user.id);
  const c: Correction = { field, before: line[field], after, reason: reason.trim(), by: user.id, at: nowISO(), status: "pending" };
  return commit(
    user,
    { perm: payrollEditPerm(user, line.siteId), action: "payroll.correction.request", entityType: "payrollLine", entityId: lineId, siteId: line.siteId, before: { [field]: line[field] }, after: { [field]: after }, reason: reason.trim() },
    (draft) => {
      draft.payrollLines[lineId]?.corrections.push(c);
      notifyAll(draft, approvers, {
        type: "payroll.correction",
        title: { key: "hr.notif.lineCorrectionTitle" },
        body: { key: "hr.notif.lineCorrectionBody", params: { name: emp ? fullName(emp) : "", month: `${period.month.slice(5, 7)}/${period.month.slice(0, 4)}` } },
        link: `/hr/payroll/period/?id=${period.id}&line=${lineId}`,
        severity: "warning",
      });
    },
  );
}

export function decideLineCorrection(user: User, lineId: Id, index: number, decision: "approved" | "rejected"): ActionResult {
  const line = getDB().payrollLines[lineId];
  const c = line?.corrections[index];
  if (!line || !c || c.status !== "pending" || !isCorrectableField(c.field)) return { ok: false, error: "invalid" };
  const field = c.field;
  return commit(
    user,
    {
      perm: "payroll.validate_hr",
      action: decision === "approved" ? "payroll.correction.approve" : "payroll.correction.reject",
      entityType: "payrollLine",
      entityId: lineId,
      siteId: line.siteId,
      before: { [field]: c.before },
      after: { [field]: c.after },
      reason: c.reason,
    },
    (draft) => {
      const l = draft.payrollLines[lineId];
      const dc = l?.corrections[index];
      if (!l || !dc) return;
      dc.status = decision;
      dc.approvedBy = user.id;
      if (decision === "approved" && typeof dc.after === "number") {
        l[field] = dc.after;
        refreshCost(draft, l);
      }
      if (c.by !== user.id) {
        appendNotification(draft, {
          userId: c.by,
          type: "payroll.correction",
          title: { key: decision === "approved" ? "hr.notif.correctionApprovedTitle" : "hr.notif.correctionRejectedTitle" },
          body: { key: "hr.notif.lineCorrectionDecidedBody" },
          link: `/hr/payroll/period/?id=${line.periodId}&line=${lineId}`,
        });
      }
    },
  );
}

// ───────────── Employees ─────────────

export interface EmployeeInput {
  firstName: string;
  lastName: string;
  gender: "f" | "m";
  birthDate: ISODate;
  cin: string;
  phone: string;
  email: string;
  address: string;
  emergencyContact: string;
  siteId: Id;
  departmentId: Id;
  position: LocalizedText;
  managerEmployeeId?: Id;
  workScheduleId: Id;
  hireDate: ISODate;
  contract: { type: ContractType; startDate: ISODate; endDate?: ISODate; trialEndDate?: ISODate; weeklyHours: number; grossMonthlyMillimes: number };
  documents: Omit<DocumentRef, "id" | "uploadedAt" | "uploadedBy">[];
}

export function createEmployee(user: User, input: EmployeeInput): ActionResult & { id?: Id } {
  const db = getDB();
  const site = db.sites[input.siteId];
  if (!site) return { ok: false, error: "invalid" };
  const id = newId("emp");
  const contractId = newId("ctr");
  const matricule = nextMatricule(site.code, +input.hireDate.slice(0, 4), Object.values(db.employees).map((e) => e.matricule));
  const at = nowISO();
  const emp: Employee = {
    id, siteId: input.siteId, departmentId: input.departmentId, matricule, firstName: input.firstName.trim(), lastName: input.lastName.trim(),
    gender: input.gender, birthDate: input.birthDate, cin: input.cin.trim(), phone: input.phone.trim(), email: input.email.trim(), address: input.address.trim(),
    position: input.position, hireDate: input.hireDate, status: "active", currentContractId: contractId, workScheduleId: input.workScheduleId,
    documents: input.documents.map((d) => ({ ...d, id: newId("doc"), uploadedAt: at, uploadedBy: user.id })),
    emergencyContact: input.emergencyContact.trim(),
  };
  if (input.managerEmployeeId) emp.managerEmployeeId = input.managerEmployeeId;
  const contract: Contract = { id: contractId, employeeId: id, ...input.contract, status: "active" };
  const res = commit(
    user,
    { perm: "employee.manage", action: "employee.create", entityType: "employee", entityId: id, siteId: input.siteId, after: { matricule, name: fullName(emp), contract: contract.type } },
    (draft) => {
      draft.employees[id] = emp;
      draft.contracts[contractId] = contract;
    },
  );
  return res.ok ? { ...res, id } : res;
}

export function transferEmployee(user: User, employeeId: Id, to: { siteId: Id; departmentId: Id; effectiveDate: ISODate }, reason: string): ActionResult {
  const emp = getDB().employees[employeeId];
  if (!emp || !reason.trim()) return { ok: false, error: "invalid" };
  if (!can(user, "employee.manage", to.siteId)) return { ok: false, error: "forbidden" };
  return commit(
    user,
    {
      perm: "employee.manage",
      action: "employee.transfer",
      entityType: "employee",
      entityId: employeeId,
      siteId: emp.siteId,
      before: { siteId: emp.siteId, departmentId: emp.departmentId },
      after: { siteId: to.siteId, departmentId: to.departmentId, effectiveDate: to.effectiveDate },
      reason: reason.trim(),
    },
    (draft) => {
      const e = draft.employees[employeeId];
      if (!e) return;
      e.siteId = to.siteId;
      e.departmentId = to.departmentId;
      // Planned entries from the effective date follow the employee.
      for (const te of Object.values(draft.timeEntries)) if (te.employeeId === employeeId && te.date >= to.effectiveDate) te.siteId = to.siteId;
    },
  );
}

export function exitEmployee(user: User, employeeId: Id, endDate: ISODate, reason: string): ActionResult {
  const emp = getDB().employees[employeeId];
  if (!emp || !reason.trim()) return { ok: false, error: "invalid" };
  return commit(
    user,
    { perm: "employee.manage", action: "employee.exit", entityType: "employee", entityId: employeeId, siteId: emp.siteId, before: { status: emp.status }, after: { status: "left", endDate }, reason: reason.trim() },
    (draft) => {
      const e = draft.employees[employeeId];
      if (!e) return;
      e.status = "left";
      e.endDate = endDate;
      const c = draft.contracts[e.currentContractId];
      if (c) {
        c.status = "ended";
        c.endDate = endDate;
      }
    },
  );
}

export function addContract(user: User, employeeId: Id, input: EmployeeInput["contract"], reason: string): ActionResult {
  const emp = getDB().employees[employeeId];
  if (!emp) return { ok: false, error: "invalid" };
  const id = newId("ctr");
  return commit(
    user,
    { perm: "employee.manage", action: "contract.create", entityType: "employee", entityId: employeeId, siteId: emp.siteId, after: { contractId: id, ...input }, reason: reason.trim() || undefined },
    (draft) => {
      const e = draft.employees[employeeId];
      if (!e) return;
      const prev = draft.contracts[e.currentContractId];
      if (prev && prev.status === "active") {
        prev.status = "ended";
        if (!prev.endDate || prev.endDate >= input.startDate) prev.endDate = addDays(input.startDate, -1);
      }
      draft.contracts[id] = { id, employeeId, ...input, status: "active" };
      e.currentContractId = id;
    },
  );
}

export function addEmployeeDocument(user: User, employeeId: Id, doc: Omit<DocumentRef, "id" | "uploadedAt" | "uploadedBy">): ActionResult {
  const emp = getDB().employees[employeeId];
  if (!emp) return { ok: false, error: "invalid" };
  const full: DocumentRef = { ...doc, id: newId("doc"), uploadedAt: nowISO(), uploadedBy: user.id };
  return commit(
    user,
    { perm: "employee.manage", action: "employee.document.add", entityType: "employee", entityId: employeeId, siteId: emp.siteId, after: { name: doc.name, category: doc.category } },
    (draft) => {
      draft.employees[employeeId]?.documents.push(full);
    },
  );
}
