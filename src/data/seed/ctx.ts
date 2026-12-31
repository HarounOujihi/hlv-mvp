import type { DB, ISODate, ISODateTime, LocalizedText } from "@/domain/types";
import type { Rng } from "@/lib/rng";
import { atLocal, toHHmm } from "@/lib/dates";
import { AVATAR_COLORS } from "./names";

export const DEMO_TODAY: ISODate = "2027-01-15";
export const WINDOW_START: ISODate = "2026-10-01";
export const WINDOW_END: ISODate = "2027-03-31";
export const SEED_CREATED_AT: ISODateTime = "2026-09-01T08:00:00+01:00";

export const SITE_HM = "site_hm";
export const SITE_SS = "site_ss";
export const SITE_NB = "site_nb";
export type SiteCode = "HM" | "SS" | "NB";
export const SITE_ID: Record<SiteCode, string> = { HM: SITE_HM, SS: SITE_SS, NB: SITE_NB };

export const WS_STD = "ws_std40";
export const WS_REST = "ws_rest48";

/** Ids of the test-account users (A1..A17). */
export const U = {
  sami: "usr_sami",
  leila: "usr_leila",
  karim: "usr_karim",
  amira: "usr_amira",
  nadia: "usr_nadia",
  mourad: "usr_mourad",
  hichem: "usr_hichem",
  rim: "usr_rim",
  olfa: "usr_olfa",
  yosra: "usr_yosra",
  mehdi: "usr_mehdi",
  ines: "usr_ines",
  rami: "usr_rami",
  salma: "usr_salma",
  walid: "usr_walid",
  sonia: "usr_sonia",
  faten: "usr_faten",
} as const;

/** Shared state threaded through every generator. */
export interface SeedCtx {
  rng: Rng;
  db: DB;
  /** National holiday dates. */
  holidays: Set<ISODate>;
}

export function emptyDb(seedVersion: number, demoTime: number): DB {
  return {
    meta: {
      seedVersion,
      demoAnchor: { demoTime, realTime: 0 },
      flags: { finance: false, assistant: true, qrAttendance: true, clientPortal: true },
    },
    sites: {}, departments: {}, users: {}, workSchedules: {}, holidays: {},
    employees: {}, contracts: {}, timeEntries: {}, timeImports: {},
    leaveTypes: {}, leaveRequests: {}, leaveBalances: {}, payrollPeriods: {}, payrollLines: {},
    categories: {}, courses: {}, modules: {}, lessons: {}, quizzes: {}, rooms: {}, trainers: {},
    learners: {}, sessions: {}, slots: {}, enrollments: {}, attendance: {}, lessonProgress: {},
    quizAttempts: {}, evaluations: {}, certificateTemplates: {}, certificates: {}, companies: {},
    b2bRequests: {}, kpiDefinitions: {}, targets: {}, budgetLines: {}, audit: {}, notifications: {}, announcements: {},
  };
}

export const at = (d: ISODate, t = "09:00"): ISODateTime => atLocal(d, t);

/** Random time on a date between two HH:mm bounds (minute precision). */
export function atBetween(rng: Rng, d: ISODate, fromMin: number, toMin: number): ISODateTime {
  return atLocal(d, toHHmm(rng.int(fromMin, toMin)));
}

export const pad = (n: number, w = 3): string => String(n).padStart(w, "0");

export function phone(rng: Rng): string {
  const p = rng.pick(["2", "5", "9", "4"]);
  return `+216 ${p}${rng.int(0, 9)} ${rng.int(100, 999)} ${rng.int(100, 999)}`;
}

export function avatarColor(rng: Rng): string {
  return rng.pick(AVATAR_COLORS);
}

/** Lower-case ascii slug for e-mail local parts. */
export function slug(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "")
    .trim();
}

export const L = (fr: string, en: string, ar: string): LocalizedText => ({ fr, en, ar });
