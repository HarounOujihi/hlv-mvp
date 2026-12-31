// Pure helpers on ISO date strings (YYYY-MM-DD) and HH:mm, computed in UTC so they
// are independent of the device timezone. Business timezone is Africa/Tunis (UTC+1, no DST).
import type { HHmm, ISODate } from "@/domain/types";

export const TZ = "Africa/Tunis";
export const TZ_OFFSET = "+01:00";

const DAY = 86_400_000;

export function parseDate(d: ISODate): number {
  return Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
}

export function toISODate(ms: number): ISODate {
  return new Date(ms).toISOString().slice(0, 10);
}

export function addDays(d: ISODate, n: number): ISODate {
  return toISODate(parseDate(d) + n * DAY);
}

export function diffDays(a: ISODate, b: ISODate): number {
  return Math.round((parseDate(a) - parseDate(b)) / DAY);
}

/** ISO weekday: 1 = Monday … 7 = Sunday. */
export function weekday(d: ISODate): number {
  const w = new Date(parseDate(d)).getUTCDay();
  return w === 0 ? 7 : w;
}

export function startOfWeek(d: ISODate): ISODate {
  return addDays(d, 1 - weekday(d));
}

export function monthOf(d: ISODate): string {
  return d.slice(0, 7);
}

export function monthStart(month: string): ISODate {
  return `${month}-01`;
}

export function monthEnd(month: string): ISODate {
  const [y, m] = month.split("-").map(Number) as [number, number];
  return toISODate(Date.UTC(y, m, 0));
}

export function addMonths(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const dt = new Date(Date.UTC(y, m - 1 + n, 1));
  return dt.toISOString().slice(0, 7);
}

export function eachDay(from: ISODate, to: ISODate): ISODate[] {
  const out: ISODate[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

export function minutesOf(t: HHmm): number {
  return +t.slice(0, 2) * 60 + +t.slice(3, 5);
}

export function toHHmm(min: number): HHmm {
  const m = Math.max(0, Math.round(min));
  return `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

export function overlaps(aStart: HHmm, aEnd: HHmm, bStart: HHmm, bEnd: HHmm): boolean {
  return minutesOf(aStart) < minutesOf(bEnd) && minutesOf(bStart) < minutesOf(aEnd);
}

/** Combine a business-local date + time into an ISO timestamp (Africa/Tunis). */
export function atLocal(d: ISODate, t: HHmm = "00:00"): string {
  return `${d}T${t}:00${TZ_OFFSET}`;
}

/** Business-local date and time of an epoch ms. */
export function localParts(ms: number): { date: ISODate; time: HHmm; minutes: number } {
  const shifted = new Date(ms + 60 * 60_000); // UTC+1
  const iso = shifted.toISOString();
  const time = iso.slice(11, 16);
  return { date: iso.slice(0, 10), time, minutes: minutesOf(time) };
}

/** Working days between two dates inclusive (Mon–Fri), excluding holidays. */
export function workingDays(from: ISODate, to: ISODate, holidays: ReadonlySet<ISODate> = new Set()): number {
  let n = 0;
  for (const d of eachDay(from, to)) if (weekday(d) <= 5 && !holidays.has(d)) n++;
  return n;
}
