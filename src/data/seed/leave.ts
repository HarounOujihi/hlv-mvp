import type { Approval, Employee, ISODate, LeaveBalance, LeaveRequest, LeaveStatus } from "@/domain/types";
import { addDays, weekday, workingDays } from "@/lib/dates";
import { SITE_HM, U, atBetween, pad, type SeedCtx } from "./ctx";

/** Open January time anomalies; leave generation keeps these days free. */
export const JAN_ANOMALIES: readonly { employeeId: string; date: ISODate; kind: "absent_unjustified" | "missing_out" | "missing_in" | "early_leave" }[] = [
  { employeeId: "emp_hm_012", date: "2027-01-11", kind: "absent_unjustified" },
  { employeeId: "emp_hm_012", date: "2027-01-12", kind: "absent_unjustified" },
  { employeeId: "emp_hm_023", date: "2027-01-13", kind: "absent_unjustified" },
  { employeeId: "emp_hm_019", date: "2027-01-05", kind: "missing_out" },
  { employeeId: "emp_hm_015", date: "2027-01-08", kind: "missing_out" },
  { employeeId: "emp_hm_022", date: "2027-01-13", kind: "missing_out" },
  { employeeId: "emp_hm_020", date: "2027-01-07", kind: "missing_in" },
  { employeeId: "emp_ss_009", date: "2027-01-06", kind: "missing_out" },
  { employeeId: "emp_ss_013", date: "2027-01-11", kind: "missing_out" },
  { employeeId: "emp_ss_016", date: "2027-01-13", kind: "missing_in" },
  { employeeId: "emp_ss_010", date: "2027-01-08", kind: "early_leave" },
];

/** Approved leave per employee: date → leave type id (working days only). */
export type LeaveDayMap = Map<string, Map<ISODate, string>>;

interface Plan {
  status: LeaveStatus;
  count: { HM: number; SS: number };
}

const PLANS: Plan[] = [
  { status: "approved", count: { HM: 27, SS: 18 } },
  { status: "rejected", count: { HM: 4, SS: 3 } },
  { status: "submitted", count: { HM: 2, SS: 2 } },
  { status: "manager_approved", count: { HM: 2, SS: 2 } },
  { status: "cancelled", count: { HM: 2, SS: 1 } },
  { status: "draft", count: { HM: 1, SS: 1 } },
];

const REASONS: Record<string, string[]> = {
  lt_cp: ["Congé familial", "Voyage", "Repos", "Mariage d'un proche", "Démarches administratives"],
  lt_mal: ["Certificat médical joint", "Grippe", "Arrêt prescrit par le médecin"],
  lt_exc: ["Naissance", "Décès d'un proche", "Mariage"],
  lt_ss: ["Convenance personnelle"],
  lt_form: ["Formation externe certifiante", "Séminaire professionnel"],
};

export function buildLeave(ctx: SeedCtx): LeaveDayMap {
  const { db, rng, holidays } = ctx;
  const active = Object.values(db.employees).filter((e) => e.status !== "left");
  const bySite = { HM: active.filter((e) => e.siteId === SITE_HM), SS: active.filter((e) => e.siteId !== SITE_HM) };
  const busy = new Map<string, Set<ISODate>>();
  const mark = (emp: string, days: ISODate[]) => {
    let s = busy.get(emp);
    if (!s) busy.set(emp, (s = new Set()));
    for (const d of days) s.add(d);
  };
  for (const a of JAN_ANOMALIES) mark(a.employeeId, [a.date]);
  // Scenario S2: Ines will request 25–26/01 live in the demo.
  mark("emp_ss_004", ["2027-01-25", "2027-01-26"]);

  const leaveDays: LeaveDayMap = new Map();
  let seq = 0;

  const span = (start: ISODate, n: number): ISODate[] => {
    const out: ISODate[] = [];
    for (let d = start; out.length < n; d = addDays(d, 1)) if (weekday(d) <= 5 && !holidays.has(d)) out.push(d);
    return out;
  };

  const create = (emp: Employee, status: LeaveStatus, typeId: string, start: ISODate, n: number): LeaveRequest | null => {
    const days = span(start, n);
    if (days.some((d) => busy.get(emp.id)?.has(d))) return null;
    mark(emp.id, days);
    const startDate = days[0]!;
    const endDate = days[days.length - 1]!;
    const isHM = emp.siteId === SITE_HM;
    const siteMgr = isHM ? U.karim : U.amira;
    const hr = isHM || rng.chance(0.3) ? U.nadia : U.mourad;
    const submitted = addDays(startDate, -rng.int(5, 20));
    const s1 = addDays(submitted, rng.int(1, 2));
    const s2 = addDays(s1, rng.int(0, 2));
    const pending = (step: number, role: Approval["role"]): Approval => ({ step, role, decision: "pending" });
    const done = (step: number, role: Approval["role"], actorId: string, d: ISODate, decision: "approved" | "rejected", comment?: string): Approval => {
      const a: Approval = { step, role, actorId, decision, at: atBetween(rng, d, 8 * 60 + 30, 17 * 60) };
      if (comment) a.comment = comment;
      return a;
    };
    let approvals: Approval[];
    switch (status) {
      case "draft":
        approvals = [];
        break;
      case "submitted":
        approvals = [pending(1, "site_manager"), pending(2, "hr_manager")];
        break;
      case "manager_approved":
        approvals = [done(1, "site_manager", siteMgr, s1, "approved"), pending(2, "hr_manager")];
        break;
      case "approved":
        approvals = [done(1, "site_manager", siteMgr, s1, "approved"), done(2, "hr_manager", hr, s2, "approved")];
        break;
      case "rejected":
        approvals = rng.chance(0.5)
          ? [done(1, "site_manager", siteMgr, s1, "rejected", "Période de forte activité, merci de reporter"), pending(2, "hr_manager")]
          : [done(1, "site_manager", siteMgr, s1, "approved"), done(2, "hr_manager", hr, s2, "rejected", "Solde insuffisant pour cette période")];
        break;
      case "cancelled":
        approvals = [pending(1, "site_manager"), pending(2, "hr_manager")];
        break;
    }
    const lr: LeaveRequest = {
      id: `lv_${emp.siteId === SITE_HM ? "hm" : "ss"}_${pad(++seq)}`,
      siteId: emp.siteId,
      employeeId: emp.id,
      typeId,
      startDate,
      endDate,
      days: workingDays(startDate, endDate, holidays),
      status,
      approvals,
    };
    const reasons = REASONS[typeId];
    if (reasons && rng.chance(0.7)) lr.reason = rng.pick(reasons);
    if (status !== "draft") lr.submittedAt = atBetween(rng, submitted, 8 * 60, 18 * 60);
    if (status === "cancelled") lr.cancelReason = "Changement de programme personnel";
    db.leaveRequests[lr.id] = lr;
    if (status === "approved") {
      let m = leaveDays.get(emp.id);
      if (!m) leaveDays.set(emp.id, (m = new Map()));
      for (const d of days) m.set(d, typeId);
    }
    return lr;
  };

  const randomStart = (from: ISODate, to: ISODate): ISODate => {
    const range = Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
    return addDays(from, rng.int(0, range));
  };

  // Hand-written leave for personas.
  const ines = db.employees["emp_ss_004"]!;
  const yosra = db.employees["emp_hm_007"]!;
  create(ines, "approved", "lt_cp", "2026-11-23", 3);
  create(ines, "draft", "lt_cp", "2027-03-15", 2);
  create(yosra, "approved", "lt_cp", "2026-12-28", 3);
  create(yosra, "submitted", "lt_cp", "2027-02-15", 2);
  // A maternity leave spanning the demo date (employee on leave).
  const matEmp = bySite.SS.find(
    (e) => e.gender === "f" && e.id >= "emp_ss_008" && !JAN_ANOMALIES.some((a) => a.employeeId === e.id),
  )!;
  create(matEmp, "approved", "lt_mat", "2026-12-07", 60);
  matEmp.status = "on_leave";
  const done = { HM: { approved: 1, submitted: 1 } as Partial<Record<LeaveStatus, number>>, SS: { approved: 2, draft: 1 } as Partial<Record<LeaveStatus, number>> };

  const excluded = new Set(["emp_hm_001", "emp_hm_002", "emp_hm_012", "emp_ss_004", "emp_hm_007", matEmp.id]);
  for (const plan of PLANS) {
    for (const site of ["HM", "SS"] as const) {
      const pool = bySite[site].filter((e) => !excluded.has(e.id));
      let remaining = plan.count[site] - (done[site][plan.status] ?? 0);
      let guard = 0;
      while (remaining > 0 && guard++ < 500) {
        const emp = rng.pick(pool);
        const typeId =
          plan.status === "approved"
            ? rng.weighted([["lt_cp", 60], ["lt_mal", 22], ["lt_exc", 6], ["lt_form", 7], ["lt_ss", 5]] as const)
            : rng.weighted([["lt_cp", 80], ["lt_exc", 10], ["lt_ss", 10]] as const);
        const n = typeId === "lt_cp" ? rng.int(1, 5) : rng.int(1, 3);
        let start: ISODate;
        if (plan.status === "approved") start = rng.chance(0.85) ? randomStart("2026-10-05", "2027-01-08") : randomStart("2027-02-01", "2027-03-25");
        else if (plan.status === "rejected") start = randomStart("2026-10-12", "2027-02-26");
        else if (plan.status === "cancelled") start = randomStart("2026-11-02", "2027-02-26");
        else start = randomStart("2027-01-18", "2027-03-26");
        if (create(emp, plan.status, typeId, start, n)) remaining--;
      }
    }
  }

  // Balances 2027 (accrual placeholder 2 days/month — "règle à confirmer").
  for (const e of active) {
    for (const typeId of ["lt_cp", "lt_mal"]) {
      let taken = 0;
      let pendingDays = 0;
      for (const lr of Object.values(db.leaveRequests)) {
        if (lr.employeeId !== e.id || lr.typeId !== typeId || lr.endDate < "2027-01-01") continue;
        const from = lr.startDate < "2027-01-01" ? "2027-01-01" : lr.startDate;
        const d = workingDays(from, lr.endDate, holidays);
        if (lr.status === "approved") taken += d;
        else if (lr.status === "submitted" || lr.status === "manager_approved") pendingDays += d;
      }
      const b: LeaveBalance = {
        id: `lb_${e.id.slice(4)}_2027_${typeId.slice(3)}`,
        employeeId: e.id,
        year: 2027,
        typeId,
        opening: typeId === "lt_cp" ? rng.int(3, 18) : 0,
        accrued: typeId === "lt_cp" ? 2 : 0,
        taken,
        pending: pendingDays,
      };
      db.leaveBalances[b.id] = b;
    }
  }
  return leaveDays;
}
