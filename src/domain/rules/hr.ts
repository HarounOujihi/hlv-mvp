// HR rules (plans/07 — RH-01..05). Pure: no store, no clock, no i18n.
// Every threshold below is a configurable placeholder ("règle à confirmer", D-08).
import type {
  AnomalyType, Approval, Contract, Employee, HHmm, Id, ISODate, LeaveBalance, LeaveRequest, LeaveStatus, LeaveType,
  PayrollLine, PayrollPeriod, PayrollStatus, TimeEntry, WorkSchedule,
} from "../types";
import type { Permission } from "../permissions";
import { addMonths, diffDays, eachDay, minutesOf, monthEnd, monthStart, weekday, workingDays } from "../../lib/dates";

export const HR_RULES = {
  version: "rh-2027.01-placeholder",
  graceMinutes: 10,
  earlyLeaveMinutes: 10,
  overtimeThresholdMinutes: 15,
  accrualDaysPerMonth: 2,
  overtimeRate: 1.25,
  employerRate: 1.1657,
  unpaidDayDivisor: 26,
  contractEndingDays: 30,
  trialEndingDays: 15,
  mandatoryDocuments: ["contrat", "cin"] as readonly string[],
} as const;

const round1 = (n: number): number => Math.round(n * 10) / 10;

// ───────────── Time clocking ─────────────

/** Anomalies that keep an entry open until someone acts (late/overtime are informational). */
export const BLOCKING_ANOMALIES: readonly AnomalyType[] = ["missing_in", "missing_out", "early_leave", "unexpected_presence", "absent_unjustified"];

export function isBlocking(a: AnomalyType): boolean {
  return BLOCKING_ANOMALIES.includes(a);
}

export function scheduleDay(schedule: WorkSchedule | undefined, date: ISODate): WorkSchedule["days"][number] | undefined {
  return schedule?.days.find((d) => d.weekday === weekday(date));
}

type Clocks = Pick<TimeEntry, "expectedStart" | "expectedEnd" | "clockIn" | "clockOut" | "breakMinutes">;

/** Entries may omit their planned times: they then come from the employee's schedule for that weekday. */
export function withSchedule<T extends Pick<TimeEntry, "date" | "expectedStart" | "expectedEnd">>(e: T, schedule: WorkSchedule | undefined): T {
  if (e.expectedStart && e.expectedEnd) return e;
  const slot = scheduleDay(schedule, e.date);
  return slot ? { ...e, expectedStart: slot.start, expectedEnd: slot.end } : e;
}

/** Planned working minutes of an entry (présence attendue). */
export function expectedMinutes(e: Pick<TimeEntry, "expectedStart" | "expectedEnd" | "breakMinutes">): number {
  if (!e.expectedStart || !e.expectedEnd) return 0;
  return Math.max(0, minutesOf(e.expectedEnd) - minutesOf(e.expectedStart) - e.breakMinutes);
}

/** Clock-out in minutes, carried past midnight for late shifts ending before 06:00. */
function outMinutes(clockIn: HHmm, clockOut: HHmm): number {
  const out = minutesOf(clockOut);
  return out <= minutesOf(clockIn) && out < 6 * 60 ? out + 24 * 60 : out;
}

/** Clocked minutes minus the scheduled break (présence constatée). 0 when a clock event is missing. */
export function workedMinutes(e: Pick<TimeEntry, "clockIn" | "clockOut" | "breakMinutes">): number {
  if (!e.clockIn || !e.clockOut) return 0;
  const span = outMinutes(e.clockIn, e.clockOut) - minutesOf(e.clockIn);
  if (span <= 0) return 0;
  return Math.max(0, span - e.breakMinutes);
}

export interface DetectContext {
  /** Approved leave or public holiday on that day (absence justifiée). */
  justified: boolean;
  /** Business "now": entries of that date are still in progress, later dates are not evaluated. */
  asOf: { date: ISODate; minutes: number };
  graceMinutes?: number;
}

export function detectAnomalies(e: Clocks & { date: ISODate }, ctx: DetectContext): AnomalyType[] {
  if (e.date > ctx.asOf.date) return [];
  const grace = ctx.graceMinutes ?? HR_RULES.graceMinutes;
  const hasIn = !!e.clockIn;
  const hasOut = !!e.clockOut;
  const inProgress = e.date === ctx.asOf.date;
  if (ctx.justified || !e.expectedStart || !e.expectedEnd) return hasIn || hasOut ? ["unexpected_presence"] : [];

  const start = minutesOf(e.expectedStart);
  const end = minutesOf(e.expectedEnd);
  const out: AnomalyType[] = [];
  if (!hasIn && !hasOut) return inProgress ? [] : ["absent_unjustified"];
  if (!hasIn) return ["missing_in"];
  if (e.clockIn && minutesOf(e.clockIn) > start + grace) out.push("late");
  if (!hasOut) {
    if (!inProgress || ctx.asOf.minutes > end + grace) out.push("missing_out");
    return out;
  }
  if (e.clockIn && e.clockOut && outMinutes(e.clockIn, e.clockOut) < end - HR_RULES.earlyLeaveMinutes) out.push("early_leave");
  if (workedMinutes(e) > expectedMinutes(e) + HR_RULES.overtimeThresholdMinutes) out.push("overtime");
  return out;
}

export function entryStatus(anomalies: readonly AnomalyType[], opts: { justified: boolean; corrected: boolean }): TimeEntry["status"] {
  if (anomalies.some(isBlocking)) return "anomaly";
  if (opts.justified) return "justified";
  if (opts.corrected) return "corrected";
  return "ok";
}

export const HHMM_RE = /^([01]?\d|2[0-3])[:hH]([0-5]\d)$/;

/** "8:05" / "08h05" → "08:05"; null when invalid. */
export function normalizeTime(raw: string): HHmm | null {
  const m = HHMM_RE.exec(raw.trim());
  if (!m) return null;
  return `${(m[1] ?? "").padStart(2, "0")}:${m[2] ?? "00"}`;
}

/** "2027-01-12" or "12/01/2027" → ISO date; null when invalid. */
export function normalizeDate(raw: string): ISODate | null {
  const s = raw.trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  const fr = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
  const [y, m, d] = iso ? [+iso[1]!, +iso[2]!, +iso[3]!] : fr ? [+fr[3]!, +fr[2]!, +fr[1]!] : [0, 0, 0];
  if (!y || m < 1 || m > 12 || d < 1) return null;
  const date = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const back = new Date(`${date}T00:00:00Z`);
  return back.getUTCDate() === d ? date : null;
}

export type ImportErrorCode =
  | "columns" | "unknown_matricule" | "bad_date" | "bad_time" | "time_order" | "future_date"
  | "duplicate_row" | "already_exists" | "out_of_scope" | "wrong_site" | "not_employed";

export interface ImportRow {
  row: number;
  raw: string;
  matricule: string;
  date: ISODate | null;
  clockIn: HHmm | null;
  clockOut: HHmm | null;
  employeeId?: Id;
  siteId?: Id;
  /** Existing entry without any clock event that the import will complete. */
  existingEntryId?: Id;
  errors: { code: ImportErrorCode; value?: string }[];
}

export interface ImportLookup {
  employee(matricule: string): Pick<Employee, "id" | "siteId" | "hireDate" | "endDate"> | undefined;
  existing(employeeId: Id, date: ISODate): { id: Id; hasClock: boolean } | undefined;
  inScope(siteId: Id): boolean;
  targetSiteId: Id;
  today: ISODate;
}

export const IMPORT_HEADER = ["matricule", "date", "heure_entree", "heure_sortie"] as const;

/** Parse and validate `matricule;date;heure_entree;heure_sortie` rows (header optional, `;` or `,`). */
export function parseTimeCsv(text: string, lookup: ImportLookup): ImportRow[] {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  const out: ImportRow[] = [];
  const seen = new Set<string>();
  lines.forEach((line, idx) => {
    if (!line.trim()) return;
    const cells = line.split(line.includes(";") ? ";" : ",").map((c) => c.trim().replace(/^"|"$/g, ""));
    if (idx === 0 && cells[0]?.toLowerCase() === IMPORT_HEADER[0]) return;
    const r: ImportRow = { row: idx + 1, raw: line, matricule: cells[0] ?? "", date: null, clockIn: null, clockOut: null, errors: [] };
    out.push(r);
    if (cells.length < 3 || cells.length > 4) {
      r.errors.push({ code: "columns" });
      return;
    }
    r.date = normalizeDate(cells[1] ?? "");
    if (!r.date) r.errors.push({ code: "bad_date", value: cells[1] });
    else if (r.date > lookup.today) r.errors.push({ code: "future_date", value: r.date });
    r.clockIn = normalizeTime(cells[2] ?? "");
    if (!r.clockIn) r.errors.push({ code: "bad_time", value: cells[2] });
    const outRaw = cells[3] ?? "";
    if (outRaw) {
      r.clockOut = normalizeTime(outRaw);
      if (!r.clockOut) r.errors.push({ code: "bad_time", value: outRaw });
    }
    if (r.clockIn && r.clockOut && minutesOf(r.clockOut) <= minutesOf(r.clockIn)) r.errors.push({ code: "time_order", value: `${r.clockIn}–${r.clockOut}` });

    const emp = lookup.employee(r.matricule);
    if (!emp) {
      r.errors.push({ code: "unknown_matricule", value: r.matricule });
      return;
    }
    r.employeeId = emp.id;
    r.siteId = emp.siteId;
    if (!lookup.inScope(emp.siteId)) r.errors.push({ code: "out_of_scope", value: r.matricule });
    else if (emp.siteId !== lookup.targetSiteId) r.errors.push({ code: "wrong_site", value: r.matricule });
    if (!r.date) return;
    if (r.date < emp.hireDate || (emp.endDate && r.date > emp.endDate)) r.errors.push({ code: "not_employed", value: r.date });
    const key = `${emp.id}|${r.date}`;
    if (seen.has(key)) r.errors.push({ code: "duplicate_row", value: r.matricule });
    seen.add(key);
    const ex = lookup.existing(emp.id, r.date);
    if (ex?.hasClock) r.errors.push({ code: "already_exists", value: r.date });
    else if (ex) r.existingEntryId = ex.id;
  });
  return out;
}

// ───────────── Leave ─────────────

/** Requests that hold days (block overlaps, count as taken/pending). */
export const ACTIVE_LEAVE: readonly LeaveStatus[] = ["submitted", "manager_approved", "approved"];
export const PENDING_LEAVE: readonly LeaveStatus[] = ["submitted", "manager_approved"];

/** Working days requested (weekends + holidays excluded); half days remove 0.5 each. */
export function leaveDayCount(from: ISODate, to: ISODate, holidays: ReadonlySet<ISODate>, half: { start?: boolean; end?: boolean } = {}): number {
  if (to < from) return 0;
  const n = workingDays(from, to, holidays);
  if (n === 0) return 0;
  const isWorking = (d: ISODate) => weekday(d) <= 5 && !holidays.has(d);
  let days = n;
  if (half.start && isWorking(from)) days -= 0.5;
  if (half.end && isWorking(to) && from !== to) days -= 0.5;
  return Math.max(0.5, days);
}

/** Accrual placeholder: N days per started month of `year` up to `asOf`. */
export function accruedFor(year: number, asOf: ISODate): number {
  const y = +asOf.slice(0, 4);
  if (y < year) return 0;
  const months = y > year ? 12 : +asOf.slice(5, 7);
  return months * HR_RULES.accrualDaysPerMonth;
}

export interface BalanceView {
  entitled: number;
  taken: number;
  pending: number;
  /** Entitled − taken. */
  available: number;
  /** Available − pending (what is left once pending requests are approved). */
  projected: number;
}

export function balanceView(b: Pick<LeaveBalance, "opening" | "accrued" | "taken" | "pending">): BalanceView {
  const entitled = b.opening + b.accrued;
  const available = entitled - b.taken;
  return { entitled, taken: b.taken, pending: b.pending, available, projected: available - b.pending };
}

export function rangesOverlap(aStart: ISODate, aEnd: ISODate, bStart: ISODate, bEnd: ISODate): boolean {
  return aStart <= bEnd && bStart <= aEnd;
}

/** First active request of the employee overlapping [start, end] (overlap is blocked). */
export function findOverlap(requests: readonly LeaveRequest[], employeeId: Id, start: ISODate, end: ISODate, excludeId?: Id): LeaveRequest | undefined {
  return requests.find(
    (r) => r.employeeId === employeeId && r.id !== excludeId && ACTIVE_LEAVE.includes(r.status) && rangesOverlap(r.startDate, r.endDate, start, end),
  );
}

/** Colleagues (given ids) with active leave overlapping the request. */
export function teamOverlap(requests: readonly LeaveRequest[], colleagueIds: ReadonlySet<Id>, req: Pick<LeaveRequest, "employeeId" | "startDate" | "endDate">): LeaveRequest[] {
  return requests.filter(
    (r) => r.employeeId !== req.employeeId && colleagueIds.has(r.employeeId) && ACTIVE_LEAVE.includes(r.status) && rangesOverlap(r.startDate, r.endDate, req.startDate, req.endDate),
  );
}

export type ApprovalRole = "site_manager" | "hr_manager";

/** Default circuit (plans/07 §C): site manager → HR. */
export const DEFAULT_CIRCUIT: readonly ApprovalRole[] = ["site_manager", "hr_manager"];

export const STEP_PERMISSION: Record<ApprovalRole, Permission> = {
  site_manager: "leave.approve.site",
  hr_manager: "leave.approve.hr",
};

/** Initial approval steps; the site step is skipped when the requester is the site approver. */
export function buildApprovals(skipSiteStep: boolean): Approval[] {
  return DEFAULT_CIRCUIT.filter((r) => !(skipSiteStep && r === "site_manager")).map((role, i) => ({ step: i + 1, role, decision: "pending" }));
}

export function currentStep(lr: Pick<LeaveRequest, "status" | "approvals">): Approval | undefined {
  if (!PENDING_LEAVE.includes(lr.status)) return undefined;
  return lr.approvals.find((a) => a.decision === "pending");
}

export function stepPermission(a: Approval): Permission | undefined {
  return a.role === "site_manager" || a.role === "hr_manager" ? STEP_PERMISSION[a.role] : undefined;
}

/** Applies a decision on the current step. Returns null when no step is pending or a rejection has no comment. */
export function decideLeave(
  lr: Pick<LeaveRequest, "status" | "approvals">,
  d: { decision: "approved" | "rejected"; actorId: Id; at: string; comment?: string },
): { approvals: Approval[]; status: LeaveStatus } | null {
  const step = currentStep(lr);
  if (!step) return null;
  const comment = d.comment?.trim();
  if (d.decision === "rejected" && !comment) return null;
  const approvals = lr.approvals.map((a) =>
    a.step === step.step ? { ...a, decision: d.decision, actorId: d.actorId, at: d.at, ...(comment ? { comment } : {}) } : a,
  );
  if (d.decision === "rejected") return { approvals, status: "rejected" };
  const remaining = approvals.some((a) => a.decision === "pending");
  return { approvals, status: remaining ? "manager_approved" : "approved" };
}

/** Requester cancels before final approval; after approval only HR, with a reason. */
export function cancelPolicy(lr: Pick<LeaveRequest, "status">, who: { isRequester: boolean; isHr: boolean }): { allowed: boolean; reasonRequired: boolean } {
  if (lr.status === "draft" || PENDING_LEAVE.includes(lr.status)) return { allowed: who.isRequester || who.isHr, reasonRequired: !who.isRequester };
  if (lr.status === "approved") return { allowed: who.isHr, reasonRequired: true };
  return { allowed: false, reasonRequired: false };
}

/** Working days of a request (dates), used to justify time entries. */
export function leaveDates(lr: Pick<LeaveRequest, "startDate" | "endDate">, holidays: ReadonlySet<ISODate>): ISODate[] {
  return eachDay(lr.startDate, lr.endDate).filter((d) => weekday(d) <= 5 && !holidays.has(d));
}

// ───────────── Payroll ─────────────

export const PAYROLL_FLOW: readonly PayrollStatus[] = ["open", "site_checked", "hr_validated", "sent_to_payroll", "archived"];

export const TRANSITION_PERMISSION: Record<Exclude<PayrollStatus, "open">, Permission> = {
  site_checked: "payroll.check_site",
  hr_validated: "payroll.validate_hr",
  sent_to_payroll: "payroll.send",
  archived: "payroll.send",
};

export function nextPayrollStatus(s: PayrollStatus): Exclude<PayrollStatus, "open"> | undefined {
  const n = PAYROLL_FLOW[PAYROLL_FLOW.indexOf(s) + 1];
  return n === "open" ? undefined : n;
}

export function previousPayrollStatus(s: PayrollStatus): PayrollStatus | undefined {
  const i = PAYROLL_FLOW.indexOf(s);
  return i > 0 ? PAYROLL_FLOW[i - 1] : undefined;
}

/** Lines are locked from HR validation on. */
export function isPayrollLocked(s: PayrollStatus): boolean {
  return PAYROLL_FLOW.indexOf(s) >= PAYROLL_FLOW.indexOf("hr_validated");
}

export function canRecompute(s: PayrollStatus): boolean {
  return s === "open" || s === "site_checked";
}

export function lineStatusFor(s: PayrollStatus): PayrollLine["status"] {
  return s === "open" ? "draft" : s === "site_checked" ? "checked" : "validated";
}

export type TransitionBlock = "not_next" | "no_lines" | "open_anomalies" | "pending_corrections";

export function checkTransition(
  period: Pick<PayrollPeriod, "status">,
  to: PayrollStatus,
  ctx: { lines: number; openAnomalies: number; pendingCorrections: number },
): { ok: true } | { ok: false; reason: TransitionBlock } {
  if (nextPayrollStatus(period.status) !== to) return { ok: false, reason: "not_next" };
  if (to === "site_checked") {
    if (ctx.lines === 0) return { ok: false, reason: "no_lines" };
    if (ctx.openAnomalies > 0) return { ok: false, reason: "open_anomalies" };
  }
  if (to === "hr_validated" && ctx.openAnomalies > 0) return { ok: false, reason: "open_anomalies" };
  if ((to === "sent_to_payroll" || to === "hr_validated") && ctx.pendingCorrections > 0) return { ok: false, reason: "pending_corrections" };
  return { ok: true };
}

/** Line fields a post-validation correction may amend. */
export const CORRECTABLE_FIELDS = [
  "workedHours", "overtimeHours", "justifiedAbsenceDays", "unjustifiedAbsenceDays", "paidLeaveDays", "sickDays", "unpaidLeaveDays", "trainingDays",
] as const;
export type CorrectableField = (typeof CORRECTABLE_FIELDS)[number];

export function isCorrectableField(f: string): f is CorrectableField {
  return (CORRECTABLE_FIELDS as readonly string[]).includes(f);
}

export type LeaveBucket = "paid" | "sick" | "unpaid" | "training" | "unjustified" | "justified";

export function leaveBucket(code: string): LeaveBucket {
  switch (code) {
    case "CP": return "paid";
    case "MAL": return "sick";
    case "SS": return "unpaid";
    case "FORM": return "training";
    case "ABS_INJ": return "unjustified";
    default: return "justified";
  }
}

export type PayrollDayKind = "worked" | "leave" | "holiday" | "absent" | "anomaly" | "missing" | "future";

export interface PayrollDay {
  date: ISODate;
  kind: PayrollDayKind;
  expectedMin: number;
  workedMin: number;
  overtimeMin: number;
  entryId?: Id;
  leaveId?: Id;
  leaveBucket?: LeaveBucket;
}

export interface PayrollInput {
  month: string;
  /** Last day with known clock data (month in progress → today − 1). */
  asOf: ISODate;
  employee: Pick<Employee, "id" | "hireDate" | "endDate">;
  contract: Pick<Contract, "grossMonthlyMillimes" | "weeklyHours">;
  schedule: WorkSchedule | undefined;
  holidays: ReadonlySet<ISODate>;
  entries: readonly TimeEntry[];
  /** Approved requests of the employee overlapping the month, with their type. */
  leaves: readonly { request: LeaveRequest; type: Pick<LeaveType, "code"> }[];
  bonuses: readonly { amountMillimes: number }[];
  deductions: readonly { amountMillimes: number }[];
}

export type PayrollFigures = Pick<
  PayrollLine,
  | "expectedHours" | "workedHours" | "overtimeHours" | "justifiedAbsenceDays" | "unjustifiedAbsenceDays" | "paidLeaveDays" | "sickDays"
  | "unpaidLeaveDays" | "trainingDays" | "indicativeCostMillimes" | "anomalies" | "sourceLeaveIds"
>;

export interface PayrollComputation extends PayrollFigures {
  days: PayrollDay[];
  missingDays: number;
  anomalyEntryIds: Id[];
  grossMillimes: number;
  overtimeMillimes: number;
  absenceDeductionMillimes: number;
}

/** Indicative employer cost of a line (placeholder formula, not a payslip). */
export function indicativeCost(p: {
  grossMillimes: number; weeklyHours: number; overtimeHours: number; unpaidDays: number;
  bonuses: readonly { amountMillimes: number }[]; deductions: readonly { amountMillimes: number }[];
}): { cost: number; overtimeMillimes: number; absenceDeductionMillimes: number } {
  const hourly = p.weeklyHours > 0 ? p.grossMillimes / ((p.weeklyHours * 52) / 12) : 0;
  const overtimeMillimes = Math.round(hourly * HR_RULES.overtimeRate * p.overtimeHours);
  const absenceDeductionMillimes = Math.round((p.grossMillimes / HR_RULES.unpaidDayDivisor) * p.unpaidDays);
  const brut =
    p.grossMillimes + overtimeMillimes - absenceDeductionMillimes +
    p.bonuses.reduce((s, b) => s + b.amountMillimes, 0) - p.deductions.reduce((s, b) => s + b.amountMillimes, 0);
  return { cost: Math.round(Math.max(0, brut) * HR_RULES.employerRate), overtimeMillimes, absenceDeductionMillimes };
}

/** Rebuilds a payroll line from time entries + approved leave + holidays (plans/07 §D). */
export function computePayrollLine(input: PayrollInput): PayrollComputation {
  const from = monthStart(input.month);
  const to = monthEnd(input.month);
  const entries = new Map(input.entries.map((e) => [e.date, e]));
  const leaveOn = new Map<ISODate, { id: Id; bucket: LeaveBucket }>();
  const counts: Record<LeaveBucket, number> = { paid: 0, sick: 0, unpaid: 0, training: 0, unjustified: 0, justified: 0 };
  const sourceLeaveIds: Id[] = [];

  for (const { request, type } of input.leaves) {
    const bucket = leaveBucket(type.code);
    const inMonth = leaveDates(request, input.holidays).filter((d) => d >= from && d <= to && d >= input.employee.hireDate && (!input.employee.endDate || d <= input.employee.endDate));
    if (inMonth.length === 0) continue;
    sourceLeaveIds.push(request.id);
    for (const d of inMonth) leaveOn.set(d, { id: request.id, bucket });
    // Half days: a request fully inside the month counts its declared day total.
    const whole = request.startDate >= from && request.endDate <= to;
    counts[bucket] += whole ? Math.min(request.days, inMonth.length) : inMonth.length;
  }

  const days: PayrollDay[] = [];
  let expectedMin = 0;
  let workedMin = 0;
  let overtimeMin = 0;
  let unjustifiedEntries = 0;
  let missingDays = 0;
  const anomalyEntryIds: Id[] = [];

  for (const date of eachDay(from, to)) {
    if (date < input.employee.hireDate || (input.employee.endDate && date > input.employee.endDate)) continue;
    const slot = scheduleDay(input.schedule, date);
    const e = entries.get(date);
    if (!slot) {
      if (e && workedMinutes(e) > 0) {
        const w = workedMinutes(e);
        workedMin += w;
        overtimeMin += w;
        days.push({ date, kind: "worked", expectedMin: 0, workedMin: w, overtimeMin: w, entryId: e.id });
      }
      continue;
    }
    const dayExpected = Math.max(0, minutesOf(slot.end) - minutesOf(slot.start) - slot.breakMinutes);
    if (input.holidays.has(date)) {
      days.push({ date, kind: "holiday", expectedMin: 0, workedMin: 0, overtimeMin: 0 });
      continue;
    }
    expectedMin += dayExpected;
    const leave = leaveOn.get(date);
    if (leave) {
      days.push({ date, kind: "leave", expectedMin: dayExpected, workedMin: 0, overtimeMin: 0, leaveId: leave.id, leaveBucket: leave.bucket, entryId: e?.id });
      continue;
    }
    if (date > input.asOf && !(e?.clockIn && e.clockOut)) {
      days.push({ date, kind: "future", expectedMin: dayExpected, workedMin: 0, overtimeMin: 0, entryId: e?.id });
      continue;
    }
    if (!e) {
      missingDays++;
      days.push({ date, kind: "missing", expectedMin: dayExpected, workedMin: 0, overtimeMin: 0 });
      continue;
    }
    const w = workedMinutes(e);
    const ot = w > dayExpected + HR_RULES.overtimeThresholdMinutes ? w - dayExpected : 0;
    workedMin += w;
    overtimeMin += ot;
    if (e.status === "anomaly") anomalyEntryIds.push(e.id);
    const absent = e.anomalies.includes("absent_unjustified") && !e.clockIn && !e.clockOut;
    if (absent) unjustifiedEntries++;
    days.push({ date, kind: e.status === "anomaly" ? "anomaly" : absent ? "absent" : "worked", expectedMin: dayExpected, workedMin: w, overtimeMin: ot, entryId: e.id });
  }

  const overtimeHours = round1(overtimeMin / 60);
  const unjustified = counts.unjustified + unjustifiedEntries;
  const { cost, overtimeMillimes, absenceDeductionMillimes } = indicativeCost({
    grossMillimes: input.contract.grossMonthlyMillimes,
    weeklyHours: input.contract.weeklyHours,
    overtimeHours,
    unpaidDays: counts.unpaid + unjustified,
    bonuses: input.bonuses,
    deductions: input.deductions,
  });

  return {
    expectedHours: round1(expectedMin / 60),
    workedHours: round1(workedMin / 60),
    overtimeHours,
    justifiedAbsenceDays: counts.justified,
    unjustifiedAbsenceDays: unjustified,
    paidLeaveDays: counts.paid,
    sickDays: counts.sick,
    unpaidLeaveDays: counts.unpaid,
    trainingDays: counts.training,
    anomalies: anomalyEntryIds.length,
    sourceLeaveIds,
    indicativeCostMillimes: cost,
    days,
    missingDays,
    anomalyEntryIds,
    grossMillimes: input.contract.grossMonthlyMillimes,
    overtimeMillimes,
    absenceDeductionMillimes,
  };
}

/** Employees on the payroll of a site for a month (hired before its end, not gone before its start). */
export function onPayroll(e: Pick<Employee, "siteId" | "hireDate" | "endDate">, siteId: Id, month: string): boolean {
  return e.siteId === siteId && e.hireDate <= monthEnd(month) && (!e.endDate || e.endDate >= monthStart(month));
}

// ───────────── Employees ─────────────

export type ContractAlertKind = "contract_ending" | "trial_ending";

export interface ContractAlert {
  kind: ContractAlertKind;
  date: ISODate;
  daysLeft: number;
}

/** CDD/fixed-term ending ≤ 30 days, trial period ending ≤ 15 days. */
export function contractAlerts(c: Pick<Contract, "type" | "endDate" | "trialEndDate" | "status">, today: ISODate): ContractAlert[] {
  if (c.status !== "active") return [];
  const out: ContractAlert[] = [];
  if (c.endDate && c.type !== "cdi") {
    const left = diffDays(c.endDate, today);
    if (left >= 0 && left <= HR_RULES.contractEndingDays) out.push({ kind: "contract_ending", date: c.endDate, daysLeft: left });
  }
  if (c.trialEndDate) {
    const left = diffDays(c.trialEndDate, today);
    if (left >= 0 && left <= HR_RULES.trialEndingDays) out.push({ kind: "trial_ending", date: c.trialEndDate, daysLeft: left });
  }
  return out;
}

export function missingDocuments(e: Pick<Employee, "documents">): string[] {
  return HR_RULES.mandatoryDocuments.filter((cat) => !e.documents.some((d) => d.category === cat));
}

/** `{SITE}-{YYYY}-{seq}` with the next free sequence for that prefix. */
export function nextMatricule(siteCode: string, year: number, existing: readonly string[]): string {
  const prefix = `${siteCode}-${year}-`;
  let max = 0;
  for (const m of existing) if (m.startsWith(prefix)) max = Math.max(max, Number(m.slice(prefix.length)) || 0);
  return `${prefix}${String(max + 1).padStart(3, "0")}`;
}

const digits = (s: string) => s.replace(/\D/g, "").replace(/^216/, "");

/** Employees sharing the CIN or the phone number (duplicate check on creation). */
export function findDuplicates(employees: readonly Pick<Employee, "id" | "cin" | "phone">[], probe: { cin: string; phone: string }): Id[] {
  const cin = probe.cin.trim();
  const phone = digits(probe.phone);
  return employees.filter((e) => (cin && e.cin === cin) || (phone.length >= 8 && digits(e.phone) === phone)).map((e) => e.id);
}

/** Mask all but the last `visible` characters. */
export function mask(value: string, visible = 2): string {
  const v = value.trim();
  if (v.length <= visible) return "•".repeat(v.length);
  return `${"•".repeat(Math.min(6, v.length - visible))}${v.slice(-visible)}`;
}

// ───────────── Indicators (HR dashboard) ─────────────

/** Expected / worked / absent minutes of an entry. Absent = no clock at all on an expected day. */
export function presenceOf(e: TimeEntry, schedule: WorkSchedule | undefined): { expected: number; worked: number; absent: number } {
  const expected = expectedMinutes(withSchedule(e, schedule));
  const worked = workedMinutes(e);
  const absent = !e.clockIn && !e.clockOut && (e.status === "justified" || e.anomalies.includes("absent_unjustified")) ? expected : 0;
  return { expected, worked, absent };
}

export function monthsBetween(fromMonth: string, toMonth: string): string[] {
  const out: string[] = [];
  for (let m = fromMonth; m <= toMonth; m = addMonths(m, 1)) out.push(m);
  return out;
}
