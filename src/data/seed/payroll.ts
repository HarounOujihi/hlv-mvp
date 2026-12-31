import type { PayrollLine, PayrollPeriod, PayrollStatus } from "@/domain/types";
import { eachDay, minutesOf, monthEnd, weekday } from "@/lib/dates";
import { SITE_HM, SITE_SS, U, at, type SeedCtx } from "./ctx";
import type { LeaveDayMap } from "./leave";

const EMPLOYER_RATE = 1.1657; // CNSS employer share placeholder ("règle à confirmer")

const PERIODS: { month: string; status: PayrollStatus; steps: [PayrollStatus, string, string][] }[] = [
  { month: "2026-10", status: "archived", steps: [["site_checked", "2026-11-03", "10:15"], ["hr_validated", "2026-11-05", "15:30"], ["sent_to_payroll", "2026-11-06", "09:00"], ["archived", "2026-11-25", "11:00"]] },
  { month: "2026-11", status: "archived", steps: [["site_checked", "2026-12-02", "10:40"], ["hr_validated", "2026-12-04", "16:00"], ["sent_to_payroll", "2026-12-07", "09:20"], ["archived", "2026-12-24", "10:30"]] },
  { month: "2026-12", status: "hr_validated", steps: [["site_checked", "2027-01-05", "11:00"], ["hr_validated", "2027-01-07", "17:10"]] },
  { month: "2027-01", status: "open", steps: [] },
];

export function buildPayroll(ctx: SeedCtx, leaveDays: LeaveDayMap): void {
  const { db, rng, holidays } = ctx;
  const entriesByEmpDate = new Map<string, (typeof db.timeEntries)[string]>();
  for (const e of Object.values(db.timeEntries)) entriesByEmpDate.set(`${e.employeeId}|${e.date}`, e);

  for (const siteId of [SITE_HM, SITE_SS]) {
    const site = db.sites[siteId]!;
    const siteKey = site.code.toLowerCase();
    const siteMgr = siteId === SITE_HM ? U.karim : U.amira;
    for (const p of PERIODS) {
      const period: PayrollPeriod = {
        id: `pp_${siteKey}_${p.month.replace("-", "")}`,
        siteId,
        month: p.month,
        status: p.status,
        transitions: p.steps.map(([to, d, t]) => ({ to, by: to === "site_checked" ? siteMgr : U.nadia, at: at(d, t) })),
      };
      db.payrollPeriods[period.id] = period;
      if (p.status === "open") continue;

      const from = `${p.month}-01`;
      const to = monthEnd(p.month);
      const computedAt = at(p.steps[0]![1], "09:00");
      for (const emp of Object.values(db.employees)) {
        if (emp.siteId !== siteId || emp.hireDate > to || (emp.endDate && emp.endDate < from)) continue;
        const contract = db.contracts[emp.currentContractId]!;
        const schedule = db.workSchedules[emp.workScheduleId]!;
        const leaves = leaveDays.get(emp.id);
        let expectedMin = 0;
        let workedMin = 0;
        let overtimeMin = 0;
        let anomalies = 0;
        const counts = { lt_cp: 0, lt_mal: 0, lt_ss: 0, lt_form: 0, other: 0 };
        let unjustified = 0;
        const hasEntries = p.month >= "2026-11";
        for (const d of eachDay(from, to)) {
          if (d < emp.hireDate || (emp.endDate && d > emp.endDate)) continue;
          const day = schedule.days.find((x) => x.weekday === weekday(d));
          if (!day || holidays.has(d)) continue;
          const dayMin = minutesOf(day.end) - minutesOf(day.start) - day.breakMinutes;
          expectedMin += dayMin;
          const leaveType = leaves?.get(d);
          if (leaveType) {
            if (leaveType in counts) counts[leaveType as keyof typeof counts]++;
            else counts.other++;
            continue;
          }
          if (!hasEntries) {
            workedMin += dayMin;
            continue;
          }
          const e = entriesByEmpDate.get(`${emp.id}|${d}`);
          if (!e) continue;
          if (e.status === "anomaly") anomalies++;
          if (e.anomalies.includes("absent_unjustified")) unjustified++;
          if (e.clockIn && e.clockOut) {
            const w = minutesOf(e.clockOut) - minutesOf(e.clockIn) - e.breakMinutes;
            workedMin += w;
            if (e.anomalies.includes("overtime")) overtimeMin += Math.max(0, w - dayMin);
          }
        }
        if (!hasEntries && rng.chance(0.1)) overtimeMin += rng.int(2, 8) * 60;
        const workedHours = Math.round((workedMin / 60) * 10) / 10;
        const overtimeHours = Math.round((overtimeMin / 60) * 10) / 10;
        const gross = contract.grossMonthlyMillimes;
        const hourly = gross / ((contract.weeklyHours * 52) / 12);
        const bonuses = [{ label: "Prime de transport", amountMillimes: 60_000 }];
        if (schedule.weeklyHours > 40) bonuses.push({ label: "Prime de panier", amountMillimes: 45_000 });
        const deductions: PayrollLine["deductions"] =
          counts.lt_ss > 0 ? [{ label: "Congé sans solde", amountMillimes: Math.round((gross / 26) * counts.lt_ss) }] : [];
        const brut =
          gross + bonuses.reduce((s, b) => s + b.amountMillimes, 0) - deductions.reduce((s, b) => s + b.amountMillimes, 0) + hourly * 1.25 * overtimeHours;
        const sourceLeaveIds = Object.values(db.leaveRequests)
          .filter((lr) => lr.employeeId === emp.id && lr.status === "approved" && lr.startDate <= to && lr.endDate >= from)
          .map((lr) => lr.id);
        const line: PayrollLine = {
          id: `pl_${emp.id.slice(4)}_${p.month.replace("-", "")}`,
          periodId: period.id,
          siteId,
          employeeId: emp.id,
          expectedHours: Math.round((expectedMin / 60) * 10) / 10,
          workedHours,
          overtimeHours,
          justifiedAbsenceDays: counts.other,
          unjustifiedAbsenceDays: unjustified,
          paidLeaveDays: counts.lt_cp,
          sickDays: counts.lt_mal,
          unpaidLeaveDays: counts.lt_ss,
          trainingDays: counts.lt_form,
          bonuses,
          deductions,
          indicativeCostMillimes: Math.round(brut * EMPLOYER_RATE),
          anomalies,
          sourceLeaveIds,
          status: "validated",
          corrections: [],
          computedAt,
        };
        db.payrollLines[line.id] = line;
      }
    }
  }

  // RH-04: a correction recorded after HR validation (December, Hammamet restaurant).
  const corrected = db.payrollLines["pl_hm_013_202612"];
  if (corrected) {
    const before = corrected.overtimeHours;
    corrected.overtimeHours = Math.round((before + 3) * 10) / 10;
    corrected.corrections.push({
      field: "overtimeHours",
      before,
      after: corrected.overtimeHours,
      reason: "Heures supplémentaires du banquet du 19/12 non badgées — feuille de service signée",
      by: U.nadia,
      at: at("2027-01-08", "10:20"),
      status: "approved",
      approvedBy: U.nadia,
    });
  }
}
