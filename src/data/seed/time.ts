import type { AnomalyType, Correction, TimeEntry, TimeImportBatch } from "@/domain/types";
import { addDays, minutesOf, toHHmm, weekday } from "@/lib/dates";
import { DEMO_TODAY, SITE_HM, SITE_SS, U, at, atBetween, type SeedCtx } from "./ctx";
import { JAN_ANOMALIES, type LeaveDayMap } from "./leave";

const FROM = "2026-11-01";
const LAST_FULL_DAY = "2027-01-14";
/** Sousse daily import failed for this day: no entries at all (data gap). */
export const SS_GAP_DAY = "2027-01-12";
const GRACE = 10;

export function buildTimeEntries(ctx: SeedCtx, leaveDays: LeaveDayMap): void {
  const { db, rng, holidays } = ctx;
  const openAnomalies = new Map(JAN_ANOMALIES.map((a) => [`${a.employeeId}|${a.date}`, a.kind]));
  const nowMin = 9 * 60 + 30;

  for (const emp of Object.values(db.employees)) {
    const until = emp.endDate && emp.endDate < LAST_FULL_DAY ? emp.endDate : DEMO_TODAY;
    if (until < FROM) continue;
    const schedule = db.workSchedules[emp.workScheduleId]!;
    const isHM = emp.siteId === SITE_HM;
    const restaurant = schedule.weeklyHours > 40;
    const leaves = leaveDays.get(emp.id);
    const empKey = emp.id.slice(4);

    for (let d = FROM < emp.hireDate ? emp.hireDate : FROM; d <= until; d = addDays(d, 1)) {
      const day = schedule.days.find((x) => x.weekday === weekday(d));
      if (!day || holidays.has(d)) continue;
      if (emp.siteId === SITE_SS && d === SS_GAP_DAY) continue;
      const startMin = minutesOf(day.start);
      const endMin = minutesOf(day.end);
      const e: TimeEntry = {
        id: `te_${empKey}_${d.slice(2).replaceAll("-", "")}`,
        siteId: emp.siteId,
        employeeId: emp.id,
        date: d,
        breakMinutes: day.breakMinutes,
        source: isHM ? "badge" : "import",
        status: "ok",
        anomalies: [],
        corrections: [],
      };

      if (leaves?.has(d)) {
        e.status = "justified";
        e.source = "manual";
        db.timeEntries[e.id] = e;
        continue;
      }

      const clockInMin = Math.round(rng.normal(startMin - 4, 7));
      if (d === DEMO_TODAY) {
        // Morning clock-ins only; a few people are not in yet.
        if (clockInMin <= nowMin && rng.chance(0.94)) {
          e.clockIn = toHHmm(clockInMin);
          e.source = "badge";
          db.timeEntries[e.id] = e;
        }
        continue;
      }

      const open = openAnomalies.get(`${emp.id}|${d}`);
      if (open) {
        e.status = "anomaly";
        e.anomalies = [open];
        if (open !== "missing_in") e.clockIn = toHHmm(Math.min(clockInMin, startMin + 5));
        if (open === "missing_in" || open === "early_leave") e.clockOut = toHHmm(open === "early_leave" ? endMin - rng.int(75, 120) : endMin + rng.int(0, 10));
        if (open === "absent_unjustified") delete e.clockIn;
        db.timeEntries[e.id] = e;
        continue;
      }

      const anomalies: AnomalyType[] = [];
      if (clockInMin > startMin + GRACE) anomalies.push("late");
      let outMin = endMin + rng.int(-3, 12);
      if (rng.chance(restaurant ? 0.08 : 0.03)) {
        outMin = endMin + rng.int(30, 120);
        anomalies.push("overtime");
      }
      e.clockIn = toHHmm(clockInMin);
      e.clockOut = toHHmm(outMin);
      const missRoll = rng.next();
      const missing: "clockIn" | "clockOut" | null = missRoll < 0.02 ? "clockOut" : missRoll < 0.025 ? "clockIn" : null;
      if (missing) {
        // Historical missing clock events were corrected (reason + approver).
        const c: Correction = {
          field: missing,
          before: null,
          after: e[missing]!,
          reason: missing === "clockOut" ? "Oubli de badge en sortie — confirmé par le responsable" : "Badge défectueux à l'arrivée — présence confirmée",
          by: isHM ? U.karim : U.amira,
          at: atBetween(rng, addDays(d, 1), 9 * 60, 12 * 60),
          status: "approved",
          approvedBy: isHM ? U.nadia : U.mourad,
        };
        e.corrections = [c];
        e.status = "corrected";
        e.source = "manual";
        anomalies.push(missing === "clockOut" ? "missing_out" : "missing_in");
      }
      e.anomalies = anomalies;
      db.timeEntries[e.id] = e;
    }
  }

  const ssRows = Object.values(db.timeEntries).filter((e) => e.siteId === SITE_SS && e.date === "2027-01-13" && e.source === "import").length;
  const batch: TimeImportBatch = {
    id: "imp_ss_20270113",
    siteId: SITE_SS,
    fileName: "pointage_SS_2027-01-13.csv",
    importedAt: at("2027-01-13", "18:40"),
    importedBy: U.mourad,
    rows: ssRows + 2,
    accepted: ssRows,
    rejected: 2,
    errors: [
      { row: 7, message: "Matricule inconnu : SS-0099" },
      { row: 15, message: "Format d'heure invalide : « 8h75 »" },
    ],
  };
  db.timeImports[batch.id] = batch;
}
