// Rule-based assistant (plans/09). Deterministic insights over a READ-ONLY, already-scoped snapshot:
// the provider never receives data outside the user's scope [IA-03] and has no write handle [IA-02].
// Every text is a MessageRef (key + params) rendered in the viewer's language.
import { addDays, diffDays, eachDay, monthEnd, monthOf, startOfWeek } from "@/lib/dates";
import { normalizeSearch } from "@/lib/utils";
import { sitesFor, type Permission, type SiteScope } from "../permissions";
import type { DB, Id, ISODate, MessageRef, Session, User } from "../types";
import {
  computeKpi, delta, expectedMinutes, kpiTarget, lastMonths, monthPeriod, previousPeriod, type KpiKey, type KpiResult, type Period,
} from "./kpi";
import { allConflicts, contextFromDB, isOverridden, type Conflict, type ConflictRule } from "./conflicts";
import { seatsTaken } from "./training";

export const INSIGHT_RULES = [
  "data.missing_import", "trn.conflicts", "trn.low_fill", "trn.fill_vs_target", "hr.absence_spike", "hr.open_anomalies_before_close",
  "hr.consecutive_unjustified", "trn.low_attendance_learner", "trn.low_satisfaction", "trn.trainer_overload", "pil.cost_variance",
  "hr.contract_ending", "trn.quiz_hard_question", "data.duplicates",
] as const;
export type InsightRule = (typeof INSIGHT_RULES)[number];

export type InsightDomain = "training" | "hr" | "steering" | "data";
export type Severity = "info" | "warning" | "critical";
export type Confidence = "high" | "medium" | "low";

export interface SourceRef {
  label: MessageRef;
  href: string;
}

export interface Insight {
  id: string;
  rule: InsightRule;
  domain: InsightDomain;
  severity: Severity;
  title: MessageRef;
  body: MessageRef;
  sourceRefs: SourceRef[];
  confidence: Confidence;
  siteId?: Id;
}

export const INTENTS = ["synthese", "ecarts", "risques_formation", "rh_anomalies", "comparaison_sites", "qualite_donnees"] as const;
export type Intent = (typeof INTENTS)[number];

export interface AssistantAnswer {
  intent: Intent | null;
  paragraphs: MessageRef[];
  insights: Insight[];
  confidence: Confidence;
  sourceRefs: SourceRef[];
}

export interface SynthesisBullet {
  ref: MessageRef;
  href?: string;
  severity?: Severity;
}

// ───────────── Scope ─────────────
/** Permission gating each family of records the assistant may read. */
export const ACCESS_PERMS = {
  time: "time.read",
  employee: "employee.read",
  leave: "leave.read",
  payroll: "payroll.read",
  session: "session.read",
  learner: "learner.read",
  trainer: "trainer.read",
  b2b: "b2b.read",
} as const satisfies Record<string, Permission>;
export type AccessKey = keyof typeof ACCESS_PERMS;
export type Access = Record<AccessKey, SiteScope>;

export function intersectScope(a: SiteScope, b: SiteScope): SiteScope {
  if (a === "all") return b;
  if (b === "all") return a;
  return new Set([...a].filter((s) => b.has(s)));
}

const scopeEmpty = (s: SiteScope): boolean => s !== "all" && s.size === 0;
const inScope = (s: SiteScope, siteId: Id | null | undefined): boolean => s === "all" || (siteId != null && s.has(siteId));

/** Assistant scope (assistant.use ∩ site switcher) and per-domain read scopes for `user`. */
export function accessFor(user: User, activeSite: Id | "all"): { sites: SiteScope; access: Access } {
  let sites = sitesFor(user, "assistant.use");
  if (activeSite !== "all") sites = intersectScope(sites, new Set([activeSite]));
  const access = {} as Access;
  for (const k of Object.keys(ACCESS_PERMS) as AccessKey[]) access[k] = intersectScope(sitesFor(user, ACCESS_PERMS[k]), sites);
  return { sites, access };
}

function pick<T>(record: Record<Id, T>, keep: (r: T) => boolean): Record<Id, T> {
  const out: Record<Id, T> = {};
  for (const [id, r] of Object.entries(record)) if (keep(r)) out[id] = r;
  return out;
}

/**
 * Read-only copy of `db` restricted to what the user may read: each collection is filtered with the
 * permission of its domain (and the assistant scope). Accounts, audit and notifications are dropped.
 */
export function scopedSnapshot(db: DB, sites: SiteScope, access: Access): Readonly<DB> {
  const keepSite = (scope: SiteScope) => (r: { siteId: Id }) => inScope(scope, r.siteId);
  const all = (s: SiteScope) => s === "all";
  const employees = all(access.employee) ? db.employees : pick(db.employees, keepSite(access.employee));
  const sessions = all(access.session) ? db.sessions : pick(db.sessions, keepSite(access.session));
  const enrollments = all(access.session) ? db.enrollments : pick(db.enrollments, keepSite(access.session));
  return {
    ...db,
    users: {},
    audit: {},
    notifications: {},
    budgetLines: {},
    employees,
    contracts: all(access.employee) ? db.contracts : pick(db.contracts, (c) => !!employees[c.employeeId]),
    leaveBalances: all(access.employee) ? db.leaveBalances : pick(db.leaveBalances, (b) => !!employees[b.employeeId]),
    timeEntries: all(access.time) ? db.timeEntries : pick(db.timeEntries, keepSite(access.time)),
    timeImports: all(access.time) ? db.timeImports : pick(db.timeImports, keepSite(access.time)),
    leaveRequests: all(access.leave) ? db.leaveRequests : pick(db.leaveRequests, keepSite(access.leave)),
    payrollPeriods: all(access.payroll) ? db.payrollPeriods : pick(db.payrollPeriods, keepSite(access.payroll)),
    payrollLines: all(access.payroll) ? db.payrollLines : pick(db.payrollLines, keepSite(access.payroll)),
    sessions,
    slots: all(access.session) ? db.slots : pick(db.slots, keepSite(access.session)),
    enrollments,
    attendance: all(access.session) ? db.attendance : pick(db.attendance, (a) => !!sessions[a.sessionId]),
    evaluations: all(access.session) ? db.evaluations : pick(db.evaluations, (e) => !!sessions[e.sessionId]),
    lessonProgress: all(access.session) ? db.lessonProgress : pick(db.lessonProgress, (p) => !!enrollments[p.enrollmentId]),
    quizAttempts: all(access.session) ? db.quizAttempts : pick(db.quizAttempts, (q) => !!enrollments[q.enrollmentId]),
    certificates: all(access.session) ? db.certificates : pick(db.certificates, (c) => !!enrollments[c.enrollmentId]),
    rooms: all(access.session) ? db.rooms : pick(db.rooms, (r) => r.siteId === null || inScope(access.session, r.siteId)),
    learners: all(access.learner) ? db.learners : pick(db.learners, keepSite(access.learner)),
    trainers: all(access.trainer) ? db.trainers : pick(db.trainers, (t) => t.siteIds.some((s) => inScope(access.trainer, s))),
    companies: all(access.b2b) ? db.companies : pick(db.companies, keepSite(access.b2b)),
    b2bRequests: all(access.b2b) ? db.b2bRequests : pick(db.b2bRequests, keepSite(access.b2b)),
    targets: all(sites) ? db.targets : pick(db.targets, keepSite(sites)),
  };
}

// ───────────── Context ─────────────
export interface InsightContext {
  /** Scoped, read-only snapshot (see `scopedSnapshot`). */
  db: Readonly<DB>;
  sites: SiteScope;
  access: Access;
  period: Period;
  asOf: ISODate;
}

/** Active sites of a scope, ordered by code. */
export function siteIdsOf(db: Readonly<DB>, scope: SiteScope): Id[] {
  return Object.values(db.sites)
    .filter((s) => s.status === "active" && inScope(scope, s.id))
    .sort((a, b) => a.code.localeCompare(b.code))
    .map((s) => s.id);
}

function confidenceOf(completeness: number, smallSample = false): Confidence {
  if (completeness < 0.8 || smallSample) return "low";
  return completeness < 0.999 ? "medium" : "high";
}

const ref = (key: string, params?: MessageRef["params"]): MessageRef => (params ? { key: `assistant.${key}`, params } : { key: `assistant.${key}` });
const src = (key: string, href: string, params?: MessageRef["params"]): SourceRef => ({ label: ref(`sources.${key}`, params), href });

const sessionRef = (s: Session): SourceRef => src("session", `/training/session/?id=${s.id}`, { code: s.code });
const personName = (p: { firstName: string; lastName: string } | undefined): string => (p ? `${p.firstName} ${p.lastName}` : "—");
const kpi = (ctx: InsightContext, key: KpiKey, sites: SiteScope, period: Period): KpiResult => computeKpi(ctx.db, key, { sites, ...period, asOf: ctx.asOf });
const hrScope = (ctx: InsightContext): SiteScope => intersectScope(ctx.access.time, ctx.access.employee);

// ───────────── Rules ─────────────
type Rule = (ctx: InsightContext) => Omit<Insight, "rule" | "domain">[];

const UPCOMING: Partial<Record<Session["status"], true>> = { planned: true, open: true };

const lowFill: Rule = (ctx) => {
  const { db, asOf } = ctx;
  const enrollments = Object.values(db.enrollments);
  const horizon = addDays(asOf, 14);
  return Object.values(db.sessions)
    .filter((s) => UPCOMING[s.status] && s.startDate >= asOf && s.startDate <= horizon)
    .flatMap((s) => {
      const taken = seatsTaken(enrollments, s.id);
      const fill = s.capacity > 0 ? taken / s.capacity : 0;
      if (taken >= s.minParticipants && fill >= 0.5) return [];
      return [{
        id: `trn.low_fill:${s.id}`,
        severity: "warning" as const,
        siteId: s.siteId,
        title: ref("insights.lowFill.title", { code: s.code }),
        body: ref("insights.lowFill.body", { n: taken, capacity: s.capacity, min: s.minParticipants, date: s.startDate, pct: fill }),
        sourceRefs: [sessionRef(s), src("sessions", "/training/sessions/")],
        confidence: "high" as const,
      }];
    });
};

const lowAttendanceLearner: Rule = (ctx) => {
  const { db } = ctx;
  const ongoing = new Map(Object.values(db.sessions).filter((s) => s.status === "ongoing").map((s) => [s.id, s]));
  const doneSlots = new Set(Object.values(db.slots).filter((s) => s.status === "done" && ongoing.has(s.sessionId)).map((s) => s.id));
  const byEnrollment = new Map<Id, { n: number; ok: number }>();
  for (const a of Object.values(db.attendance)) {
    if (!doneSlots.has(a.slotId)) continue;
    const c = byEnrollment.get(a.enrollmentId) ?? { n: 0, ok: 0 };
    c.n++;
    if (a.status === "present" || a.status === "late") c.ok++;
    byEnrollment.set(a.enrollmentId, c);
  }
  const out: Omit<Insight, "rule" | "domain">[] = [];
  for (const [enrollmentId, c] of byEnrollment) {
    const e = db.enrollments[enrollmentId];
    const s = e && ongoing.get(e.sessionId);
    if (!e || !s || c.n < 3 || c.ok / c.n >= 0.7 || !(e.status === "validated" || e.status === "in_progress")) continue;
    const learner = db.learners[e.learnerId];
    const course = db.courses[s.courseId];
    out.push({
      id: `trn.low_attendance_learner:${enrollmentId}`,
      severity: "warning",
      siteId: s.siteId,
      title: ref("insights.lowAttendance.title", { name: personName(learner) }),
      body: ref("insights.lowAttendance.body", { pct: c.ok / c.n, n: c.n, code: s.code, pctMin: (course?.minAttendancePct ?? 80) / 100 }),
      sourceRefs: [sessionRef(s), ...(learner ? [src("learner", `/training/learner/?id=${learner.id}`, { name: personName(learner) })] : [])],
      confidence: confidenceOf(1, c.n < 5),
    });
  }
  return out;
};

const lowSatisfaction: Rule = (ctx) => {
  const { db, asOf } = ctx;
  const since = addDays(asOf, -183);
  const agg = new Map<Id, { sum: number; n: number }>();
  for (const ev of Object.values(db.evaluations)) {
    const a = agg.get(ev.sessionId) ?? { sum: 0, n: 0 };
    a.sum += ev.ratings.overall;
    a.n++;
    agg.set(ev.sessionId, a);
  }
  const out: Omit<Insight, "rule" | "domain">[] = [];
  for (const [sessionId, a] of agg) {
    const s = db.sessions[sessionId];
    if (!s || a.n < 5 || a.sum / a.n >= 3.5 || s.endDate < since) continue;
    out.push({
      id: `trn.low_satisfaction:${sessionId}`,
      severity: "warning",
      siteId: s.siteId,
      title: ref("insights.lowSatisfaction.title", { code: s.code }),
      body: ref("insights.lowSatisfaction.body", { score: Math.round((a.sum / a.n) * 10) / 10, n: a.n }),
      sourceRefs: [sessionRef(s)],
      confidence: "high",
    });
  }
  return out;
};

const conflictCache = new WeakMap<InsightContext, Conflict[]>();

/** Unresolved planning conflicts from `asOf` on, from the shared conflict engine (same set as the conflicts panel). */
function upcomingConflicts(ctx: InsightContext): Conflict[] {
  let list = conflictCache.get(ctx);
  if (!list) {
    list = allConflicts(contextFromDB(ctx.db, { notBefore: ctx.asOf }), (s) => s.date >= ctx.asOf).filter((c) => !isOverridden(c, ctx.db.slots));
    conflictCache.set(ctx, list);
  }
  return list;
}

const CONFLICT_GROUP: Partial<Record<ConflictRule, "trainer" | "room" | "unavailability" | "capacity" | "other">> = {
  trainer_overlap: "trainer",
  trainer_travel: "trainer",
  room_overlap: "room",
  trainer_unavailable: "unavailability",
  outside_availability: "unavailability",
  room_capacity: "capacity",
  holiday: "other",
  outside_session_dates: "other",
};

const conflicts: Rule = (ctx) => {
  const list = upcomingConflicts(ctx).filter((c) => CONFLICT_GROUP[c.rule]);
  if (!list.length) return [];
  const count = (g: "trainer" | "room" | "unavailability" | "capacity" | "other") => list.filter((c) => CONFLICT_GROUP[c.rule] === g).length;
  const sessionIds = [...new Set(list.flatMap((c) => c.slotIds.map((id) => ctx.db.slots[id]?.sessionId)).filter((x): x is Id => !!x))];
  return [{
    id: "trn.conflicts",
    severity: list.some((c) => c.severity === "error") ? "critical" : "warning",
    title: ref("insights.conflicts.title", { n: list.length }),
    body: ref("insights.conflicts.body", { trainer: count("trainer"), room: count("room"), unavailability: count("unavailability"), capacity: count("capacity"), other: count("other") }),
    sourceRefs: [
      src("conflicts", "/training/conflicts/"),
      ...sessionIds.slice(0, 3).flatMap((id) => {
        const s = ctx.db.sessions[id];
        return s ? [sessionRef(s)] : [];
      }),
    ],
    confidence: "high",
  }];
};

/** Trainer above maxHoursPerWeek in a week overlapping the coming 2 weeks. */
const trainerOverload: Rule = (ctx) => {
  const first = startOfWeek(ctx.asOf);
  const last = addDays(ctx.asOf, 13);
  return upcomingConflicts(ctx).flatMap((c) => {
    const week = String(c.params.week ?? "");
    const tr = ctx.db.trainers[String(c.params.trainerId ?? "")];
    if (c.rule !== "trainer_overload" || !tr || week < first || week > last) return [];
    return [{
      id: `trn.trainer_overload:${tr.id}|${week}`,
      severity: "warning" as const,
      title: ref("insights.trainerOverload.title", { name: personName(tr) }),
      body: ref("insights.trainerOverload.body", { hours: Number(c.params.hours ?? 0), hoursMax: tr.maxHoursPerWeek, date: week }),
      sourceRefs: [src("trainer", `/training/trainer/?id=${tr.id}`, { name: personName(tr) }), src("planning", "/training/planning/")],
      confidence: "high" as const,
    }];
  });
};

const fillVsTarget: Rule = (ctx) =>
  siteIdsOf(ctx.db, ctx.access.session).flatMap((siteId) => {
    const sites = new Set([siteId]);
    const r = kpi(ctx, "trn.fill_rate", sites, ctx.period);
    const target = kpiTarget(ctx.db, "trn.fill_rate", sites, ctx.period);
    if (r.value == null || target == null || target - r.value <= 0.1) return [];
    return [{
      id: `trn.fill_vs_target:${siteId}`,
      severity: "warning" as const,
      siteId,
      title: ref("insights.fillVsTarget.title", { site: siteId }),
      body: ref("insights.fillVsTarget.body", { pct: r.value, pctTarget: target, n: r.num ?? 0, capacity: r.den ?? 0 }),
      sourceRefs: [src("siteDashboard", `/dashboard/site/?id=${siteId}`, { site: siteId }), src("sessions", "/training/sessions/")],
      confidence: confidenceOf(1, (r.den ?? 0) < 30),
    }];
  });

const absenceSpike: Rule = (ctx) => {
  const { db } = ctx;
  const out: Omit<Insight, "rule" | "domain">[] = [];
  const previous = lastMonths(monthOf(ctx.period.from), 4).slice(0, 3);
  const check = (siteId: Id, departmentIds?: Set<Id>, dept?: string) => {
    const sites = new Set([siteId]);
    const cur = computeKpi(db, "hr.absence_rate", { sites, ...ctx.period, asOf: ctx.asOf, departmentIds });
    const prev = previous.map((m) => computeKpi(db, "hr.absence_rate", { sites, ...monthPeriod(m), asOf: ctx.asOf, departmentIds }).value).filter((v): v is number => v != null);
    if (cur.value == null || !prev.length) return;
    const mean = prev.reduce((a, b) => a + b, 0) / prev.length;
    if (cur.value - mean <= 0.02) return;
    out.push({
      id: `hr.absence_spike:${siteId}${dept ? `:${dept}` : ""}`,
      severity: "warning",
      siteId,
      title: dept ? ref("insights.absenceSpike.titleDept", { site: siteId, dept }) : ref("insights.absenceSpike.title", { site: siteId }),
      body: ref("insights.absenceSpike.body", { pct: cur.value, pctMean: mean, n: prev.length }),
      sourceRefs: [src("siteDashboard", `/dashboard/site/?id=${siteId}`, { site: siteId }), src("timeList", "/hr/time/")],
      confidence: confidenceOf(cur.completeness, prev.length < 2),
    });
  };
  for (const siteId of siteIdsOf(db, hrScope(ctx))) {
    check(siteId);
    const depts = Object.values(db.departments).filter((d) => d.siteId === siteId && d.active);
    for (const d of depts) {
      const n = Object.values(db.employees).filter((e) => e.departmentId === d.id && e.status !== "left").length;
      if (n >= 3) check(siteId, new Set([d.id]), d.kind);
    }
  }
  return out;
};

const OPEN_PAYROLL: Partial<Record<string, true>> = { open: true, site_checked: true };

const openAnomaliesBeforeClose: Rule = (ctx) => {
  const { db, asOf } = ctx;
  const month = monthOf(asOf);
  const daysLeft = diffDays(monthEnd(month), asOf);
  if (daysLeft > 5) return [];
  return Object.values(db.payrollPeriods)
    .filter((p) => p.month === month && OPEN_PAYROLL[p.status] && inScope(hrScope(ctx), p.siteId))
    .flatMap((p) => {
      const n = Object.values(db.timeEntries).filter((e) => e.siteId === p.siteId && e.status === "anomaly" && monthOf(e.date) === month).length;
      if (!n) return [];
      return [{
        id: `hr.open_anomalies_before_close:${p.id}`,
        severity: "warning" as const,
        siteId: p.siteId,
        title: ref("insights.openAnomalies.title", { site: p.siteId }),
        body: ref("insights.openAnomalies.body", { n, days: daysLeft, month }),
        sourceRefs: [src("timeList", "/hr/time/"), src("payroll", "/hr/payroll/")],
        confidence: "high" as const,
      }];
    });
};

const consecutiveUnjustified: Rule = (ctx) => {
  const { db } = ctx;
  const from = addDays(ctx.asOf, -31);
  const byEmp = new Map<Id, ISODate[]>();
  for (const e of Object.values(db.timeEntries))
    if (e.anomalies.includes("absent_unjustified") && e.status === "anomaly" && e.date >= from && e.date < ctx.asOf) byEmp.set(e.employeeId, [...(byEmp.get(e.employeeId) ?? []), e.date]);
  const out: Omit<Insight, "rule" | "domain">[] = [];
  for (const [empId, dates] of byEmp) {
    const emp = db.employees[empId];
    if (!emp || dates.length < 2) continue;
    dates.sort();
    // Longest run of consecutive *scheduled* days.
    let best: ISODate[] = [];
    let run: ISODate[] = [];
    for (const d of dates) {
      const prev = run[run.length - 1];
      const between = prev ? eachDay(addDays(prev, 1), addDays(d, -1)).some((x) => expectedMinutes(db, emp, x) > 0) : true;
      run = prev && !between ? [...run, d] : [d];
      if (run.length > best.length) best = run;
    }
    if (best.length < 2) continue;
    const name = personName(emp);
    out.push({
      id: `hr.consecutive_unjustified:${empId}`,
      severity: "warning",
      siteId: emp.siteId,
      title: ref("insights.consecutiveUnjustified.title", { name }),
      body: ref("insights.consecutiveUnjustified.body", { n: best.length, dateFrom: best[0] ?? "", dateTo: best[best.length - 1] ?? "" }),
      sourceRefs: [src("employee", `/hr/employees/view/?id=${empId}`, { name }), src("timeList", "/hr/time/")],
      confidence: "medium",
    });
  }
  return out;
};

const contractEnding: Rule = (ctx) => {
  const { db, asOf } = ctx;
  const horizon = addDays(asOf, 30);
  const contracts = Object.values(db.contracts);
  return contracts
    .filter((c) => c.type === "cdd" && c.status === "active" && c.endDate && c.endDate >= asOf && c.endDate <= horizon)
    .flatMap((c) => {
      const emp = db.employees[c.employeeId];
      const decided = contracts.some((o) => o.employeeId === c.employeeId && o.id !== c.id && o.startDate > c.startDate);
      if (!emp || emp.status === "left" || decided || !c.endDate) return [];
      const name = personName(emp);
      return [{
        id: `hr.contract_ending:${c.id}`,
        severity: "info" as const,
        siteId: emp.siteId,
        title: ref("insights.contractEnding.title", { name }),
        body: ref("insights.contractEnding.body", { date: c.endDate, days: diffDays(c.endDate, asOf) }),
        sourceRefs: [src("employee", `/hr/employees/view/?id=${emp.id}`, { name })],
        confidence: "high" as const,
      }];
    });
};

const missingImport: Rule = (ctx) =>
  siteIdsOf(ctx.db, hrScope(ctx)).flatMap((siteId) => {
    const r = kpi(ctx, "hr.presence_rate", new Set([siteId]), { from: ctx.period.from, to: ctx.period.to });
    const dates = r.missingReasons.flatMap((m) => (m.code === "time_import_missing" ? m.dates : []));
    const first = dates[0];
    if (!first) return [];
    return [{
      id: `data.missing_import:${siteId}`,
      severity: "critical" as const,
      siteId,
      title: ref("insights.missingImport.title", { site: siteId }),
      body: ref("insights.missingImport.body", { n: dates.length, date: first, pct: r.completeness }),
      sourceRefs: [
        src("timeDay", `/hr/time/?site=${siteId}&date=${first}`, { date: first }),
        src("timeImport", "/hr/time/import/"),
        src("siteDashboard", `/dashboard/site/?id=${siteId}`, { site: siteId }),
      ],
      confidence: "high" as const,
    }];
  });

function correct(answer: Id[] | undefined, expected: Id[]): boolean {
  return !!answer && answer.length === expected.length && expected.every((id) => answer.includes(id));
}

const quizHardQuestion: Rule = (ctx) => {
  const { db } = ctx;
  const out: Omit<Insight, "rule" | "domain">[] = [];
  const attemptsByQuiz = new Map<Id, (typeof db.quizAttempts)[string][]>();
  for (const a of Object.values(db.quizAttempts)) attemptsByQuiz.set(a.quizId, [...(attemptsByQuiz.get(a.quizId) ?? []), a]);
  for (const [quizId, attempts] of attemptsByQuiz) {
    const quiz = db.quizzes[quizId];
    if (!quiz) continue;
    const course = db.courses[quiz.courseId];
    quiz.questions.forEach((q, i) => {
      const answered = attempts.filter((a) => q.id in a.answers);
      if (answered.length < 20) return;
      const rate = answered.filter((a) => correct(a.answers[q.id], q.correct)).length / answered.length;
      if (rate >= 0.4) return;
      out.push({
        id: `trn.quiz_hard_question:${quizId}:${q.id}`,
        severity: "info",
        title: ref("insights.quizHardQuestion.title", { code: course?.code ?? "—" }),
        body: ref("insights.quizHardQuestion.body", { n: i + 1, pct: rate, attempts: answered.length }),
        sourceRefs: course ? [src("course", `/training/course/?id=${course.id}`, { code: course.code })] : [],
        confidence: "high",
      });
    });
  }
  return out;
};

const duplicates: Rule = (ctx) => {
  const { db } = ctx;
  const groups = new Map<string, Id[]>();
  const add = (k: string, id: Id) => groups.set(k, [...new Set([...(groups.get(k) ?? []), id])]);
  for (const l of Object.values(db.learners)) {
    const name = normalizeSearch(`${l.firstName} ${l.lastName}`).replace(/\s+/g, " ").trim();
    if (l.email) add(`e:${l.email.trim().toLowerCase()}`, l.id);
    if (l.birthDate) add(`b:${name}|${l.birthDate}`, l.id);
    const phone = l.phone.replace(/\D/g, "");
    if (phone) add(`p:${name}|${phone}`, l.id);
  }
  const seen = new Set<string>();
  const out: Omit<Insight, "rule" | "domain">[] = [];
  for (const ids of groups.values()) {
    if (ids.length < 2) continue;
    const key = [...ids].sort().join(",");
    if (seen.has(key)) continue;
    seen.add(key);
    const first = db.learners[ids[0] ?? ""];
    out.push({
      id: `data.duplicates:${key}`,
      severity: "info",
      siteId: first?.siteId,
      title: ref("insights.duplicates.title", { name: personName(first) }),
      body: ref("insights.duplicates.body", { n: ids.length }),
      sourceRefs: ids.slice(0, 3).map((id) => src("learner", `/training/learner/?id=${id}`, { name: personName(db.learners[id]) })),
      confidence: "medium",
    });
  }
  const byCin = new Map<string, Id[]>();
  for (const e of Object.values(db.employees)) if (e.cin) byCin.set(e.cin, [...(byCin.get(e.cin) ?? []), e.id]);
  for (const ids of byCin.values()) {
    if (ids.length < 2) continue;
    const first = db.employees[ids[0] ?? ""];
    out.push({
      id: `data.duplicates:emp:${ids.join(",")}`,
      severity: "info",
      siteId: first?.siteId,
      title: ref("insights.duplicates.title", { name: personName(first) }),
      body: ref("insights.duplicates.body", { n: ids.length }),
      sourceRefs: ids.slice(0, 3).map((id) => src("employee", `/hr/employees/view/?id=${id}`, { name: personName(db.employees[id]) })),
      confidence: "medium",
    });
  }
  return out;
};

const costVariance: Rule = (ctx) => {
  const prevPeriod = previousPeriod(ctx.period);
  const out: Omit<Insight, "rule" | "domain">[] = [];
  const check = (siteId: Id, key: KpiKey, kind: "trainer" | "payroll") => {
    const sites = new Set([siteId]);
    const cur = kpi(ctx, key, sites, ctx.period);
    const prev = kpi(ctx, key, sites, prevPeriod);
    const d = delta(cur.value, prev.value);
    if (d == null || Math.abs(d) <= 0.15) return;
    out.push({
      id: `pil.cost_variance:${kind}:${siteId}`,
      severity: "info",
      siteId,
      title: ref(`insights.costVariance.${kind}Title`, { site: siteId }),
      body: ref("insights.costVariance.body", { dir: d > 0 ? "up" : "down", pct: Math.abs(d), amount: cur.value ?? 0, amountPrev: prev.value ?? 0 }),
      sourceRefs: [src("siteDashboard", `/dashboard/site/?id=${siteId}`, { site: siteId })],
      confidence: confidenceOf(Math.min(cur.completeness, prev.completeness)),
    });
  };
  for (const siteId of siteIdsOf(ctx.db, ctx.access.session)) check(siteId, "trn.trainer_cost", "trainer");
  for (const siteId of siteIdsOf(ctx.db, ctx.access.payroll)) check(siteId, "hr.payroll_cost_validated", "payroll");
  return out;
};

const RULES: Record<InsightRule, { domain: InsightDomain; needs: AccessKey[]; run: Rule }> = {
  "data.missing_import": { domain: "data", needs: ["time", "employee"], run: missingImport },
  "trn.conflicts": { domain: "training", needs: ["session"], run: conflicts },
  "trn.low_fill": { domain: "training", needs: ["session"], run: lowFill },
  "trn.fill_vs_target": { domain: "steering", needs: ["session"], run: fillVsTarget },
  "hr.absence_spike": { domain: "hr", needs: ["time", "employee"], run: absenceSpike },
  "hr.open_anomalies_before_close": { domain: "hr", needs: ["time", "payroll"], run: openAnomaliesBeforeClose },
  "hr.consecutive_unjustified": { domain: "hr", needs: ["time", "employee"], run: consecutiveUnjustified },
  "trn.low_attendance_learner": { domain: "training", needs: ["session"], run: lowAttendanceLearner },
  "trn.low_satisfaction": { domain: "training", needs: ["session"], run: lowSatisfaction },
  "trn.trainer_overload": { domain: "training", needs: ["session", "trainer"], run: trainerOverload },
  "pil.cost_variance": { domain: "steering", needs: [], run: costVariance },
  "hr.contract_ending": { domain: "hr", needs: ["employee"], run: contractEnding },
  "trn.quiz_hard_question": { domain: "training", needs: ["session"], run: quizHardQuestion },
  "data.duplicates": { domain: "data", needs: ["learner"], run: duplicates },
};

const SEVERITY_RANK: Record<Severity, number> = { critical: 0, warning: 1, info: 2 };

const INTENT_RULES: Record<Intent, readonly InsightRule[]> = {
  synthese: INSIGHT_RULES,
  ecarts: [
    "data.missing_import", "trn.fill_vs_target", "hr.absence_spike", "trn.low_fill", "pil.cost_variance", "trn.low_satisfaction",
    "hr.open_anomalies_before_close", "trn.conflicts", "trn.low_attendance_learner", "hr.consecutive_unjustified",
  ],
  risques_formation: ["trn.low_fill", "trn.low_attendance_learner", "trn.conflicts", "trn.trainer_overload", "trn.low_satisfaction", "trn.fill_vs_target", "trn.quiz_hard_question"],
  rh_anomalies: ["data.missing_import", "hr.consecutive_unjustified", "hr.open_anomalies_before_close", "hr.absence_spike", "hr.contract_ending"],
  comparaison_sites: ["trn.fill_vs_target", "hr.absence_spike", "pil.cost_variance", "data.missing_import"],
  qualite_donnees: ["data.missing_import", "data.duplicates"],
};

// ───────────── Intent matching ─────────────
/** Keyword lists per language (stored normalised: no accents/diacritics, unified alef/ya/ta marbuta). */
const KEYWORDS: Record<Intent, string[]> = {
  synthese: [
    "synthese", "resume", "bilan", "apercu", "vue d'ensemble", "point du mois",
    "summary", "overview", "synthesis", "recap", "how are we doing",
    "ملخص", "خلاصه", "حوصله", "نظره عامه", "تلخيص",
  ],
  ecarts: [
    "ecart", "objectif", "derive", "alerte", "depasse", "en dessous",
    "gap", "variance", "target", "deviation", "off track", "alert", "behind",
    "فوارق", "فارق", "فرق", "فجوه", "انحراف", "اهداف", "هدف", "تنبيه",
  ],
  risques_formation: [
    "risque", "session", "formation", "remplissage", "inscri", "assiduite", "satisfaction", "conflit", "formateur",
    "risk", "training", "fill", "enrol", "attendance", "conflict", "trainer",
    "مخاطر", "خطر", "دوره", "دورات", "تكوين", "تدريب", "حضور المتكونين", "مسجلين", "تعارض", "مدرب",
  ],
  rh_anomalies: [
    "anomalie", "pointage", "absence", "rh", "conge", "heures sup", "badge", "presence du personnel",
    "anomal", "clock", "timesheet", "time entr", "absence", "hr", "overtime", "leave", "staff",
    "شذوذ", "شاذه", "تسجيل الحضور", "البصمه", "غياب", "موارد بشريه", "اجازه", "ساعات اضافيه", "خلل", "الدوام",
  ],
  comparaison_sites: [
    "compar", "versus", "vs", "hammamet et sousse", "entre les sites", "par site",
    "between sites", "by site", "hammamet and sousse",
    "قارن", "بين المواقع", "بين الفروع", "حسب الموقع", "الحمامات وسوسه",
  ],
  qualite_donnees: [
    "qualite", "donnee", "import", "manquant", "incomplet", "doublon", "fiabilite",
    "data quality", "quality", "missing", "incomplete", "duplicate",
    "جوده", "البيانات", "بيانات", "معطيات", "ناقص", "مفقود", "استيراد", "مكرر", "تكرار",
  ],
};

/** Ties go to the more specific intent. */
const INTENT_PRIORITY: Intent[] = ["comparaison_sites", "qualite_donnees", "rh_anomalies", "risques_formation", "ecarts", "synthese"];

const NORMALISED: Record<Intent, string[]> = Object.fromEntries(
  INTENTS.map((i) => [i, KEYWORDS[i].map((k) => normalizeSearch(k))]),
) as Record<Intent, string[]>;

export function matchIntent(question: string): Intent | null {
  const q = normalizeSearch(question).replace(/[?؟!.,;:«»"()]/g, " ").replace(/\s+/g, " ").trim();
  if (!q) return null;
  const tokens = new Set(q.split(" "));
  let best: Intent | null = null;
  let bestScore = 0;
  for (const intent of INTENT_PRIORITY) {
    // Two-letter keywords (vs, rh, hr) must be whole words; longer ones match inside words (Arabic prefixes, plurals).
    const score = NORMALISED[intent].filter((k) => (k.length <= 2 ? tokens.has(k) : q.includes(k))).length;
    if (score > bestScore) {
      best = intent;
      bestScore = score;
    }
  }
  return best;
}

// ───────────── Provider ─────────────
export interface InsightProvider {
  generate(ctx: InsightContext): Insight[];
  answer(ctx: InsightContext, question: string): AssistantAnswer;
  answerIntent(ctx: InsightContext, intent: Intent | null): AssistantAnswer;
  synthesis(ctx: InsightContext): { bullets: SynthesisBullet[]; confidence: Confidence };
}

function minConfidence(list: Confidence[]): Confidence {
  if (list.includes("low")) return "low";
  return list.includes("medium") ? "medium" : "high";
}

function uniqueRefs(insights: Insight[]): SourceRef[] {
  const seen = new Set<string>();
  return insights.flatMap((i) => i.sourceRefs).filter((r) => (seen.has(r.href) ? false : (seen.add(r.href), true)));
}

/** At most `n` insights per rule, keeping the global order (overview answers stay readable). */
function capPerRule(insights: Insight[], n: number): Insight[] {
  const count = new Map<InsightRule, number>();
  return insights.filter((i) => {
    const c = (count.get(i.rule) ?? 0) + 1;
    count.set(i.rule, c);
    return c <= n;
  });
}

/** Confidence of the data behind an answer: completeness of time data and attendance in scope. */
function dataConfidence(ctx: InsightContext): Confidence[] {
  const out: Confidence[] = [];
  const hr = hrScope(ctx);
  if (!scopeEmpty(hr)) out.push(confidenceOf(kpi(ctx, "hr.presence_rate", hr, ctx.period).completeness));
  if (!scopeEmpty(ctx.access.session)) out.push(confidenceOf(kpi(ctx, "trn.attendance_rate", ctx.access.session, ctx.period).completeness));
  return out;
}

export class RuleInsightProvider implements InsightProvider {
  /** Contexts are immutable snapshots: one evaluation per context. */
  private readonly cache = new WeakMap<InsightContext, Insight[]>();

  generate(ctx: InsightContext): Insight[] {
    const cached = this.cache.get(ctx);
    if (cached) return cached;
    const out: Insight[] = [];
    for (const rule of INSIGHT_RULES) {
      const def = RULES[rule];
      if (def.needs.some((k) => scopeEmpty(ctx.access[k]))) continue;
      for (const i of def.run(ctx)) if (!i.siteId || inScope(ctx.sites, i.siteId)) out.push({ ...i, rule, domain: def.domain });
    }
    out.sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] || INSIGHT_RULES.indexOf(a.rule) - INSIGHT_RULES.indexOf(b.rule));
    this.cache.set(ctx, out);
    return out;
  }

  answer(ctx: InsightContext, question: string): AssistantAnswer {
    return this.answerIntent(ctx, matchIntent(question));
  }

  answerIntent(ctx: InsightContext, intent: Intent | null): AssistantAnswer {
    if (!intent) return { intent: null, paragraphs: [ref("answer.fallback")], insights: [], confidence: "high", sourceRefs: [] };
    const all = this.generate(ctx);
    const rules = INTENT_RULES[intent];
    let insights = all.filter((i) => rules.includes(i.rule));
    if (intent === "synthese") insights = capPerRule(insights, 1).slice(0, 5);
    if (intent === "ecarts") insights = capPerRule(insights, 3);
    const paragraphs: MessageRef[] = [];
    const confidences: Confidence[] = dataConfidence(ctx);
    const hr = hrScope(ctx);
    const month = monthOf(ctx.period.from);

    if (intent === "synthese" || intent === "ecarts") {
      if (intent === "synthese") paragraphs.push(...this.kpiSummary(ctx, confidences));
      paragraphs.push(insights.length ? ref(intent === "ecarts" ? "answer.gapsIntro" : "answer.synthesisInsights", { n: insights.length, month }) : ref("answer.nothing"));
    } else if (intent === "comparaison_sites") {
      const siteIds = siteIdsOf(ctx.db, ctx.sites);
      if (siteIds.length < 2) paragraphs.push(ref("answer.compareSingle"));
      for (const siteId of siteIds) {
        const sites = new Set([siteId]);
        const train = !scopeEmpty(intersectScope(ctx.access.session, sites));
        const fill = train ? kpi(ctx, "trn.fill_rate", sites, ctx.period) : null;
        const att = train ? kpi(ctx, "trn.attendance_rate", sites, ctx.period) : null;
        const abs = !scopeEmpty(intersectScope(hr, sites)) ? kpi(ctx, "hr.absence_rate", sites, ctx.period) : null;
        for (const r of [fill, att, abs]) if (r) confidences.push(confidenceOf(r.completeness));
        paragraphs.push(ref("answer.compareSite", { site: siteId, pctFill: fill?.value ?? "—", pctAttendance: att?.value ?? "—", pctAbsence: abs?.value ?? "—" }));
      }
    } else if (intent === "qualite_donnees") {
      for (const siteId of siteIdsOf(ctx.db, hr)) {
        const r = kpi(ctx, "hr.presence_rate", new Set([siteId]), ctx.period);
        const missing = r.missingReasons.flatMap((m) => (m.code === "time_import_missing" ? m.dates : [])).length;
        confidences.push(confidenceOf(r.completeness));
        paragraphs.push(ref("answer.qualitySite", { site: siteId, pct: r.completeness, n: missing }));
      }
      paragraphs.push(insights.length ? ref("answer.qualityIntro", { n: insights.length }) : ref("answer.nothing"));
    } else {
      paragraphs.push(insights.length ? ref(intent === "rh_anomalies" ? "answer.hrIntro" : "answer.trainingIntro", { n: insights.length }) : ref("answer.nothing"));
    }
    return { intent, paragraphs, insights, confidence: minConfidence(confidences), sourceRefs: uniqueRefs(insights) };
  }

  /** Headline KPI paragraphs for the domains the user may read. */
  private kpiSummary(ctx: InsightContext, confidences: Confidence[]): MessageRef[] {
    const out: MessageRef[] = [];
    const month = monthOf(ctx.period.from);
    const hr = hrScope(ctx);
    if (!scopeEmpty(hr)) {
      const head = kpi(ctx, "hr.headcount", hr, ctx.period);
      const abs = kpi(ctx, "hr.absence_rate", hr, ctx.period);
      confidences.push(confidenceOf(abs.completeness));
      out.push(ref("answer.summaryHr", { month, n: head.value ?? 0, pct: abs.value ?? "—", pctComplete: abs.completeness }));
    }
    if (!scopeEmpty(ctx.access.session)) {
      const s = ctx.access.session;
      const delivered = kpi(ctx, "trn.sessions_delivered", s, ctx.period);
      const fill = kpi(ctx, "trn.fill_rate", s, ctx.period);
      const att = kpi(ctx, "trn.attendance_rate", s, ctx.period);
      confidences.push(confidenceOf(att.completeness));
      out.push(ref("answer.summaryTraining", { month, n: delivered.value ?? 0, pctFill: fill.value ?? "—", pctAttendance: att.value ?? "—" }));
    }
    return out;
  }

  synthesis(ctx: InsightContext): { bullets: SynthesisBullet[]; confidence: Confidence } {
    const confidences: Confidence[] = dataConfidence(ctx);
    const bullets: SynthesisBullet[] = this.kpiSummary(ctx, confidences).map((r) => ({ ref: r }));
    for (const i of capPerRule(this.generate(ctx), 1).slice(0, 5 - bullets.length)) bullets.push({ ref: i.title, href: i.sourceRefs[0]?.href, severity: i.severity });
    if (!bullets.length) bullets.push({ ref: ref("answer.nothing") });
    return { bullets, confidence: minConfidence(confidences) };
  }
}

export const insightProvider: InsightProvider = new RuleInsightProvider();
