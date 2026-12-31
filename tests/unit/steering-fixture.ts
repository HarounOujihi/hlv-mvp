// Small deterministic DB for the KPI engine and the assistant rules (HM + SS active, NB inactive).
// Demo "today" = 2027-01-15; 14/01 is a holiday; SS has no time data on 12/01 (failed import).
import { addDays, eachDay, weekday } from "@/lib/dates";
import type {
  Attendance, DB, Employee, Enrollment, Evaluation, Id, ISODate, Learner, RoleAssignment, Session, SessionSlot, Site, TimeEntry, Trainer, User,
} from "@/domain/types";

export const AS_OF = "2027-01-15";
export const HM = "site_hm";
export const SS = "site_ss";
export const NB = "site_nb";

const L = (fr: string) => ({ fr, en: fr, ar: fr });

function site(id: Id, code: string, status: Site["status"]): Site {
  return {
    id, code, name: L(`HLV ${code}`), city: L(code), address: "", phone: "", status, openedAt: "2020-01-01", activities: ["formation_pro"], color: "#189997",
    settings: { workScheduleId: "ws", defaultSessionCapacity: 12, attendanceGraceMinutes: 10, localHolidays: [] },
  };
}

function employee(id: Id, siteId: Id, departmentId: Id, firstName: string, extra: Partial<Employee> = {}): Employee {
  return {
    id, siteId, departmentId, matricule: id, firstName, lastName: "Test", gender: "f", birthDate: "1990-01-01", cin: `cin-${id}`, phone: "", email: "", address: "",
    position: L("Agent"), hireDate: "2026-01-01", status: "active", currentContractId: `ct_${id}`, workScheduleId: "ws", documents: [], emergencyContact: "", ...extra,
  };
}

function entry(emp: Employee, date: ISODate, extra: Partial<TimeEntry> = {}): TimeEntry {
  return {
    id: `te_${emp.id}_${date}`, siteId: emp.siteId, employeeId: emp.id, date, expectedStart: "08:00", expectedEnd: "17:00", clockIn: "07:58", clockOut: "17:02",
    breakMinutes: 60, source: "badge", status: "ok", anomalies: [], corrections: [], ...extra,
  };
}

function session(id: Id, siteId: Id, extra: Partial<Session>): Session {
  return {
    id, siteId, code: id.toUpperCase(), courseId: "crs", activity: "formation_pro", modality: "presentiel", startDate: "2027-01-04", endDate: "2027-02-28",
    capacity: 10, minParticipants: 6, leadTrainerId: "tr_int", coTrainerIds: [], status: "ongoing", enrollmentOpen: false, createdAt: "2026-12-01T09:00:00+01:00", ...extra,
  };
}

function slot(id: Id, s: Session, date: ISODate, extra: Partial<SessionSlot> = {}): SessionSlot {
  return { id, sessionId: s.id, siteId: s.siteId, date, start: "09:00", end: "12:00", trainerId: s.leadTrainerId, lessonIds: [], topic: L("Cours"), status: "done", ...extra };
}

function learner(id: Id, siteId: Id, extra: Partial<Learner> = {}): Learner {
  return { id, firstName: `L${id}`, lastName: "Test", email: `${id}@x.tn`, phone: "", gender: "m", kind: "individual", siteId, createdAt: "2026-10-01T09:00:00+01:00", ...extra };
}

function enrollment(id: Id, s: Session, learnerId: Id, status: Enrollment["status"]): Enrollment {
  return { id, sessionId: s.id, learnerId, siteId: s.siteId, source: "admin", status, requestedAt: "2026-12-01T09:00:00+01:00" };
}

function trainer(id: Id, type: Trainer["type"], siteIds: Id[], extra: Partial<Trainer> = {}): Trainer {
  return {
    id, userId: `usr_${id}`, type, firstName: id, lastName: "Trainer", email: "", phone: "", specialtyCategoryIds: [], siteIds, bio: L(""), maxHoursPerWeek: 30,
    availability: [], unavailability: [], avatarColor: "#000", ...extra,
  };
}

export function user(id: Id, roleAssignments: RoleAssignment[]): User {
  return { id, email: `${id}@hlv.tn`, fullName: id, phone: "", avatarColor: "#000", active: true, locale: "fr", passwordHash: "", passwordSalt: "", roleAssignments };
}

export const EXECUTIVE = user("dg", [{ role: "executive", scope: { sites: "all" } }]);
export const MANAGER_HM = user("mgr_hm", [{ role: "site_manager", scope: { sites: [HM] } }]);
export const TRAINING_ALL = user("trn", [{ role: "training_manager", scope: { sites: [HM, SS], domains: ["training"] } }]);

export function buildFixture(): DB {
  const db: DB = {
    meta: { seedVersion: 1, demoAnchor: { demoTime: 0, realTime: 0 }, flags: { finance: true, assistant: true, qrAttendance: true, clientPortal: true } },
    sites: { [HM]: site(HM, "HM", "active"), [SS]: site(SS, "SS", "active"), [NB]: site(NB, "NB", "inactive") },
    departments: {
      dep_hm: { id: "dep_hm", siteId: HM, kind: "administration", active: true },
      dep_ss: { id: "dep_ss", siteId: SS, kind: "administration", active: true },
    },
    users: { [EXECUTIVE.id]: EXECUTIVE },
    workSchedules: {
      ws: { id: "ws", name: L("40h"), weeklyHours: 40, days: [1, 2, 3, 4, 5].map((w) => ({ weekday: w, start: "08:00", end: "17:00", breakMinutes: 60 })) },
    },
    holidays: { hol: { id: "hol", date: "2027-01-14", label: L("Révolution") } },
    employees: {}, contracts: {}, timeEntries: {}, timeImports: {}, leaveTypes: {}, leaveRequests: {}, leaveBalances: {}, payrollPeriods: {}, payrollLines: {},
    categories: {}, courses: {}, modules: {}, lessons: {}, quizzes: {}, rooms: {}, trainers: {}, learners: {}, sessions: {}, slots: {}, enrollments: {},
    attendance: {}, lessonProgress: {}, quizAttempts: {}, evaluations: {}, certificateTemplates: {}, certificates: {}, companies: {}, b2bRequests: {},
    kpiDefinitions: {}, targets: {}, budgetLines: {}, audit: {}, notifications: {}, announcements: {},
  };

  // ── HR: 4 employees at HM, 3 at SS (one SS employee left in 2026).
  const emps = [
    employee("e1", HM, "dep_hm", "Bilel"), employee("e2", HM, "dep_hm", "Hela"), employee("e3", HM, "dep_hm", "Omar"), employee("e4", HM, "dep_hm", "Sana"),
    employee("e5", SS, "dep_ss", "Ines"), employee("e6", SS, "dep_ss", "Yassine"), employee("e7", SS, "dep_ss", "Rania"),
    employee("e8", SS, "dep_ss", "Old", { status: "left", endDate: "2026-06-30" }),
  ];
  for (const e of emps) {
    db.employees[e.id] = e;
    db.contracts[e.currentContractId] = { id: e.currentContractId, employeeId: e.id, type: "cdi", startDate: e.hireDate, weeklyHours: 40, grossMonthlyMillimes: 1_200_000, status: "active" };
  }
  const cdd = db.contracts.ct_e4;
  if (cdd) Object.assign(cdd, { type: "cdd", endDate: "2027-02-05" });

  for (const d of eachDay("2026-12-01", addDays(AS_OF, -1))) {
    if (weekday(d) > 5 || d === "2027-01-14" || d === "2026-12-25") continue;
    for (const e of emps) {
      if (e.status === "left") continue;
      if (e.siteId === SS && d === "2027-01-12") continue; // failed SS import
      let te = entry(e, d);
      if (e.id === "e1" && (d === "2027-01-07" || d === "2027-01-08")) te = entry(e, d, { clockIn: undefined, clockOut: undefined, status: "anomaly", anomalies: ["absent_unjustified"] });
      if (e.id === "e2" && d === "2027-01-11") te = entry(e, d, { clockIn: undefined, clockOut: undefined, status: "justified", source: "manual" });
      if (e.id === "e3" && d === "2027-01-05") te = entry(e, d, { clockOut: "19:02", anomalies: ["overtime"] });
      if (e.id === "e6" && d >= "2027-01-04") te = entry(e, d, { clockIn: undefined, clockOut: undefined, status: "justified", source: "manual" });
      db.timeEntries[te.id] = te;
    }
  }
  db.leaveRequests.lr1 = {
    id: "lr1", siteId: SS, employeeId: "e6", typeId: "lt", startDate: "2027-01-04", endDate: "2027-01-15", days: 8, status: "approved", approvals: [],
  };
  db.leaveRequests.lr2 = { id: "lr2", siteId: HM, employeeId: "e2", typeId: "lt", startDate: "2027-01-11", endDate: "2027-01-11", days: 1, status: "approved", approvals: [] };

  // ── Payroll: December validated, January open.
  for (const s of [HM, SS]) {
    db.payrollPeriods[`pp_${s}_12`] = { id: `pp_${s}_12`, siteId: s, month: "2026-12", status: "hr_validated", transitions: [] };
    db.payrollPeriods[`pp_${s}_01`] = { id: `pp_${s}_01`, siteId: s, month: "2027-01", status: "open", transitions: [] };
  }
  for (const e of emps.filter((x) => x.status !== "left")) {
    db.payrollLines[`pl_${e.id}`] = {
      id: `pl_${e.id}`, periodId: `pp_${e.siteId}_12`, siteId: e.siteId, employeeId: e.id, expectedHours: 168, workedHours: 168, overtimeHours: 0, justifiedAbsenceDays: 0,
      unjustifiedAbsenceDays: 0, paidLeaveDays: 0, sickDays: 0, unpaidLeaveDays: 0, trainingDays: 0, bonuses: [], deductions: [],
      indicativeCostMillimes: e.siteId === HM ? 1_400_000 : 1_300_000, anomalies: 0, sourceLeaveIds: [], status: "validated", corrections: [], computedAt: "2027-01-05T09:00:00+01:00",
    };
  }

  // ── Training
  db.trainers.tr_int = trainer("tr_int", "internal", [HM]);
  db.trainers.tr_ext = trainer("tr_ext", "external", [HM, SS], { hourlyRateMillimes: 30_000, maxHoursPerWeek: 4 });
  const sesA = session("ses_a", HM, { status: "ongoing", startDate: "2027-01-04", endDate: "2027-02-28" });
  const sesB = session("ses_b", HM, { status: "open", startDate: "2027-01-25", endDate: "2027-02-25", capacity: 12, enrollmentOpen: true });
  const sesC = session("ses_c", SS, { status: "completed", startDate: "2026-12-14", endDate: "2027-01-10", leadTrainerId: "tr_ext" });
  const sesD = session("ses_d", SS, { status: "open", activity: "b2b", companyId: "co", startDate: "2027-01-20", endDate: "2027-03-01", enrollmentOpen: true, leadTrainerId: "tr_ext" });
  const sesE = session("ses_e", SS, { status: "cancelled", startDate: "2027-01-18", endDate: "2027-01-30" });
  for (const s of [sesA, sesB, sesC, sesD, sesE]) db.sessions[s.id] = s;

  const slots = [
    slot("sl_a1", sesA, "2027-01-05"), slot("sl_a2", sesA, "2027-01-07"), slot("sl_a3", sesA, "2027-01-11"), slot("sl_a4", sesA, "2027-01-19", { status: "scheduled" }),
    slot("sl_c1", sesC, "2027-01-06"), slot("sl_c2", sesC, "2027-01-08"), slot("sl_c3", sesC, "2026-12-16"),
    slot("sl_c4", sesC, "2027-01-13"), // done, attendance never taken
    slot("sl_d1", sesD, "2027-01-20", { status: "scheduled", start: "14:00", end: "17:00" }),
    slot("sl_d2", sesD, "2027-01-21", { status: "scheduled", start: "14:00", end: "17:00" }),
    slot("sl_b1", sesB, "2027-01-20", { status: "scheduled", trainerId: "tr_ext", start: "13:00", end: "15:00" }), // overlaps sl_d1 (same trainer)
    slot("sl_a5", sesA, "2027-01-12", { status: "cancelled" }),
  ];
  for (const s of slots) db.slots[s.id] = s;

  let n = 0;
  const addLearners = (s: Session, count: number, status: Enrollment["status"], siteId: Id) => {
    const out: Enrollment[] = [];
    for (let i = 0; i < count; i++) {
      n++;
      const l = learner(`l${n}`, siteId);
      db.learners[l.id] = l;
      const e = enrollment(`en${n}`, s, l.id, status);
      db.enrollments[e.id] = e;
      out.push(e);
    }
    return out;
  };
  const enA = addLearners(sesA, 8, "in_progress", HM);
  addLearners(sesB, 3, "validated", HM);
  addLearners(sesB, 2, "pending", HM);
  const enC = [...addLearners(sesC, 4, "completed", SS), ...addLearners(sesC, 1, "failed", SS)];
  addLearners(sesD, 7, "validated", SS);

  const att = (id: Id, sl: SessionSlot, e: Enrollment, status: Attendance["status"]) => {
    db.attendance[id] = { id, slotId: sl.id, sessionId: sl.sessionId, enrollmentId: e.id, learnerId: e.learnerId, status, method: "manual", markedBy: "x", markedAt: `${sl.date}T12:00:00+01:00`, corrections: [] };
  };
  enA.forEach((e, i) => {
    for (const [j, sl] of [slots[0], slots[1], slots[2]].entries()) {
      if (!sl) continue;
      // First learner misses 2 of 3 sessions → below 70 %.
      att(`at_${sl.id}_${e.id}`, sl, e, i === 0 && j > 0 ? "absent" : i === 1 && j === 0 ? "late" : "present");
    }
  });
  enC.forEach((e, i) => {
    for (const sl of [slots[4], slots[5], slots[6]]) if (sl) att(`at_${sl.id}_${e.id}`, sl, e, i === 4 ? "absent" : "present");
  });
  enC.forEach((e, i) => {
    const ev: Evaluation = {
      id: `ev_${e.id}`, sessionId: sesC.id, enrollmentId: e.id, ratings: { content: 3, trainer: 3, organisation: 3, overall: [3, 3, 4, 3, 2][i] ?? 3 }, submittedAt: "2027-01-11T10:00:00+01:00",
    };
    db.evaluations[ev.id] = ev;
  });
  // A likely duplicate learner (same e-mail as l1).
  db.learners.ldup = learner("ldup", HM, { firstName: "Ll1", email: "l1@x.tn" });

  // ── B2B
  db.b2bRequests.b1 = {
    id: "b1", siteId: HM, companyId: "co", contactId: "c", need: "", courseIds: [], headcount: 10, preferredFrom: "2027-02-01", preferredTo: "2027-02-28",
    preferredModality: "presentiel", location: "on_site_hlv", status: "proposal_sent", ownerUserId: "x", sessionIds: [], estimatedAmountMillimes: 5_000_000,
    history: [{ status: "new", at: "2026-12-01T09:00:00+01:00", by: "x" }, { status: "proposal_sent", at: "2027-01-10T09:00:00+01:00", by: "x" }], createdAt: "2026-12-01T09:00:00+01:00",
  };
  db.b2bRequests.b2 = { ...db.b2bRequests.b1, id: "b2", siteId: SS, status: "lost", estimatedAmountMillimes: 2_000_000, history: [{ status: "new", at: "2026-11-01T09:00:00+01:00", by: "x" }, { status: "lost", at: "2026-12-20T09:00:00+01:00", by: "x" }], createdAt: "2026-11-01T09:00:00+01:00" };

  // ── Targets (January): fill 75 % per site, learners trained per site.
  for (const s of [HM, SS]) {
    db.targets[`t_fill_${s}`] = { id: `t_fill_${s}`, siteId: s, month: "2027-01", kpiKey: "trn.fill_rate", value: 0.75 };
    db.targets[`t_lt_${s}`] = { id: `t_lt_${s}`, siteId: s, month: "2027-01", kpiKey: "trn.learners_trained", value: 5 };
  }
  return db;
}
