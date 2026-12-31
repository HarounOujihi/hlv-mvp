import type { AuditEntry, ISODate, Notification, RoleKey } from "@/domain/types";
import { addDays } from "@/lib/dates";
import { DEMO_TODAY, SITE_HM, SITE_NB, SITE_SS, U, at, atBetween, pad, type SeedCtx } from "./ctx";
import { LOW_SATISFACTION_SESSION } from "./outcomes";

const fmt = (d: ISODate): string => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
const fmtMonth = (m: string): string => `${m.slice(5, 7)}/${m.slice(0, 4)}`;

type AuditDraft = Omit<AuditEntry, "id">;

export function buildAudit(ctx: SeedCtx): void {
  const { db, rng } = ctx;
  const drafts: AuditDraft[] = [];
  const roleOf = (userId: string): RoleKey | undefined => db.users[userId]?.roleAssignments[0]?.role;
  const push = (d: Omit<AuditDraft, "actorRole">) => {
    const e: AuditDraft = { ...d };
    const role = d.actorId ? roleOf(d.actorId) : undefined;
    if (role) e.actorRole = role;
    drafts.push(e);
  };
  const userOfEmployee = new Map<string, string>();
  for (const u of Object.values(db.users)) if (u.employeeId) userOfEmployee.set(u.employeeId, u.id);

  // Organisation & accounts
  push({ at: at("2026-09-30", "18:05"), actorId: U.sami, action: "site.deactivate", entityType: "site", entityId: SITE_NB, siteId: SITE_NB,
    before: { status: "active" }, after: { status: "inactive" }, reason: "Activité regroupée sur le site de Hammamet" });
  push({ at: at("2026-10-02", "09:40"), actorId: U.sami, action: "role.assign", entityType: "user", entityId: U.faten,
    after: { role: "group_admin", delegatedDomains: ["hr"] }, reason: "Délégation RH pour l'intérim de la gestion des comptes" });
  push({ at: at("2026-12-01", "08:30"), actorId: U.sami, action: "user.disable", entityType: "user", entityId: U.sonia, siteId: SITE_HM,
    before: { active: true }, after: { active: false }, reason: "Départ de l'entreprise le 30/11/2026" });
  push({ at: at("2027-01-12", "08:47"), actorId: U.sonia, action: "auth.login_failed", entityType: "user", entityId: U.sonia, meta: { reason: "disabled" } });
  for (const u of Object.values(db.users)) {
    if (!u.testAccountCode || !u.lastLoginAt) continue;
    push({ at: u.lastLoginAt, actorId: u.id, action: "auth.login", entityType: "user", entityId: u.id });
    push({ at: atBetween(rng, `2027-01-0${rng.int(4, 8)}`, 8 * 60, 18 * 60), actorId: u.id, action: "auth.login", entityType: "user", entityId: u.id });
  }

  // Leave decisions
  for (const lr of Object.values(db.leaveRequests)) {
    const requester = userOfEmployee.get(lr.employeeId);
    if (requester && lr.submittedAt) {
      push({ at: lr.submittedAt, actorId: requester, action: "leave.submit", entityType: "leaveRequest", entityId: lr.id, siteId: lr.siteId });
    }
    for (const a of lr.approvals) {
      if (a.decision === "pending" || !a.actorId || !a.at) continue;
      const e: Omit<AuditDraft, "actorRole"> = {
        at: a.at, actorId: a.actorId, action: a.decision === "approved" ? "leave.approve" : "leave.reject",
        entityType: "leaveRequest", entityId: lr.id, siteId: lr.siteId, meta: { step: a.step },
      };
      if (a.comment) e.reason = a.comment;
      push(e);
    }
    if (lr.status === "cancelled" && lr.submittedAt) {
      push({ at: at(addDays(lr.submittedAt.slice(0, 10), 2), "11:00"), actorId: requester ?? null, action: "leave.cancel", entityType: "leaveRequest",
        entityId: lr.id, siteId: lr.siteId, reason: lr.cancelReason, meta: { employeeId: lr.employeeId } });
    }
  }

  // Time corrections & import
  for (const te of Object.values(db.timeEntries)) {
    for (const c of te.corrections) {
      push({ at: c.at, actorId: c.by, action: "timeEntry.correct", entityType: "timeEntry", entityId: te.id, siteId: te.siteId,
        before: { [c.field]: c.before }, after: { [c.field]: c.after }, reason: c.reason });
    }
  }
  for (const b of Object.values(db.timeImports)) {
    push({ at: b.importedAt, actorId: b.importedBy, action: "time.import", entityType: "timeImport", entityId: b.id, siteId: b.siteId,
      meta: { rows: b.rows, accepted: b.accepted, rejected: b.rejected } });
  }

  // Payroll
  const PAYROLL_ACTION: Record<string, string> = {
    site_checked: "payroll.check_site", hr_validated: "payroll.validate_hr", sent_to_payroll: "payroll.send", archived: "payroll.archive",
  };
  for (const p of Object.values(db.payrollPeriods)) {
    for (const t of p.transitions) {
      push({ at: t.at, actorId: t.by, action: PAYROLL_ACTION[t.to]!, entityType: "payrollPeriod", entityId: p.id, siteId: p.siteId, after: { status: t.to } });
    }
  }
  for (const l of Object.values(db.payrollLines)) {
    for (const c of l.corrections) {
      push({ at: c.at, actorId: c.by, action: "payrollLine.correct", entityType: "payrollLine", entityId: l.id, siteId: l.siteId,
        before: { [c.field]: c.before }, after: { [c.field]: c.after }, reason: c.reason });
    }
  }

  // Training
  for (const s of Object.values(db.sessions)) {
    const manager = s.siteId === SITE_HM ? U.hichem : U.rim;
    push({ at: s.createdAt, actorId: manager, action: "session.create", entityType: "session", entityId: s.id, siteId: s.siteId, after: { code: s.code } });
    if (s.closedAt && s.closedBy) {
      push({ at: s.closedAt, actorId: s.closedBy, action: "session.close", entityType: "session", entityId: s.id, siteId: s.siteId,
        before: { status: "completed" }, after: { status: "closed" } });
      const certs = Object.values(db.enrollments).filter((e) => e.sessionId === s.id && e.certificateId).length;
      push({ at: s.closedAt, actorId: s.closedBy, action: "certificate.issue", entityType: "session", entityId: s.id, siteId: s.siteId, meta: { count: certs } });
    }
    if (s.status === "cancelled") {
      push({ at: at("2027-01-04", "15:30"), actorId: manager, action: "session.cancel", entityType: "session", entityId: s.id, siteId: s.siteId,
        before: { status: "planned" }, after: { status: "cancelled" }, reason: s.cancellationReason });
    }
  }
  for (const a of Object.values(db.attendance)) {
    for (const c of a.corrections) {
      push({ at: c.at, actorId: c.by, action: "attendance.correct", entityType: "attendance", entityId: a.id, siteId: db.sessions[a.sessionId]?.siteId,
        before: { status: c.before }, after: { status: c.after }, reason: c.reason });
    }
  }
  for (const r of Object.values(db.b2bRequests)) {
    r.history.forEach((h, i) => {
      push({ at: h.at, actorId: h.by, action: i === 0 ? "b2b.create" : "b2b.status", entityType: "b2bRequest", entityId: r.id, siteId: r.siteId,
        before: i === 0 ? undefined : { status: r.history[i - 1]!.status }, after: { status: h.status }, reason: h.comment });
    });
  }

  // Announcements
  for (const a of Object.values(db.announcements)) {
    if (!a.publishedAt) continue;
    push({ at: a.publishedAt, actorId: a.authorId, action: "announcement.publish", entityType: "announcement", entityId: a.id,
      siteId: a.siteId ?? undefined, meta: { category: a.category } });
  }

  // Exports
  const exporters: [string, string[], string][] = [
    [U.leila, [SITE_HM, SITE_SS], "dashboard"], [U.karim, [SITE_HM], "employees"], [U.amira, [SITE_SS], "sessions"],
    [U.nadia, [SITE_HM, SITE_SS], "payroll"], [U.hichem, [SITE_HM, SITE_SS], "enrollments"], [U.rim, [SITE_SS], "attendance"], [U.olfa, [SITE_HM, SITE_SS], "costs"],
  ];
  for (let i = 0; i < 24; i++) {
    const [actorId, sites, kind] = exporters[i % exporters.length]!;
    const d = addDays("2026-10-05", rng.int(0, 100));
    push({ at: atBetween(rng, d > "2027-01-14" ? "2027-01-14" : d, 9 * 60, 18 * 60), actorId, action: "export.csv", entityType: "export",
      meta: { kind, rowCount: rng.int(12, 480), sites } });
  }

  // S1/S5: Karim (HM) tried to open Sousse records.
  push({ at: at("2027-01-12", "10:14"), actorId: U.karim, action: "access.denied", entityType: "employee", entityId: "emp_ss_004", siteId: SITE_SS,
    meta: { route: "/hr/employees/view/?id=emp_ss_004" } });
  push({ at: at("2027-01-13", "15:02"), actorId: U.karim, action: "access.denied", entityType: "session", entityId: "ses_ss_007", siteId: SITE_SS,
    meta: { route: "/training/session/?id=ses_ss_007" } });

  drafts
    .filter((d) => d.at <= at(DEMO_TODAY, "09:30"))
    .sort((a, b) => a.at.localeCompare(b.at) || a.action.localeCompare(b.action) || (a.entityId ?? "").localeCompare(b.entityId ?? ""))
    .forEach((d, i) => {
      const id = `aud_${pad(i + 1, 4)}`;
      const entry: AuditEntry = { id, ...d };
      for (const k of ["before", "after", "reason", "siteId", "entityId", "meta"] as const) if (entry[k] === undefined) delete entry[k];
      db.audit[id] = entry;
    });
}

export function buildNotifications(ctx: SeedCtx): void {
  const { db } = ctx;
  const counters = new Map<string, number>();
  const add = (
    userId: string, type: string, key: string, params: Record<string, string | number>, link: string,
    when: string, read: boolean, severity: Notification["severity"] = "info",
  ) => {
    const n = (counters.get(userId) ?? 0) + 1;
    counters.set(userId, n);
    const id = `ntf_${userId.slice(4)}_${pad(n, 2)}`;
    db.notifications[id] = {
      id, userId, type,
      title: { key: `notifications.${key}Title`, params },
      body: { key: `notifications.${key}Body`, params },
      link, read, at: when, severity,
    };
  };

  const leaves = Object.values(db.leaveRequests);
  const siteName = (siteId: string) => db.sites[siteId]!.name.fr;
  const submittedHM = leaves.filter((l) => l.siteId === SITE_HM && l.status === "submitted");
  const submittedSS = leaves.filter((l) => l.siteId === SITE_SS && l.status === "submitted");
  const hrPending = leaves.filter((l) => l.status === "manager_approved");
  const hrPendingSS = hrPending.filter((l) => l.siteId === SITE_SS);
  const openAnomalies = (siteId?: string) =>
    Object.values(db.timeEntries).filter((t) => t.status === "anomaly" && t.date >= "2027-01-01" && (!siteId || t.siteId === siteId)).length;
  const endingCdd = Object.values(db.contracts).filter((c) => c.type === "cdd" && c.status === "active" && c.endDate && c.endDate <= addDays(DEMO_TODAY, 30)).length;
  const empName = (id: string) => `${db.employees[id]!.firstName} ${db.employees[id]!.lastName}`;
  const enr = (sessionId: string, learnerId: string) => Object.values(db.enrollments).find((e) => e.sessionId === sessionId && e.learnerId === learnerId)!;
  const slotOn = (sessionId: string, date: ISODate) => Object.values(db.slots).find((s) => s.sessionId === sessionId && s.date === date)!;
  const count = (sessionId: string, status: string) => Object.values(db.enrollments).filter((e) => e.sessionId === sessionId && e.status === status).length;
  const code = (sessionId: string) => db.sessions[sessionId]!.code;

  const leaveSubmitted = (userId: string, lr: (typeof leaves)[number], when: string) =>
    add(userId, "leave", "leaveSubmitted", { name: empName(lr.employeeId), days: lr.days, start: fmt(lr.startDate), end: fmt(lr.endDate) },
      `/hr/leave/view/?id=${lr.id}`, when, false);

  // A1 Sami
  add(U.sami, "org", "siteDeactivated", { site: siteName(SITE_NB) }, `/sites/view/?id=${SITE_NB}`, at("2026-09-30", "18:06"), true);
  add(U.sami, "org", "userDisabled", { name: "Sonia Mejri" }, `/users/view/?id=${U.sonia}`, at("2026-12-01", "08:31"), true);
  add(U.sami, "audit", "accessDenied", { count: 2, name: "Karim Jaziri" }, "/audit/", at("2027-01-13", "15:03"), false, "warning");
  add(U.sami, "org", "backup", { days: 12 }, "/settings/", at("2027-01-15", "08:00"), false);
  // A2 Leïla
  add(U.leila, "kpi", "kpiAlert", { count: 4 }, "/dashboard/executive/", at("2027-01-15", "07:30"), false, "warning");
  const lowSat = Object.values(db.evaluations).filter((e) => e.sessionId === LOW_SATISFACTION_SESSION);
  const lowScore = lowSat.length ? Math.round((lowSat.reduce((s, e) => s + e.ratings.overall, 0) / lowSat.length) * 10) / 10 : 3.1;
  add(U.leila, "training", "lowSatisfaction", { code: code(LOW_SATISFACTION_SESSION), score: lowScore }, `/training/session/?id=${LOW_SATISFACTION_SESSION}`, at("2026-11-12", "10:00"), true, "warning");
  add(U.leila, "report", "reportReady", { month: fmtMonth("2026-12") }, "/reports/", at("2027-01-05", "08:00"), true);
  add(U.leila, "training", "lowFill", { code: code("ses_hm_020"), count: count("ses_hm_020", "validated"), min: db.sessions.ses_hm_020!.minParticipants, date: fmt("2027-01-25") },
    "/training/session/?id=ses_hm_020", at("2027-01-14", "09:00"), false, "warning");
  // A3 Karim (HM)
  add(U.karim, "leave", "leavePending", { count: submittedHM.length, site: siteName(SITE_HM) }, "/validations/", at("2027-01-15", "08:00"), false, "warning");
  if (submittedHM[0]) leaveSubmitted(U.karim, submittedHM[0], submittedHM[0].submittedAt!);
  add(U.karim, "time", "timeAnomalies", { count: openAnomalies(SITE_HM), site: siteName(SITE_HM) }, "/hr/time/anomalies/", at("2027-01-14", "07:30"), false, "warning");
  add(U.karim, "payroll", "payrollOpen", { month: fmtMonth("2027-01"), count: openAnomalies(SITE_HM), site: siteName(SITE_HM) }, "/hr/payroll/period/?id=pp_hm_202701", at("2027-01-02", "08:00"), true);
  add(U.karim, "training", "lowFill", { code: code("ses_hm_020"), count: count("ses_hm_020", "validated"), min: db.sessions.ses_hm_020!.minParticipants, date: fmt("2027-01-25") },
    "/training/session/?id=ses_hm_020", at("2027-01-14", "09:00"), false, "warning");
  // A4 Amira (SS)
  add(U.amira, "leave", "leavePending", { count: submittedSS.length, site: siteName(SITE_SS) }, "/validations/", at("2027-01-15", "08:00"), false, "warning");
  if (submittedSS[0]) leaveSubmitted(U.amira, submittedSS[0], submittedSS[0].submittedAt!);
  add(U.amira, "time", "timeAnomalies", { count: openAnomalies(SITE_SS), site: siteName(SITE_SS) }, "/hr/time/anomalies/", at("2027-01-14", "07:30"), false, "warning");
  add(U.amira, "time", "importFailed", { site: siteName(SITE_SS), date: fmt("2027-01-12") }, "/hr/time/import/", at("2027-01-13", "07:00"), true, "critical");
  // A5 Nadia (HR group)
  add(U.nadia, "leave", "leavePending", { count: hrPending.length, site: `${siteName(SITE_HM)} + ${siteName(SITE_SS)}` }, "/validations/", at("2027-01-15", "08:00"), false, "warning");
  add(U.nadia, "time", "timeAnomalies", { count: openAnomalies(), site: `${siteName(SITE_HM)} + ${siteName(SITE_SS)}` }, "/hr/time/anomalies/", at("2027-01-14", "07:30"), false, "warning");
  add(U.nadia, "hr", "contractEnding", { count: endingCdd }, "/hr/employees/", at("2027-01-11", "08:00"), false, "warning");
  add(U.nadia, "payroll", "payrollValidated", { month: fmtMonth("2026-12"), site: siteName(SITE_HM) }, "/hr/payroll/period/?id=pp_hm_202612", at("2027-01-07", "17:11"), true);
  add(U.nadia, "time", "importRejected", { count: 2, file: "pointage_SS_2027-01-13.csv" }, "/hr/time/import/", at("2027-01-13", "18:41"), false);
  // A6 Mourad (HR SS)
  add(U.mourad, "leave", "leavePending", { count: hrPendingSS.length, site: siteName(SITE_SS) }, "/validations/", at("2027-01-15", "08:00"), false, "warning");
  add(U.mourad, "time", "importRejected", { count: 2, file: "pointage_SS_2027-01-13.csv" }, "/hr/time/import/", at("2027-01-13", "18:41"), true);
  add(U.mourad, "time", "importFailed", { site: siteName(SITE_SS), date: fmt("2027-01-12") }, "/hr/time/import/", at("2027-01-13", "07:00"), false, "critical");
  add(U.mourad, "payroll", "payrollOpen", { month: fmtMonth("2027-01"), count: openAnomalies(SITE_SS), site: siteName(SITE_SS) }, "/hr/payroll/period/?id=pp_ss_202701", at("2027-01-02", "08:00"), true);
  // A7 Hichem (training)
  add(U.hichem, "training", "conflicts", { count: 4, date: fmt("2027-01-18") }, "/training/conflicts/", at("2027-01-15", "07:45"), false, "critical");
  add(U.hichem, "training", "lowFill", { code: code("ses_hm_020"), count: count("ses_hm_020", "validated"), min: db.sessions.ses_hm_020!.minParticipants, date: fmt("2027-01-25") },
    "/training/session/?id=ses_hm_020", at("2027-01-14", "09:00"), false, "warning");
  add(U.hichem, "training", "waitlist", { code: code("ses_hm_022"), count: count("ses_hm_022", "waitlisted") }, "/training/session/?id=ses_hm_022", at("2027-01-12", "11:20"), true);
  add(U.hichem, "b2b", "b2bRequestNew", { company: "Hôtel Jasmin Bleu", headcount: db.b2bRequests.b2b_01!.headcount }, "/training/b2b/request/?id=b2b_01", at("2027-01-13", "09:16"), false);
  add(U.hichem, "training", "lowSatisfaction", { code: code(LOW_SATISFACTION_SESSION), score: lowScore }, `/training/session/?id=${LOW_SATISFACTION_SESSION}`, at("2026-11-12", "10:00"), true, "warning");
  add(U.hichem, "training", "riskAttendance", { count: 3 }, "/dashboard/training/", at("2027-01-14", "08:00"), false, "warning");
  // A8 Rim (training SS)
  add(U.rim, "training", "waitlist", { code: code("ses_ss_015"), count: count("ses_ss_015", "waitlisted") }, "/training/session/?id=ses_ss_015", at("2027-01-11", "14:05"), false);
  add(U.rim, "b2b", "b2bRequestNew", { company: "Centre de santé Les Pins", headcount: db.b2bRequests.b2b_02!.headcount }, "/training/b2b/request/?id=b2b_02", at("2027-01-11", "09:16"), false);
  add(U.rim, "training", "conflicts", { count: 1, date: fmt("2027-01-18") }, "/training/conflicts/", at("2027-01-15", "07:45"), true, "warning");
  // A9 Olfa (finance)
  add(U.olfa, "payroll", "payrollValidated", { month: fmtMonth("2026-12"), site: siteName(SITE_SS) }, "/hr/payroll/period/?id=pp_ss_202612", at("2027-01-07", "17:12"), false);
  add(U.olfa, "report", "reportReady", { month: fmtMonth("2026-12") }, "/reports/", at("2027-01-05", "08:00"), true);
  add(U.olfa, "kpi", "kpiAlert", { count: 2 }, "/dashboard/site/?id=site_hm", at("2027-01-15", "07:30"), false, "warning");
  // A10 Yosra (trainer HM)
  const yosraSlot = slotOn("ses_hm_013", DEMO_TODAY);
  add(U.yosra, "teach", "attendanceDue", { time: yosraSlot.start, course: "HOT-101", room: db.rooms[yosraSlot.roomId!]!.name.fr }, `/teach/slot/?id=${yosraSlot.id}`, at(DEMO_TODAY, "09:15"), false, "warning");
  add(U.yosra, "teach", "slotsToday", { count: 1, time: yosraSlot.start }, "/teach/", at(DEMO_TODAY, "07:00"), true);
  const roomSlot = slotOn("ses_hm_013", "2027-01-22");
  add(U.yosra, "teach", "roomChanged", { date: fmt("2027-01-22"), room: db.rooms[roomSlot.roomId!]!.name.fr }, `/teach/slot/?id=${roomSlot.id}`, at("2027-01-13", "16:40"), false);
  const yosraLeave = leaves.find((l) => l.employeeId === "emp_hm_007" && l.status === "approved");
  if (yosraLeave) add(U.yosra, "leave", "leaveApproved", { start: fmt(yosraLeave.startDate), end: fmt(yosraLeave.endDate) }, "/me/leave/", yosraLeave.approvals[1]!.at!, true);
  // A11 Mehdi (external trainer)
  add(U.mehdi, "teach", "availability", { from: fmt("2027-01-18"), to: fmt("2027-01-22") }, "/teach/availability/", at("2027-01-06", "18:20"), true);
  add(U.mehdi, "teach", "sessionCancelled", { code: code("ses_hm_025") }, "/teach/sessions/", at("2027-01-08", "10:00"), true, "warning");
  const mehdiSlot = slotOn("ses_ss_009", "2027-01-20");
  add(U.mehdi, "teach", "assignment", { code: code("ses_ss_009"), date: fmt("2027-01-20"), time: mehdiSlot.start }, `/teach/slot/?id=${mehdiSlot.id}`, at("2027-01-11", "12:00"), false);
  // A12 Ines (employee SS)
  const inesLeave = leaves.find((l) => l.employeeId === "emp_ss_004" && l.status === "approved");
  if (inesLeave) add(U.ines, "leave", "leaveApproved", { start: fmt(inesLeave.startDate), end: fmt(inesLeave.endDate) }, "/me/leave/", inesLeave.approvals[1]!.at!, true);
  const inesDraft = leaves.find((l) => l.employeeId === "emp_ss_004" && l.status === "draft");
  if (inesDraft) add(U.ines, "leave", "leaveDraft", { start: fmt(inesDraft.startDate), end: fmt(inesDraft.endDate) }, "/me/leave/", at("2027-01-10", "09:00"), false);
  const inesBal = Object.values(db.leaveBalances).find((b) => b.employeeId === "emp_ss_004" && b.typeId === "lt_cp")!;
  add(U.ines, "leave", "leaveBalance", { year: 2027, days: inesBal.opening + inesBal.accrued - inesBal.taken - inesBal.pending }, "/me/leave/", at("2027-01-02", "08:00"), false);
  // A13 Rami (learner HM)
  const ramiHyg = enr("ses_hm_017", "lrn_hm_001");
  add(U.rami, "lms", "quizPending", { course: "HYG-100", pct: 62 }, `/learn/lesson/?enrollment=${ramiHyg.id}&lesson=les_hyg100_08`, at("2027-01-14", "18:00"), false);
  const ramiSof = enr("ses_hm_010", "lrn_hm_001");
  if (ramiSof.certificateId) {
    add(U.rami, "lms", "certificateIssued", { course: "SOF-100", number: db.certificates[ramiSof.certificateId]!.number },
      `/learn/certificate/?id=${ramiSof.certificateId}`, db.certificates[ramiSof.certificateId]!.issuedAt, true);
  }
  const ramiLng = enr("ses_hm_021", "lrn_hm_001");
  add(U.rami, "lms", "enrollmentValidated", { course: "LNG-110", date: fmt(db.sessions.ses_hm_021!.startDate) }, `/learn/course/?enrollment=${ramiLng.id}`, ramiLng.validatedAt ?? at("2027-01-10", "10:00"), false);
  add(U.rami, "lms", "evaluationRequest", { course: "SOF-100" }, `/learn/course/?enrollment=${ramiSof.id}`, at("2026-12-03", "09:00"), true);
  const ramiHot = enr("ses_hm_013", "lrn_hm_001");
  add(U.rami, "lms", "sessionStart", { course: "HOT-101", time: "09:00" }, `/learn/course/?enrollment=${ramiHot.id}`, at(DEMO_TODAY, "08:30"), false);
  // A14 Salma (learner SS, B2B)
  const salmaLng = enr("ses_ss_007", "lrn_ss_001");
  add(U.salma, "lms", "sessionStart", { course: "LNG-110", time: "10:00" }, `/learn/course/?enrollment=${salmaLng.id}`, at(DEMO_TODAY, "09:00"), false);
  add(U.salma, "lms", "enrollmentValidated", { course: "LNG-110", date: fmt(db.sessions.ses_ss_007!.startDate) }, `/learn/course/?enrollment=${salmaLng.id}`, salmaLng.validatedAt!, true);
  const salmaSof = enr("ses_ss_003", "lrn_ss_001");
  add(U.salma, "lms", "evaluationRequest", { course: "SOF-100" }, `/learn/course/?enrollment=${salmaSof.id}`, at("2026-11-27", "09:00"), false);
  // A15 Walid (client)
  add(U.walid, "b2b", "b2bReceived", { course: "SOF-100" }, "/client/requests/", at("2027-01-13", "09:20"), false);
  add(U.walid, "b2b", "b2bProgress", { course: "HYG-100", count: count("ses_hm_015", "in_progress"), date: fmt(db.sessions.ses_hm_015!.endDate) }, "/client/sessions/", at("2027-01-11", "17:30"), true);
  add(U.walid, "b2b", "sessionStart", { course: "HYG-100", time: "14:00" }, "/client/learners/", at(DEMO_TODAY, "08:30"), false);
  // A16 Sonia (disabled)
  add(U.sonia, "hr", "welcome", { name: "Sonia" }, "/home/", at("2026-10-01", "08:00"), true);
  add(U.sonia, "leave", "leaveBalance", { year: 2026, days: 4 }, "/me/leave/", at("2026-10-01", "08:05"), true);
  add(U.sonia, "report", "reportReady", { month: fmtMonth("2026-10") }, "/home/", at("2026-11-05", "08:00"), false);
  // A17 Faten (admin + HR delegation)
  add(U.faten, "org", "delegation", {}, "/me/access/", at("2026-10-02", "09:41"), true);
  add(U.faten, "audit", "accessDenied", { count: 2, name: "Karim Jaziri" }, "/audit/", at("2027-01-13", "15:03"), false, "warning");
  add(U.faten, "hr", "contractEnding", { count: endingCdd }, "/hr/employees/", at("2027-01-11", "08:00"), false);
}
