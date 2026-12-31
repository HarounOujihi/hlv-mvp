// KPI engine (plans/08 §1). Pure functions over a DB snapshot: no React, no clock.
// Every value is computed on the sites passed in `sites` only; callers pass the user's scope.
// Ratios are aggregated as Σnumerator / Σdenominator, never as averages of averages [REC-04].
import { addDays, addMonths, diffDays, eachDay, localParts, minutesOf, monthEnd, monthOf, monthStart, weekday } from "@/lib/dates";
import type { SiteScope } from "../permissions";
import type {
  B2BRequest, B2BStatus, DB, Employee, Id, ISODate, ISODateTime, KpiDefinition, KpiUnit, LessonProgress, Session, TimeEntry,
} from "../types";
import { SEAT_STATUSES, lessonsOfCourse, slotMinutes } from "./training";

export const KPI_KEYS = [
  "hr.headcount", "hr.absence_rate", "hr.presence_rate", "hr.leave_days", "hr.overtime_hours", "hr.open_anomalies", "hr.payroll_cost_validated",
  "trn.sessions_planned", "trn.sessions_delivered", "trn.fill_rate", "trn.attendance_rate", "trn.completion_rate", "trn.learners_trained",
  "trn.training_hours", "trn.cancellations", "trn.b2b_sessions", "trn.b2b_pipeline", "trn.satisfaction", "trn.lms_progress", "trn.trainer_cost",
] as const;

export type KpiKey = (typeof KPI_KEYS)[number];

export type KpiAggregation = "sum" | "ratio" | "distinct";

export interface KpiMeta {
  unit: KpiUnit;
  aggregation: KpiAggregation;
  higherIsBetter: boolean;
  domain: "hr" | "training";
  /** Drill-down list for the KPI (filtered by the destination page's own scope). */
  sourceRoute: string;
  /** Collections the KPI is computed from (shown in the definition popover). */
  sources: string[];
}

export const KPI_META: Record<KpiKey, KpiMeta> = {
  "hr.headcount": { unit: "count", aggregation: "sum", higherIsBetter: true, domain: "hr", sourceRoute: "/hr/employees/", sources: ["Employee"] },
  "hr.absence_rate": { unit: "pct", aggregation: "ratio", higherIsBetter: false, domain: "hr", sourceRoute: "/hr/time/", sources: ["TimeEntry", "LeaveRequest"] },
  "hr.presence_rate": { unit: "pct", aggregation: "ratio", higherIsBetter: true, domain: "hr", sourceRoute: "/hr/time/", sources: ["TimeEntry"] },
  "hr.leave_days": { unit: "days", aggregation: "sum", higherIsBetter: false, domain: "hr", sourceRoute: "/hr/leave/", sources: ["LeaveRequest"] },
  "hr.overtime_hours": { unit: "hours", aggregation: "sum", higherIsBetter: false, domain: "hr", sourceRoute: "/hr/time/", sources: ["TimeEntry"] },
  "hr.open_anomalies": { unit: "count", aggregation: "sum", higherIsBetter: false, domain: "hr", sourceRoute: "/hr/time/", sources: ["TimeEntry"] },
  "hr.payroll_cost_validated": { unit: "tnd", aggregation: "sum", higherIsBetter: false, domain: "hr", sourceRoute: "/hr/payroll/", sources: ["PayrollLine"] },
  "trn.sessions_planned": { unit: "count", aggregation: "sum", higherIsBetter: true, domain: "training", sourceRoute: "/training/sessions/", sources: ["Session", "SessionSlot"] },
  "trn.sessions_delivered": { unit: "count", aggregation: "sum", higherIsBetter: true, domain: "training", sourceRoute: "/training/sessions/", sources: ["Session"] },
  "trn.fill_rate": { unit: "pct", aggregation: "ratio", higherIsBetter: true, domain: "training", sourceRoute: "/training/sessions/", sources: ["Enrollment", "Session"] },
  "trn.attendance_rate": { unit: "pct", aggregation: "ratio", higherIsBetter: true, domain: "training", sourceRoute: "/training/sessions/", sources: ["Attendance", "SessionSlot"] },
  "trn.completion_rate": { unit: "pct", aggregation: "ratio", higherIsBetter: true, domain: "training", sourceRoute: "/training/sessions/", sources: ["Enrollment"] },
  "trn.learners_trained": { unit: "count", aggregation: "distinct", higherIsBetter: true, domain: "training", sourceRoute: "/training/learners/", sources: ["Enrollment"] },
  "trn.training_hours": { unit: "hours", aggregation: "sum", higherIsBetter: true, domain: "training", sourceRoute: "/training/planning/", sources: ["SessionSlot"] },
  "trn.cancellations": { unit: "count", aggregation: "sum", higherIsBetter: false, domain: "training", sourceRoute: "/training/sessions/", sources: ["Session", "SessionSlot"] },
  "trn.b2b_sessions": { unit: "count", aggregation: "sum", higherIsBetter: true, domain: "training", sourceRoute: "/training/b2b/", sources: ["Session"] },
  "trn.b2b_pipeline": { unit: "count", aggregation: "sum", higherIsBetter: true, domain: "training", sourceRoute: "/training/b2b/", sources: ["B2BRequest"] },
  "trn.satisfaction": { unit: "score", aggregation: "ratio", higherIsBetter: true, domain: "training", sourceRoute: "/training/sessions/", sources: ["Evaluation"] },
  "trn.lms_progress": { unit: "pct", aggregation: "ratio", higherIsBetter: true, domain: "training", sourceRoute: "/training/learners/", sources: ["LessonProgress"] },
  "trn.trainer_cost": { unit: "tnd", aggregation: "sum", higherIsBetter: false, domain: "training", sourceRoute: "/training/trainers/", sources: ["SessionSlot", "Trainer"] },
};

// ───────────── Query / result ─────────────
export interface KpiQuery {
  sites: SiteScope;
  from: ISODate;
  to: ISODate;
  /** Business "today": time data is only expected for closed days (< asOf); snapshots are taken at min(to, asOf). */
  asOf?: ISODate;
  /** HR KPIs only: restrict to these departments. */
  departmentIds?: ReadonlySet<Id>;
  /** Training KPIs only: restrict to sessions of these activities (B2B requests count as `b2b`). HR KPIs ignore it. */
  activities?: ReadonlySet<Session["activity"]>;
}

export type MissingReason =
  | { code: "time_import_missing"; siteId: Id; dates: ISODate[] }
  | { code: "attendance_not_taken"; siteId: Id; count: number }
  | { code: "payroll_not_validated"; siteId: Id; months: string[] }
  | { code: "no_data" };

export interface KpiResult {
  key: KpiKey;
  value: number | null;
  num?: number;
  den?: number;
  /** Distinct members (distinct-union KPIs only). */
  ids?: Id[];
  /** 0..1 — share of the expected data that is present (= coverage.covered / coverage.expected when known). */
  completeness: number;
  /** Units behind `completeness` (site-days, done slots, payroll periods) so consolidation stays exact. */
  coverage?: { covered: number; expected: number };
  missingReasons: MissingReason[];
  sourceRoute: string;
  /** Secondary figure (B2B pipeline: estimated amount in millimes). */
  amountMillimes?: number;
}

// ───────────── Helpers ─────────────
const inSites = (sites: SiteScope, siteId: Id | null | undefined): boolean => sites === "all" || (siteId != null && sites.has(siteId));

/** Business-local date of an ISO timestamp (seed uses +01:00, runtime may write Z). */
export function localDateOf(ts: ISODateTime): ISODate {
  return /[+-]01:00$/.test(ts) ? ts.slice(0, 10) : localParts(Date.parse(ts)).date;
}

const minDate = (a: ISODate, b: ISODate): ISODate => (a < b ? a : b);
const maxDate = (a: ISODate, b: ISODate): ISODate => (a > b ? a : b);

/** Snapshot day for stock KPIs (headcount, pipeline). */
function snapshotDay(q: KpiQuery): ISODate {
  return q.asOf ? minDate(q.to, q.asOf) : q.to;
}

function memo<K extends object, V>(cache: WeakMap<K, V>, key: K, build: () => V): V {
  let v = cache.get(key);
  if (v === undefined) {
    v = build();
    cache.set(key, v);
  }
  return v;
}

interface TimeIndex {
  byEmpDate: Map<string, TimeEntry>;
  siteDays: Map<Id, Set<ISODate>>;
}
const timeCache = new WeakMap<DB["timeEntries"], TimeIndex>();
function timeIndex(db: DB): TimeIndex {
  return memo(timeCache, db.timeEntries, () => {
    const byEmpDate = new Map<string, TimeEntry>();
    const siteDays = new Map<Id, Set<ISODate>>();
    for (const e of Object.values(db.timeEntries)) {
      byEmpDate.set(`${e.employeeId}|${e.date}`, e);
      let s = siteDays.get(e.siteId);
      if (!s) siteDays.set(e.siteId, (s = new Set()));
      s.add(e.date);
    }
    return { byEmpDate, siteDays };
  });
}

const holidayCache = new WeakMap<DB["holidays"], WeakMap<DB["sites"], Map<Id, Set<ISODate>>>>();
function holidaysOf(db: DB, siteId: Id): ReadonlySet<ISODate> {
  const bySites = memo(holidayCache, db.holidays, () => new WeakMap<DB["sites"], Map<Id, Set<ISODate>>>());
  const bySite = memo(bySites, db.sites, () => new Map<Id, Set<ISODate>>());
  let set = bySite.get(siteId);
  if (!set) {
    set = new Set(db.sites[siteId]?.settings.localHolidays ?? []);
    for (const h of Object.values(db.holidays)) if (!h.siteId || h.siteId === siteId) set.add(h.date);
    bySite.set(siteId, set);
  }
  return set;
}

const scheduleCache = new WeakMap<DB["workSchedules"], Map<Id, number[]>>();
/** Scheduled minutes per ISO weekday (index 1..7) for a work schedule. */
function scheduleMinutes(db: DB, scheduleId: Id): number[] {
  const bySchedule = memo(scheduleCache, db.workSchedules, () => new Map<Id, number[]>());
  let mins = bySchedule.get(scheduleId);
  if (!mins) {
    mins = Array.from({ length: 8 }, () => 0);
    for (const day of db.workSchedules[scheduleId]?.days ?? []) mins[day.weekday] = Math.max(0, minutesOf(day.end) - minutesOf(day.start) - day.breakMinutes);
    bySchedule.set(scheduleId, mins);
  }
  return mins;
}

function minutesOn(db: DB, emp: Employee, d: ISODate, wd: number): number {
  if (d < emp.hireDate || (emp.endDate && d > emp.endDate)) return 0;
  const m = scheduleMinutes(db, emp.workScheduleId)[wd] ?? 0;
  return m && !holidaysOf(db, emp.siteId).has(d) ? m : 0;
}

/** Scheduled minutes for an employee on a date (0 = not expected to work). */
export function expectedMinutes(db: DB, emp: Employee, d: ISODate): number {
  return minutesOn(db, emp, d, weekday(d));
}

function employeesIn(db: DB, q: KpiQuery): Employee[] {
  return Object.values(db.employees).filter((e) => inSites(q.sites, e.siteId) && (!q.departmentIds || q.departmentIds.has(e.departmentId)));
}

// ───────────── HR: time-based aggregate ─────────────
interface TimeAgg {
  expectedMin: number;
  absentMin: number;
  presentMin: number;
  overtimeMin: number;
  expectedSiteDays: number;
  coveredSiteDays: number;
  missing: Map<Id, ISODate[]>;
}

/** Keyed on the whole snapshot: any change (entries, employees, schedules, holidays) yields a new DB object. */
const aggCache = new WeakMap<DB, Map<string, TimeAgg>>();

/** A site-day is "expected" when ≥ 1 of its employees is scheduled; it is "covered" when the site has ≥ 1 time entry that day. */
function timeAggregate(db: DB, q: KpiQuery): TimeAgg {
  // Time data is only expected for closed days (before asOf).
  const end = q.asOf ? minDate(q.to, addDays(q.asOf, -1)) : q.to;
  const cacheKey = `${q.from}|${end}|${q.sites === "all" ? "*" : [...q.sites].sort().join(",")}|${q.departmentIds ? [...q.departmentIds].sort().join(",") : "*"}`;
  const cache = memo(aggCache, db, () => new Map<string, TimeAgg>());
  const hit = cache.get(cacheKey);
  if (hit) return hit;

  const idx = timeIndex(db);
  const agg: TimeAgg = { expectedMin: 0, absentMin: 0, presentMin: 0, overtimeMin: 0, expectedSiteDays: 0, coveredSiteDays: 0, missing: new Map() };
  cache.set(cacheKey, agg);
  if (end < q.from) return agg;
  const days = eachDay(q.from, end).map((d) => ({ d, wd: weekday(d) }));
  const siteExpected = new Map<Id, Set<ISODate>>();
  // Expected site-days are a property of the whole site (an import covers every department).
  for (const emp of Object.values(db.employees)) {
    if (!inSites(q.sites, emp.siteId)) continue;
    let set = siteExpected.get(emp.siteId);
    for (const { d, wd } of days) {
      if (minutesOn(db, emp, d, wd) === 0) continue;
      if (!set) siteExpected.set(emp.siteId, (set = new Set()));
      set.add(d);
    }
  }
  for (const [siteId, set] of siteExpected) {
    const covered = idx.siteDays.get(siteId);
    const missing: ISODate[] = [];
    for (const d of set) {
      agg.expectedSiteDays++;
      if (covered?.has(d)) agg.coveredSiteDays++;
      else missing.push(d);
    }
    if (missing.length) agg.missing.set(siteId, missing.sort());
  }
  for (const emp of employeesIn(db, q)) {
    const covered = idx.siteDays.get(emp.siteId);
    for (const { d, wd } of days) {
      const dayMin = minutesOn(db, emp, d, wd);
      if (dayMin === 0 || !covered?.has(d)) continue;
      agg.expectedMin += dayMin;
      const e = idx.byEmpDate.get(`${emp.id}|${d}`);
      if (!e?.clockIn) {
        agg.absentMin += dayMin;
        continue;
      }
      if (!e.clockOut) {
        agg.presentMin += dayMin;
        continue;
      }
      const worked = minutesOf(e.clockOut) - minutesOf(e.clockIn) - e.breakMinutes;
      agg.presentMin += Math.min(dayMin, Math.max(0, worked));
      if (e.anomalies.includes("overtime")) agg.overtimeMin += Math.max(0, worked - dayMin);
    }
  }
  return agg;
}

function timeCoverage(agg: TimeAgg): Pick<KpiResult, "completeness" | "coverage" | "missingReasons"> {
  return {
    completeness: agg.expectedSiteDays ? agg.coveredSiteDays / agg.expectedSiteDays : 1,
    coverage: { covered: agg.coveredSiteDays, expected: agg.expectedSiteDays },
    missingReasons: [...agg.missing].map(([siteId, dates]) => ({ code: "time_import_missing" as const, siteId, dates })),
  };
}

// ───────────── Training helpers ─────────────
const NOT_RUN: Partial<Record<Session["status"], true>> = { cancelled: true, draft: true };

function sessionsIn(db: DB, q: KpiQuery): Session[] {
  return Object.values(db.sessions).filter((s) => inSites(q.sites, s.siteId) && (!q.activities || q.activities.has(s.activity)));
}

const progressCache = new WeakMap<DB["lessonProgress"], Map<Id, LessonProgress[]>>();
function progressByEnrollment(db: DB): Map<Id, LessonProgress[]> {
  return memo(progressCache, db.lessonProgress, () => {
    const m = new Map<Id, LessonProgress[]>();
    for (const p of Object.values(db.lessonProgress)) {
      const l = m.get(p.enrollmentId);
      if (l) l.push(p);
      else m.set(p.enrollmentId, [p]);
    }
    return m;
  });
}

/** Status of a B2B request at the end of `day` (from its history). */
export function b2bStatusAt(r: B2BRequest, day: ISODate): B2BStatus | null {
  if (localDateOf(r.createdAt) > day) return null;
  let status: B2BStatus | null = null;
  for (const h of [...r.history].sort((a, b) => a.at.localeCompare(b.at))) if (localDateOf(h.at) <= day) status = h.status;
  return status ?? (r.history.length ? "new" : r.status);
}

export const B2B_OPEN: Record<B2BStatus, boolean> = {
  new: true, qualifying: true, proposal_sent: true, accepted: true, scheduled: true, in_delivery: true, delivered: false, closed: false, lost: false,
};
export const B2B_FUNNEL: B2BStatus[] = ["new", "qualifying", "proposal_sent", "accepted", "scheduled", "in_delivery", "delivered", "closed", "lost"];

export interface B2BFunnelStep {
  status: B2BStatus;
  count: number;
  amountMillimes: number;
}

/** Requests by status at `asOf` (funnel). */
export function b2bFunnel(db: DB, sites: SiteScope, asOf: ISODate): B2BFunnelStep[] {
  const out = new Map<B2BStatus, { count: number; amountMillimes: number }>(B2B_FUNNEL.map((s) => [s, { count: 0, amountMillimes: 0 }]));
  for (const r of Object.values(db.b2bRequests)) {
    if (!inSites(sites, r.siteId)) continue;
    const st = b2bStatusAt(r, asOf);
    const slot = st && out.get(st);
    if (!slot) continue;
    slot.count++;
    slot.amountMillimes += r.estimatedAmountMillimes ?? 0;
  }
  return B2B_FUNNEL.map((status) => ({ status, ...(out.get(status) ?? { count: 0, amountMillimes: 0 }) }));
}

// ───────────── Engine ─────────────
function result(key: KpiKey, partial: Omit<KpiResult, "key" | "sourceRoute" | "completeness" | "missingReasons"> & Partial<Pick<KpiResult, "completeness" | "missingReasons">>): KpiResult {
  return { key, sourceRoute: KPI_META[key].sourceRoute, completeness: 1, missingReasons: [], ...partial };
}

function ratioResult(key: KpiKey, num: number, den: number, extra: Partial<KpiResult> = {}): KpiResult {
  const missing = extra.missingReasons ?? [];
  return result(key, { num, den, value: den > 0 ? num / den : null, ...extra, missingReasons: den > 0 ? missing : [...missing, { code: "no_data" }] });
}

export function computeKpi(db: DB, key: KpiKey, q: KpiQuery): KpiResult {
  const { from, to, sites } = q;
  /** Activity filter for records attached to a session (slots, attendance, evaluations). */
  const activityOk = (sessionId: Id): boolean => {
    if (!q.activities) return true;
    const a = db.sessions[sessionId]?.activity;
    return !!a && q.activities.has(a);
  };
  const inPeriod = (d: ISODate) => d >= from && d <= to;
  switch (key) {
    case "hr.headcount": {
      const day = snapshotDay(q);
      const n = employeesIn(db, q).filter((e) => e.hireDate <= day && (!e.endDate || e.endDate >= day) && e.status !== "left").length;
      return result(key, { value: n });
    }
    case "hr.absence_rate":
    case "hr.presence_rate": {
      const agg = timeAggregate(db, q);
      const num = key === "hr.absence_rate" ? agg.absentMin / 60 : agg.presentMin / 60;
      return ratioResult(key, num, agg.expectedMin / 60, timeCoverage(agg));
    }
    case "hr.overtime_hours": {
      const agg = timeAggregate(db, q);
      const cov = timeCoverage(agg);
      if (agg.expectedMin > 0) return result(key, { value: agg.overtimeMin / 60, ...cov });
      return result(key, { value: null, ...cov, missingReasons: [...(cov.missingReasons ?? []), { code: "no_data" }] });
    }
    case "hr.open_anomalies": {
      const agg = timeAggregate(db, q);
      const end = snapshotDay(q);
      const emps = new Set(employeesIn(db, q).map((e) => e.id));
      const n = Object.values(db.timeEntries).filter((e) => e.status === "anomaly" && e.date >= from && e.date <= end && emps.has(e.employeeId)).length;
      return result(key, { value: n, ...timeCoverage(agg) });
    }
    case "hr.leave_days": {
      const emps = new Map(employeesIn(db, q).map((e) => [e.id, e]));
      let days = 0;
      for (const r of Object.values(db.leaveRequests)) {
        const emp = emps.get(r.employeeId);
        if (r.status !== "approved" || !emp || r.endDate < from || r.startDate > to) continue;
        if (r.startDate >= from && r.endDate <= to) {
          days += r.days;
          continue;
        }
        const count = (a: ISODate, b: ISODate) => eachDay(a, b).filter((d) => expectedMinutes(db, emp, d) > 0).length;
        const full = count(r.startDate, r.endDate);
        if (full > 0) days += (r.days * count(maxDate(r.startDate, from), minDate(r.endDate, to))) / full;
      }
      return result(key, { value: Math.round(days * 10) / 10 });
    }
    case "hr.payroll_cost_validated": {
      const months = monthsBetween(from, to).filter((m) => !q.asOf || monthStart(m) <= q.asOf);
      const validated = new Set<Id>();
      const pending = new Map<Id, string[]>();
      let expected = 0;
      for (const p of Object.values(db.payrollPeriods)) {
        if (!inSites(sites, p.siteId) || !months.includes(p.month)) continue;
        expected++;
        if (p.status === "hr_validated" || p.status === "sent_to_payroll" || p.status === "archived") validated.add(p.id);
        else pending.set(p.siteId, [...(pending.get(p.siteId) ?? []), p.month]);
      }
      const deptEmps = q.departmentIds ? new Set(employeesIn(db, q).map((e) => e.id)) : null;
      let cost = 0;
      for (const l of Object.values(db.payrollLines)) if (validated.has(l.periodId) && (!deptEmps || deptEmps.has(l.employeeId))) cost += l.indicativeCostMillimes;
      const missingReasons: MissingReason[] = [...pending].map(([siteId, ms]) => ({ code: "payroll_not_validated" as const, siteId, months: ms.sort() }));
      if (!validated.size) missingReasons.push({ code: "no_data" });
      return result(key, { value: validated.size ? cost : null, completeness: expected ? validated.size / expected : 1, coverage: { covered: validated.size, expected }, missingReasons });
    }
    case "trn.sessions_planned": {
      const withSlot = new Set<Id>();
      for (const s of Object.values(db.slots)) if (s.status !== "cancelled" && inPeriod(s.date) && inSites(sites, s.siteId)) withSlot.add(s.sessionId);
      const n = sessionsIn(db, q).filter((s) => !NOT_RUN[s.status] && withSlot.has(s.id)).length;
      return result(key, { value: n });
    }
    case "trn.sessions_delivered": {
      const n = sessionsIn(db, q).filter((s) => (s.status === "completed" || s.status === "closed") && inPeriod(s.endDate)).length;
      return result(key, { value: n });
    }
    case "trn.fill_rate": {
      const sessions = sessionsIn(db, q).filter((s) => !NOT_RUN[s.status] && inPeriod(s.startDate));
      const ids = new Set(sessions.map((s) => s.id));
      let num = 0;
      for (const e of Object.values(db.enrollments)) if (ids.has(e.sessionId) && SEAT_STATUSES[e.status]) num++;
      return ratioResult(key, num, sessions.reduce((a, s) => a + s.capacity, 0));
    }
    case "trn.attendance_rate": {
      const done = new Map<Id, Id>();
      for (const s of Object.values(db.slots)) if (s.status === "done" && inPeriod(s.date) && inSites(sites, s.siteId) && activityOk(s.sessionId)) done.set(s.id, s.siteId);
      const withRecords = new Set<Id>();
      let num = 0;
      let den = 0;
      for (const a of Object.values(db.attendance)) {
        if (!done.has(a.slotId)) continue;
        withRecords.add(a.slotId);
        den++;
        if (a.status === "present" || a.status === "late") num++;
      }
      const notTaken = new Map<Id, number>();
      for (const [slotId, siteId] of done) if (!withRecords.has(slotId)) notTaken.set(siteId, (notTaken.get(siteId) ?? 0) + 1);
      const missingReasons: MissingReason[] = [...notTaken].map(([siteId, count]) => ({ code: "attendance_not_taken" as const, siteId, count }));
      return ratioResult(key, num, den, { completeness: done.size ? withRecords.size / done.size : 1, coverage: { covered: withRecords.size, expected: done.size }, missingReasons });
    }
    case "trn.completion_rate": {
      const ids = new Set(sessionsIn(db, q).filter((s) => inPeriod(s.endDate)).map((s) => s.id));
      let num = 0;
      let den = 0;
      for (const e of Object.values(db.enrollments)) {
        if (!ids.has(e.sessionId)) continue;
        if (e.status === "completed") num++;
        if (e.status === "completed" || e.status === "failed") den++;
      }
      return ratioResult(key, num, den);
    }
    case "trn.learners_trained": {
      const ids = new Set(sessionsIn(db, q).filter((s) => inPeriod(s.endDate)).map((s) => s.id));
      const learners = new Set<Id>();
      for (const e of Object.values(db.enrollments)) if (ids.has(e.sessionId) && e.status === "completed") learners.add(e.learnerId);
      return result(key, { value: learners.size, ids: [...learners].sort() });
    }
    case "trn.training_hours": {
      let min = 0;
      for (const s of Object.values(db.slots)) if (s.status === "done" && inPeriod(s.date) && inSites(sites, s.siteId) && activityOk(s.sessionId)) min += slotMinutes(s);
      return result(key, { value: min / 60 });
    }
    case "trn.cancellations": {
      const cancelled = sessionsIn(db, q).filter((s) => s.status === "cancelled" && inPeriod(s.startDate));
      const cancelledIds = new Set(Object.values(db.sessions).filter((s) => s.status === "cancelled").map((s) => s.id));
      let slots = 0;
      for (const s of Object.values(db.slots)) if (s.status === "cancelled" && inPeriod(s.date) && inSites(sites, s.siteId) && !cancelledIds.has(s.sessionId) && activityOk(s.sessionId)) slots++;
      return result(key, { value: cancelled.length + slots });
    }
    case "trn.b2b_sessions": {
      const n = sessionsIn(db, q).filter((s) => !NOT_RUN[s.status] && (s.companyId || s.b2bRequestId) && s.startDate <= to && s.endDate >= from).length;
      return result(key, { value: n });
    }
    case "trn.b2b_pipeline": {
      const day = snapshotDay(q);
      let n = 0;
      let amount = 0;
      if (q.activities && !q.activities.has("b2b")) return result(key, { value: 0, amountMillimes: 0 });
      for (const r of Object.values(db.b2bRequests)) {
        if (!inSites(sites, r.siteId)) continue;
        const st = b2bStatusAt(r, day);
        if (!st || !B2B_OPEN[st]) continue;
        n++;
        amount += r.estimatedAmountMillimes ?? 0;
      }
      return result(key, { value: n, amountMillimes: amount });
    }
    case "trn.satisfaction": {
      let num = 0;
      let den = 0;
      for (const ev of Object.values(db.evaluations)) {
        const s = db.sessions[ev.sessionId];
        if (!s || !inSites(sites, s.siteId) || !activityOk(s.id) || !inPeriod(localDateOf(ev.submittedAt))) continue;
        num += ev.ratings.overall;
        den++;
      }
      return ratioResult(key, num, den);
    }
    case "trn.lms_progress": {
      const sessions = new Map(sessionsIn(db, q).filter((s) => s.startDate <= to && s.endDate >= from).map((s) => [s.id, s]));
      const required = new Map<Id, Id[]>();
      const progress = progressByEnrollment(db);
      let num = 0;
      let den = 0;
      for (const e of Object.values(db.enrollments)) {
        const s = sessions.get(e.sessionId);
        if (!s || e.status !== "in_progress") continue;
        let req = required.get(s.courseId);
        if (!req) required.set(s.courseId, (req = lessonsOfCourse(db, s.courseId).filter((l) => l.required).map((l) => l.id)));
        if (!req.length) continue;
        const done = new Set((progress.get(e.id) ?? []).filter((p) => p.status === "completed").map((p) => p.lessonId));
        num += req.filter((id) => done.has(id)).length / req.length;
        den++;
      }
      return ratioResult(key, num, den);
    }
    case "trn.trainer_cost": {
      let cost = 0;
      for (const s of Object.values(db.slots)) {
        if (s.status !== "done" || !inPeriod(s.date) || !inSites(sites, s.siteId) || !activityOk(s.sessionId)) continue;
        const tr = db.trainers[s.trainerId];
        if (tr?.type === "external" && tr.hourlyRateMillimes) cost += (slotMinutes(s) / 60) * tr.hourlyRateMillimes;
      }
      return result(key, { value: Math.round(cost) });
    }
  }
}

/** Combine per-site results with the KPI's aggregation rule (sum, Σnum/Σden, distinct union). */
export function combineKpi(key: KpiKey, parts: KpiResult[]): KpiResult {
  const meta = KPI_META[key];
  const missingReasons = parts.flatMap((p) => p.missingReasons.filter((r) => r.code !== "no_data"));
  let completeness = 1;
  let coverage: KpiResult["coverage"];
  if (parts.length && parts.every((p) => p.coverage)) {
    const covered = parts.reduce((a, p) => a + (p.coverage?.covered ?? 0), 0);
    const expected = parts.reduce((a, p) => a + (p.coverage?.expected ?? 0), 0);
    coverage = { covered, expected };
    completeness = expected ? covered / expected : 1;
  } else if (parts.length) {
    completeness = Math.min(...parts.map((p) => p.completeness));
  }
  const base = { key, sourceRoute: meta.sourceRoute, completeness, missingReasons, ...(coverage ? { coverage } : {}) };
  if (meta.aggregation === "ratio") {
    const num = parts.reduce((a, p) => a + (p.num ?? 0), 0);
    const den = parts.reduce((a, p) => a + (p.den ?? 0), 0);
    return { ...base, num, den, value: den > 0 ? num / den : null, missingReasons: den > 0 ? missingReasons : [...missingReasons, { code: "no_data" }] };
  }
  if (meta.aggregation === "distinct") {
    const ids = [...new Set(parts.flatMap((p) => p.ids ?? []))].sort();
    return { ...base, value: ids.length, ids };
  }
  const known = parts.filter((p) => p.value != null);
  const amount = parts.some((p) => p.amountMillimes != null) ? parts.reduce((a, p) => a + (p.amountMillimes ?? 0), 0) : undefined;
  return {
    ...base,
    value: known.length ? known.reduce((a, p) => a + (p.value ?? 0), 0) : null,
    ...(amount != null ? { amountMillimes: amount } : {}),
    missingReasons: known.length ? missingReasons : [...missingReasons, { code: "no_data" }],
  };
}

/** One result per site plus the Total row combined with the rules above. */
export function computeKpiBySite(db: DB, key: KpiKey, siteIds: Id[], q: Omit<KpiQuery, "sites">): { bySite: Map<Id, KpiResult>; total: KpiResult } {
  const bySite = new Map(siteIds.map((id) => [id, computeKpi(db, key, { ...q, sites: new Set([id]) })]));
  return { bySite, total: combineKpi(key, [...bySite.values()]) };
}

// ───────────── Periods ─────────────
export type PeriodKind = "month" | "last_month" | "quarter" | "custom";

export interface Period {
  from: ISODate;
  to: ISODate;
}

export function monthsBetween(from: ISODate, to: ISODate): string[] {
  const out: string[] = [];
  for (let m = monthOf(from); m <= monthOf(to); m = addMonths(m, 1)) out.push(m);
  return out;
}

export function monthPeriod(month: string): Period {
  return { from: monthStart(month), to: monthEnd(month) };
}

export function periodOf(kind: PeriodKind, asOf: ISODate, custom?: Period): Period {
  const month = monthOf(asOf);
  switch (kind) {
    case "month":
      return monthPeriod(month);
    case "last_month":
      return monthPeriod(addMonths(month, -1));
    case "quarter": {
      const m = +month.slice(5, 7);
      const first = `${month.slice(0, 4)}-${String(m - ((m - 1) % 3)).padStart(2, "0")}`;
      return { from: monthStart(first), to: monthEnd(addMonths(first, 2)) };
    }
    case "custom":
      return custom && custom.from <= custom.to ? custom : monthPeriod(month);
  }
}

/** Same-length period just before `p` (whole calendar months shift by months). */
export function previousPeriod(p: Period): Period {
  const months = monthsBetween(p.from, p.to);
  const first = months[0];
  if (first && p.from === monthStart(first) && p.to === monthEnd(months[months.length - 1] ?? first)) {
    const start = addMonths(first, -months.length);
    return { from: monthStart(start), to: monthEnd(addMonths(start, months.length - 1)) };
  }
  const len = diffDays(p.to, p.from) + 1;
  return { from: addDays(p.from, -len), to: addDays(p.from, -1) };
}

/** The `n` months ending with `month` (oldest first). */
export function lastMonths(month: string, n: number): string[] {
  return Array.from({ length: n }, (_, i) => addMonths(month, i - n + 1));
}

/** Monthly series (one result per month, capped at `asOf`). */
export function kpiSeries(db: DB, key: KpiKey, q: Omit<KpiQuery, "from" | "to">, months: string[]): KpiResult[] {
  return months.map((m) => computeKpi(db, key, { ...q, ...monthPeriod(m) }));
}

/** Relative change vs a previous value (null when not comparable). */
export function delta(current: number | null, previous: number | null): number | null {
  if (current == null || previous == null || previous === 0) return null;
  return (current - previous) / Math.abs(previous);
}

// ───────────── Targets & thresholds ─────────────
/** Target for the scope and period: summed for additive KPIs, averaged for ratios. Null when a site has none. */
export function kpiTarget(db: DB, key: KpiKey, sites: SiteScope, period: Period): number | null {
  const months = monthsBetween(period.from, period.to);
  const targets = Object.values(db.targets).filter((t) => t.kpiKey === key && months.includes(t.month) && inSites(sites, t.siteId));
  if (!targets.length) return null;
  const siteIds = new Set(targets.map((t) => t.siteId));
  if (sites !== "all" && [...sites].some((s) => db.sites[s]?.status === "active" && !siteIds.has(s))) return null;
  const additive = KPI_META[key].aggregation !== "ratio";
  const total = targets.reduce((a, t) => a + t.value, 0);
  return additive ? total : total / targets.length;
}

export type TargetStatus = "ok" | "warn" | "crit";

/** Status vs target: within tolerance (5 pts for %, 10 % otherwise) = warn. */
export function targetStatus(key: KpiKey, value: number | null, target: number | null): TargetStatus | null {
  if (value == null || target == null) return null;
  const meta = KPI_META[key];
  const gap = meta.higherIsBetter ? value - target : target - value;
  if (gap >= 0) return "ok";
  const tolerance = meta.unit === "pct" ? 0.05 : meta.unit === "score" ? 0.3 : Math.abs(target) * 0.1;
  return -gap <= tolerance ? "warn" : "crit";
}

/** Status vs the definition thresholds (warn/crit with direction). */
export function thresholdStatus(def: KpiDefinition | undefined, value: number | null): TargetStatus | null {
  const th = def?.thresholds;
  if (!th || value == null) return null;
  if (th.direction === "higher_is_better") return value < th.crit ? "crit" : value < th.warn ? "warn" : "ok";
  return value > th.crit ? "crit" : value > th.warn ? "warn" : "ok";
}
