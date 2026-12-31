"use client";

import { useCallback, useMemo } from "react";
import { useCollection } from "@/data/store";
import type { SiteOf } from "@/data/scoped";
import type { DB, Department, Employee, Id, ISODate, LeaveRequest, PayrollPeriod } from "@/domain/types";
import { minutesOf } from "@/lib/dates";
import { nowTime, today } from "@/lib/clock";
import { useEnum, useL } from "@/lib/i18n";

// ───────────── Site resolvers (module level: stable identity for useScopedList) ─────────────
export const contractSite: SiteOf<"contracts"> = (c, db) => db.employees[c.employeeId]?.siteId;
export const balanceSite: SiteOf<"leaveBalances"> = (b, db) => db.employees[b.employeeId]?.siteId;

/** National holidays + site-specific ones + the site's local holidays. */
export function holidaysFor(db: Pick<DB, "holidays" | "sites">, siteId: Id | undefined): Set<ISODate> {
  const out = new Set<ISODate>();
  for (const h of Object.values(db.holidays)) if (!h.siteId || h.siteId === siteId) out.add(h.date);
  if (siteId) for (const d of db.sites[siteId]?.settings.localHolidays ?? []) out.add(d);
  return out;
}

export function useHolidaySet(siteId: Id | undefined): Set<ISODate> {
  const holidays = useCollection("holidays");
  const sites = useCollection("sites");
  return useMemo(() => holidaysFor({ holidays, sites }, siteId), [holidays, sites, siteId]);
}

export function fullName(e: Pick<Employee, "firstName" | "lastName">): string {
  return `${e.firstName} ${e.lastName}`;
}

/** Business "now" used by the anomaly rules. */
export function asOfNow(): { date: ISODate; minutes: number } {
  return { date: today(), minutes: minutesOf(nowTime()) };
}

export function useDepartmentLabel(): (dep: Department | undefined) => string {
  const l = useL();
  const te = useEnum();
  return useCallback((dep) => (dep ? (dep.name ? l(dep.name) : te("departmentKind", dep.kind)) : "—"), [l, te]);
}

/** Approved leave covering `date` for an employee. */
export function approvedLeaveOn(requests: Record<Id, LeaveRequest>, employeeId: Id, date: ISODate): LeaveRequest | undefined {
  return Object.values(requests).find((r) => r.employeeId === employeeId && r.status === "approved" && r.startDate <= date && r.endDate >= date);
}

export function periodFor(periods: Record<Id, PayrollPeriod>, siteId: Id, date: ISODate): PayrollPeriod | undefined {
  const month = date.slice(0, 7);
  return Object.values(periods).find((p) => p.siteId === siteId && p.month === month);
}

/** dd/mm/yyyy: neutral date used inside stored notification params. */
export function dmy(d: ISODate): string {
  return `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
}
