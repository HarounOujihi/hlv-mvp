import { describe, expect, it } from "vitest";
import type { LeaveRequest, TimeEntry, WorkSchedule } from "@/domain/types";
import {
  balanceView, buildApprovals, cancelPolicy, checkTransition, computePayrollLine, contractAlerts, decideLeave, detectAnomalies, entryStatus,
  findDuplicates, findOverlap, leaveDayCount, nextMatricule, parseTimeCsv, previousPayrollStatus, workedMinutes, type ImportLookup,
} from "@/domain/rules/hr";

const STD: WorkSchedule = {
  id: "ws",
  name: { fr: "Std" },
  weeklyHours: 40,
  days: [1, 2, 3, 4, 5].map((weekday) => ({ weekday, start: "08:00", end: "17:00", breakMinutes: 60 })),
};

function entry(date: string, clockIn?: string, clockOut?: string, extra: Partial<TimeEntry> = {}): TimeEntry {
  return {
    id: `te_${date}`, siteId: "site_ss", employeeId: "emp", date, expectedStart: "08:00", expectedEnd: "17:00",
    breakMinutes: 60, source: "badge", status: "ok", anomalies: [], corrections: [], clockIn, clockOut, ...extra,
  };
}

const AS_OF = { date: "2027-01-15", minutes: 9 * 60 + 30 };

describe("worked minutes", () => {
  it("subtracts the scheduled break and needs both clock events", () => {
    expect(workedMinutes(entry("2027-01-11", "07:55", "17:05"))).toBe(490);
    expect(workedMinutes(entry("2027-01-11", "08:00"))).toBe(0);
    expect(workedMinutes(entry("2027-01-11", "17:00", "08:00"))).toBe(0);
  });
});

describe("anomaly detection", () => {
  const detect = (e: TimeEntry, justified = false) => detectAnomalies(e, { justified, asOf: AS_OF });

  it("flags an expected day without any clock as an unjustified absence", () => {
    expect(detect(entry("2027-01-11"))).toEqual(["absent_unjustified"]);
  });
  it("does not flag the day in progress before the end of the shift", () => {
    expect(detect(entry("2027-01-15"))).toEqual([]);
    expect(detect(entry("2027-01-15", "07:58"))).toEqual([]);
  });
  it("detects missing in/out, late arrival beyond grace, early leave and overtime", () => {
    expect(detect(entry("2027-01-11", undefined, "17:00"))).toEqual(["missing_in"]);
    expect(detect(entry("2027-01-11", "08:00"))).toEqual(["missing_out"]);
    expect(detect(entry("2027-01-11", "08:10", "17:00"))).toEqual([]);
    expect(detect(entry("2027-01-11", "08:11", "17:00"))).toEqual(["late"]);
    expect(detect(entry("2027-01-11", "08:00", "15:30"))).toEqual(["early_leave"]);
    expect(detect(entry("2027-01-11", "08:00", "17:15"))).toEqual([]);
    expect(detect(entry("2027-01-11", "08:00", "17:16"))).toEqual(["overtime"]);
  });
  it("flags presence on a justified day, accepts absence on it", () => {
    expect(detect(entry("2027-01-11", "08:00", "17:00"), true)).toEqual(["unexpected_presence"]);
    expect(detect(entry("2027-01-11"), true)).toEqual([]);
  });
  it("only blocking anomalies keep the entry open", () => {
    expect(entryStatus(["late", "overtime"], { justified: false, corrected: false })).toBe("ok");
    expect(entryStatus(["missing_out"], { justified: false, corrected: true })).toBe("anomaly");
    expect(entryStatus([], { justified: true, corrected: false })).toBe("justified");
    expect(entryStatus(["late"], { justified: false, corrected: true })).toBe("corrected");
  });
});

describe("working days with holidays", () => {
  const holidays = new Set(["2027-01-14"]);
  it("excludes weekends and public holidays", () => {
    // Mon 11 → Sun 17 Jan 2027: 5 weekdays, 14th is a holiday.
    expect(leaveDayCount("2027-01-11", "2027-01-17", holidays)).toBe(4);
    expect(leaveDayCount("2027-01-25", "2027-01-26", holidays)).toBe(2);
    expect(leaveDayCount("2027-01-16", "2027-01-17", holidays)).toBe(0);
    expect(leaveDayCount("2027-01-26", "2027-01-25", holidays)).toBe(0);
  });
  it("counts half days", () => {
    expect(leaveDayCount("2027-01-25", "2027-01-26", holidays, { start: true })).toBe(1.5);
    expect(leaveDayCount("2027-01-25", "2027-01-26", holidays, { start: true, end: true })).toBe(1);
    expect(leaveDayCount("2027-01-25", "2027-01-25", holidays, { start: true })).toBe(0.5);
  });
});

describe("leave balance and circuit", () => {
  it("computes available and projected balance", () => {
    expect(balanceView({ opening: 10, accrued: 2, taken: 3, pending: 2 })).toEqual({ entitled: 12, taken: 3, pending: 2, available: 9, projected: 7 });
  });

  const base: LeaveRequest = {
    id: "lv1", siteId: "site_ss", employeeId: "emp", typeId: "lt_cp", startDate: "2027-01-25", endDate: "2027-01-26", days: 2,
    status: "submitted", approvals: buildApprovals(false),
  };

  it("blocks overlapping active requests only", () => {
    const others: LeaveRequest[] = [
      { ...base, id: "a", startDate: "2027-01-26", endDate: "2027-01-28", status: "approved" },
      { ...base, id: "b", startDate: "2027-01-20", endDate: "2027-01-25", status: "rejected" },
    ];
    expect(findOverlap(others, "emp", "2027-01-25", "2027-01-26")?.id).toBe("a");
    expect(findOverlap(others, "emp", "2027-01-20", "2027-01-25")).toBeUndefined();
    expect(findOverlap(others, "other", "2027-01-25", "2027-01-26")).toBeUndefined();
  });

  it("walks site manager → HR, and rejection needs a comment", () => {
    const s1 = decideLeave(base, { decision: "approved", actorId: "amira", at: "t1" });
    expect(s1?.status).toBe("manager_approved");
    const s2 = s1 && decideLeave({ ...base, ...s1 }, { decision: "approved", actorId: "nadia", at: "t2" });
    expect(s2?.status).toBe("approved");
    expect(s2?.approvals.map((a) => a.actorId)).toEqual(["amira", "nadia"]);
    expect(decideLeave(base, { decision: "rejected", actorId: "amira", at: "t1", comment: "  " })).toBeNull();
    expect(decideLeave(base, { decision: "rejected", actorId: "amira", at: "t1", comment: "Pic d'activité" })?.status).toBe("rejected");
    expect(decideLeave({ ...base, status: "approved" }, { decision: "approved", actorId: "x", at: "t" })).toBeNull();
    expect(buildApprovals(true).map((a) => a.role)).toEqual(["hr_manager"]);
  });

  it("applies cancel rules", () => {
    expect(cancelPolicy({ status: "submitted" }, { isRequester: true, isHr: false })).toEqual({ allowed: true, reasonRequired: false });
    expect(cancelPolicy({ status: "approved" }, { isRequester: true, isHr: false }).allowed).toBe(false);
    expect(cancelPolicy({ status: "approved" }, { isRequester: false, isHr: true })).toEqual({ allowed: true, reasonRequired: true });
    expect(cancelPolicy({ status: "rejected" }, { isRequester: true, isHr: true }).allowed).toBe(false);
  });
});

describe("payroll line computation", () => {
  const holidays = new Set(["2027-01-01", "2027-01-14"]);
  const leave: LeaveRequest = {
    id: "lv_rec02", siteId: "site_ss", employeeId: "emp", typeId: "lt_cp", startDate: "2027-01-25", endDate: "2027-01-26", days: 2,
    status: "approved", approvals: [],
  };
  const entries = [
    entry("2027-01-04", "08:00", "17:00"),
    entry("2027-01-05", "08:00", "18:30", { anomalies: ["overtime"] }),
    entry("2027-01-06", undefined, undefined, { status: "anomaly", anomalies: ["absent_unjustified"] }),
    entry("2027-01-07", "08:00", undefined, { status: "anomaly", anomalies: ["missing_out"] }),
  ];
  const line = computePayrollLine({
    month: "2027-01",
    asOf: "2027-01-08",
    employee: { id: "emp", hireDate: "2022-09-01" },
    contract: { grossMonthlyMillimes: 1_300_000, weeklyHours: 40 },
    schedule: STD,
    holidays,
    entries,
    leaves: [{ request: leave, type: { code: "CP" } }],
    bonuses: [{ amountMillimes: 60_000 }],
    deductions: [],
  });

  it("expected hours skip weekends and holidays", () => {
    // 21 weekdays in Jan 2027 − 2 holidays = 19 days × 8 h.
    expect(line.expectedHours).toBe(152);
  });
  it("counts paid leave with a link to the request", () => {
    expect(line.paidLeaveDays).toBe(2);
    expect(line.sourceLeaveIds).toEqual(["lv_rec02"]);
    expect(line.days.filter((d) => d.leaveId === "lv_rec02").map((d) => d.date)).toEqual(["2027-01-25", "2027-01-26"]);
  });
  it("sums worked time, overtime, absences, anomalies and missing data", () => {
    expect(line.workedHours).toBe(17.5);
    expect(line.overtimeHours).toBe(1.5);
    expect(line.unjustifiedAbsenceDays).toBe(1);
    expect(line.anomalies).toBe(2);
    // Fri 8 Jan is ≤ asOf with no entry: a data gap, not an absence.
    expect(line.missingDays).toBe(1);
  });
  it("prices overtime and unpaid days into the indicative cost", () => {
    const hourly = 1_300_000 / ((40 * 52) / 12);
    const brut = 1_300_000 + Math.round(hourly * 1.25 * 1.5) - Math.round((1_300_000 / 26) * 1) + 60_000;
    expect(line.indicativeCostMillimes).toBe(Math.round(brut * 1.1657));
  });
});

describe("payroll period transitions", () => {
  const ctx = { lines: 12, openAnomalies: 0, pendingCorrections: 0 };
  it("only allows the next step", () => {
    expect(checkTransition({ status: "open" }, "site_checked", ctx)).toEqual({ ok: true });
    expect(checkTransition({ status: "open" }, "hr_validated", ctx)).toEqual({ ok: false, reason: "not_next" });
    expect(checkTransition({ status: "archived" }, "open", ctx)).toEqual({ ok: false, reason: "not_next" });
  });
  it("blocks site check while anomalies are open or no line was computed", () => {
    expect(checkTransition({ status: "open" }, "site_checked", { ...ctx, openAnomalies: 3 })).toEqual({ ok: false, reason: "open_anomalies" });
    expect(checkTransition({ status: "open" }, "site_checked", { ...ctx, lines: 0 })).toEqual({ ok: false, reason: "no_lines" });
  });
  it("blocks sending to payroll while a correction awaits approval", () => {
    expect(checkTransition({ status: "hr_validated" }, "sent_to_payroll", { ...ctx, pendingCorrections: 1 })).toEqual({ ok: false, reason: "pending_corrections" });
  });
  it("reopens one step back", () => {
    expect(previousPayrollStatus("hr_validated")).toBe("site_checked");
    expect(previousPayrollStatus("open")).toBeUndefined();
  });
});

describe("time import parsing", () => {
  const lookup: ImportLookup = {
    employee: (m) =>
      m === "SS-0004" ? { id: "emp_ss_004", siteId: "site_ss", hireDate: "2022-09-01" }
      : m === "HM-0012" ? { id: "emp_hm_012", siteId: "site_hm", hireDate: "2024-03-04" }
      : undefined,
    existing: (id, date) => (id === "emp_ss_004" && date === "2027-01-13" ? { id: "te_x", hasClock: true } : undefined),
    inScope: (s) => s === "site_ss",
    targetSiteId: "site_ss",
    today: "2027-01-15",
  };
  it("validates rows", () => {
    const rows = parseTimeCsv(
      [
        "matricule;date;heure_entree;heure_sortie",
        "SS-0004;2027-01-12;07:58;17:02",
        "SS-0004;12/01/2027;8h00;17:00",
        "SS-0099;2027-01-12;08:00;17:00",
        "HM-0012;2027-01-12;08:00;17:00",
        "SS-0004;2027-01-13;08:00;17:00",
        "SS-0004;2027-01-11;8h75;17:00",
        "SS-0004;2027-01-20;08:00;17:00",
      ].join("\n"),
      lookup,
    );
    expect(rows.map((r) => r.errors.map((e) => e.code))).toEqual([
      [], ["duplicate_row"], ["unknown_matricule"], ["out_of_scope"], ["already_exists"], ["bad_time"], ["future_date"],
    ]);
    expect(rows[0]).toMatchObject({ date: "2027-01-12", clockIn: "07:58", clockOut: "17:02", employeeId: "emp_ss_004" });
  });
});

describe("employees", () => {
  it("raises CDD and trial alerts within their windows", () => {
    expect(contractAlerts({ type: "cdd", endDate: "2027-01-31", status: "active" }, "2027-01-15")).toEqual([{ kind: "contract_ending", date: "2027-01-31", daysLeft: 16 }]);
    expect(contractAlerts({ type: "cdd", endDate: "2027-06-30", trialEndDate: "2027-01-20", status: "active" }, "2027-01-15")).toEqual([{ kind: "trial_ending", date: "2027-01-20", daysLeft: 5 }]);
    expect(contractAlerts({ type: "cdi", endDate: "2027-01-20", status: "active" }, "2027-01-15")).toEqual([]);
  });
  it("generates matricules and detects duplicates", () => {
    expect(nextMatricule("SS", 2027, ["SS-2027-001", "SS-2027-004", "HM-2027-009"])).toBe("SS-2027-005");
    expect(findDuplicates([{ id: "a", cin: "01234567", phone: "+216 22 333 444" }], { cin: "", phone: "22333444" })).toEqual(["a"]);
    expect(findDuplicates([{ id: "a", cin: "01234567", phone: "+216 22 333 444" }], { cin: "01234567", phone: "" })).toEqual(["a"]);
  });
});
