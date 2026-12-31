import { describe, expect, it } from "vitest";
import {
  KPI_KEYS, KPI_META, b2bFunnel, combineKpi, computeKpi, computeKpiBySite, delta, kpiSeries, kpiTarget, periodOf, previousPeriod, targetStatus,
} from "@/domain/rules/kpi";
import { AS_OF, HM, NB, SS, buildFixture } from "./steering-fixture";

const JAN = { from: "2027-01-01", to: "2027-01-31", asOf: AS_OF };
const db = buildFixture();

describe("computeKpi — values", () => {
  it("computes training ratios as Σnum/Σden on the sites asked", () => {
    const hm = computeKpi(db, "trn.fill_rate", { ...JAN, sites: new Set([HM]) });
    expect(hm).toMatchObject({ num: 11, den: 22, value: 0.5 });
    const ss = computeKpi(db, "trn.fill_rate", { ...JAN, sites: new Set([SS]) });
    expect(ss).toMatchObject({ num: 7, den: 10, value: 0.7 });
  });

  it("counts headcount at the snapshot day and ignores people who left", () => {
    expect(computeKpi(db, "hr.headcount", { ...JAN, sites: "all" }).value).toBe(7);
    expect(computeKpi(db, "hr.headcount", { ...JAN, sites: new Set([SS]) }).value).toBe(3);
  });

  it("counts leave inside the period, absences and overtime from time entries", () => {
    expect(computeKpi(db, "hr.leave_days", { ...JAN, sites: "all" }).value).toBe(9);
    // e3: 07:58 → 19:02 − 60 min break = 10h04 worked vs 8h expected.
    const ot = computeKpi(db, "hr.overtime_hours", { ...JAN, sites: new Set([HM]) });
    expect(ot.value).toBeCloseTo(2 + 4 / 60, 5);
    expect(computeKpi(db, "hr.open_anomalies", { ...JAN, sites: "all" }).value).toBe(2);
  });

  it("satisfaction, completion, distinct learners and trainer cost", () => {
    const sat = computeKpi(db, "trn.satisfaction", { ...JAN, sites: "all" });
    expect(sat).toMatchObject({ num: 15, den: 5, value: 3 });
    expect(computeKpi(db, "trn.completion_rate", { ...JAN, sites: "all" }).value).toBeCloseTo(0.8);
    expect(computeKpi(db, "trn.learners_trained", { ...JAN, sites: "all" }).value).toBe(4);
    // 3 done SS slots in January by the external trainer, 3h × 30 TND.
    expect(computeKpi(db, "trn.trainer_cost", { ...JAN, sites: new Set([SS]) }).value).toBe(270_000);
    expect(computeKpi(db, "trn.cancellations", { ...JAN, sites: "all" }).value).toBe(2);
  });

  it("reads the B2B pipeline status at the snapshot day", () => {
    expect(computeKpi(db, "trn.b2b_pipeline", { ...JAN, sites: "all" })).toMatchObject({ value: 1, amountMillimes: 5_000_000 });
    const funnel = b2bFunnel(db, "all", "2027-01-05");
    expect(funnel.find((f) => f.status === "new")?.count).toBe(1);
    expect(funnel.find((f) => f.status === "lost")?.count).toBe(1);
  });
});

describe("computeKpi — completeness (missing data never becomes zero)", () => {
  it("flags the SS 12/01 missing import on SS and on the global value", () => {
    const ss = computeKpi(db, "hr.absence_rate", { ...JAN, sites: new Set([SS]) });
    expect(ss.completeness).toBeLessThan(1);
    expect(ss.missingReasons).toContainEqual({ code: "time_import_missing", siteId: SS, dates: ["2027-01-12"] });
    expect(computeKpi(db, "hr.absence_rate", { ...JAN, sites: new Set([HM]) }).completeness).toBe(1);
    const all = computeKpi(db, "hr.absence_rate", { ...JAN, sites: "all" });
    expect(all.completeness).toBeLessThan(1);
    expect(all.completeness).toBeGreaterThan(ss.completeness);
  });

  it("excludes the uncovered day from numerator and denominator", () => {
    // SS: 3 employees × 9 working days (1–13 Jan, 14 = holiday) minus the gap day = 3 × 8 × 8h.
    const ss = computeKpi(db, "hr.absence_rate", { ...JAN, sites: new Set([SS]) });
    expect(ss.den).toBe(3 * 8 * 8);
    // e6 on leave from the 4th: 7 covered days.
    expect(ss.num).toBe(7 * 8);
  });

  it("returns null (not 0) when no data exists for the period", () => {
    const oct = computeKpi(db, "hr.absence_rate", { from: "2026-10-01", to: "2026-10-31", asOf: AS_OF, sites: "all" });
    expect(oct.value).toBeNull();
    expect(oct.completeness).toBe(0);
    expect(computeKpi(db, "trn.satisfaction", { from: "2026-10-01", to: "2026-10-31", asOf: AS_OF, sites: "all" }).value).toBeNull();
    expect(computeKpi(db, "hr.payroll_cost_validated", { ...JAN, sites: "all" })).toMatchObject({ value: null, completeness: 0 });
  });

  it("flags done slots without attendance", () => {
    const r = computeKpi(db, "trn.attendance_rate", { ...JAN, sites: new Set([SS]) });
    expect(r.missingReasons).toContainEqual({ code: "attendance_not_taken", siteId: SS, count: 1 });
    expect(r.completeness).toBeCloseTo(2 / 3);
  });

  it("does not throw on an empty database", () => {
    const empty = buildFixture();
    for (const k of ["employees", "timeEntries", "sessions", "slots", "enrollments", "attendance", "evaluations", "b2bRequests", "payrollPeriods"] as const) empty[k] = {};
    for (const key of KPI_KEYS) {
      const r = computeKpi(empty, key, { ...JAN, sites: "all" });
      expect(r.value === null || r.value === 0).toBe(true);
    }
  });
});

describe("consolidation [REC-04]", () => {
  for (const period of [JAN, { from: "2026-12-01", to: "2026-12-31", asOf: AS_OF }, { from: "2026-11-01", to: "2027-01-31", asOf: AS_OF }]) {
    it(`global == combination of sites for every KPI (${period.from} → ${period.to})`, () => {
      for (const key of KPI_KEYS) {
        const global = computeKpi(db, key, { ...period, sites: "all" });
        const { total } = computeKpiBySite(db, key, [HM, SS, NB], period);
        if (global.value == null) expect(total.value, key).toBeNull();
        else expect(total.value, key).toBeCloseTo(global.value, 9);
        expect(total.completeness, key).toBeCloseTo(global.completeness, 10);
        if (KPI_META[key].aggregation === "ratio") {
          expect(total.num, key).toBeCloseTo(global.num ?? 0, 9);
          expect(total.den, key).toBeCloseTo(global.den ?? 0, 9);
        }
      }
    });
  }

  it("aggregates ratios as Σnum/Σden, not as the mean of site ratios", () => {
    const hm = computeKpi(db, "trn.fill_rate", { ...JAN, sites: new Set([HM]) });
    const ss = computeKpi(db, "trn.fill_rate", { ...JAN, sites: new Set([SS]) });
    const total = combineKpi("trn.fill_rate", [hm, ss]);
    expect(total.value).toBeCloseTo(18 / 32);
    expect(total.value).not.toBeCloseTo(((hm.value ?? 0) + (ss.value ?? 0)) / 2);
  });

  it("activity-filtered totals still equal Σ sites for every KPI", () => {
    for (const activities of [new Set(["b2b"] as const), new Set(["formation_pro"] as const), new Set(["formation_pro", "formation_initiale"] as const)]) {
      for (const key of KPI_KEYS) {
        const global = computeKpi(db, key, { ...JAN, activities, sites: "all" });
        const { total } = computeKpiBySite(db, key, [HM, SS, NB], { ...JAN, activities });
        if (global.value == null) expect(total.value, key).toBeNull();
        else expect(total.value, key).toBeCloseTo(global.value, 9);
        expect(total.completeness, key).toBeCloseTo(global.completeness, 10);
      }
    }
  });

  it("narrows training KPIs by activity and leaves HR KPIs unchanged", () => {
    const b2b = new Set(["b2b"] as const);
    const pro = new Set(["formation_pro"] as const);
    expect(computeKpi(db, "trn.fill_rate", { ...JAN, sites: "all", activities: b2b })).toMatchObject({ num: 7, den: 10 });
    expect(computeKpi(db, "trn.fill_rate", { ...JAN, sites: "all", activities: pro })).toMatchObject({ num: 11, den: 22 });
    expect(computeKpi(db, "trn.b2b_sessions", { ...JAN, sites: "all", activities: pro }).value).toBe(0);
    expect(computeKpi(db, "trn.b2b_pipeline", { ...JAN, sites: "all", activities: pro }).value).toBe(0);
    for (const key of ["hr.absence_rate", "hr.headcount", "hr.open_anomalies"] as const)
      expect(computeKpi(db, key, { ...JAN, sites: "all", activities: b2b })).toEqual(computeKpi(db, key, { ...JAN, sites: "all" }));
  });

  it("unions distinct learners", () => {
    const a = { ...computeKpi(db, "trn.learners_trained", { ...JAN, sites: new Set([SS]) }) };
    expect(combineKpi("trn.learners_trained", [a, a]).value).toBe(a.value);
  });
});

describe("periods, series and targets", () => {
  it("builds month / last month / quarter / custom periods and their previous periods", () => {
    expect(periodOf("month", AS_OF)).toEqual({ from: "2027-01-01", to: "2027-01-31" });
    expect(periodOf("last_month", AS_OF)).toEqual({ from: "2026-12-01", to: "2026-12-31" });
    expect(periodOf("quarter", AS_OF)).toEqual({ from: "2027-01-01", to: "2027-03-31" });
    expect(previousPeriod(periodOf("quarter", AS_OF))).toEqual({ from: "2026-10-01", to: "2026-12-31" });
    expect(previousPeriod({ from: "2027-01-05", to: "2027-01-14" })).toEqual({ from: "2026-12-26", to: "2027-01-04" });
    expect(periodOf("custom", AS_OF, { from: "2027-01-10", to: "2027-01-01" })).toEqual({ from: "2027-01-01", to: "2027-01-31" });
  });

  it("returns one result per month", () => {
    const series = kpiSeries(db, "hr.absence_rate", { sites: "all", asOf: AS_OF }, ["2026-11", "2026-12", "2027-01"]);
    expect(series).toHaveLength(3);
    expect(series[0]?.value).toBeNull();
    expect(series[1]?.value).toBe(0);
  });

  it("sums additive targets and averages ratio targets over the scope", () => {
    expect(kpiTarget(db, "trn.fill_rate", "all", periodOf("month", AS_OF))).toBe(0.75);
    expect(kpiTarget(db, "trn.learners_trained", "all", periodOf("month", AS_OF))).toBe(10);
    expect(kpiTarget(db, "trn.learners_trained", new Set([HM]), periodOf("month", AS_OF))).toBe(5);
    expect(kpiTarget(db, "trn.satisfaction", "all", periodOf("month", AS_OF))).toBeNull();
  });

  it("rates values against targets in the KPI direction", () => {
    expect(targetStatus("trn.fill_rate", 0.8, 0.75)).toBe("ok");
    expect(targetStatus("trn.fill_rate", 0.72, 0.75)).toBe("warn");
    expect(targetStatus("trn.fill_rate", 0.5, 0.75)).toBe("crit");
    expect(targetStatus("hr.absence_rate", 0.03, 0.04)).toBe("ok");
    expect(targetStatus("hr.absence_rate", null, 0.04)).toBeNull();
    expect(delta(110, 100)).toBeCloseTo(0.1);
    expect(delta(1, 0)).toBeNull();
  });
});
