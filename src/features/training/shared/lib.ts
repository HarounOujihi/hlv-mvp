import {
  ChefHat, ConciergeBell, Handshake, Languages, PartyPopper, ShieldCheck, Table2, Users, type LucideIcon,
} from "lucide-react";
import type { CSSProperties } from "react";
import type { SiteOf } from "@/data/scoped";
import type { Category, DB, Id, ISODate, Learner, Session, SessionSlot, SessionStatus, Trainer } from "@/domain/types";
import { slotMinutes } from "@/domain/rules/training";
import { cyrb53, encodeCode } from "@/lib/hash";

// ───────────── Scope resolvers (module level: stable identity) ─────────────
export const attendanceSite: SiteOf<"attendance"> = (a, db) => db.sessions[a.sessionId]?.siteId;
export const evaluationSite: SiteOf<"evaluations"> = (e, db) => db.sessions[e.sessionId]?.siteId;

// ───────────── Links (trailing slash, query-param details) ─────────────
export const href = {
  course: (id: Id) => `/training/course/?id=${id}`,
  courseEdit: (id?: Id) => (id ? `/training/course/edit/?id=${id}` : "/training/course/edit/"),
  session: (id: Id, tab?: string) => `/training/session/?id=${id}${tab ? `&tab=${tab}` : ""}`,
  newSession: (params?: { course?: Id; b2b?: Id }) => {
    const q = new URLSearchParams();
    if (params?.course) q.set("course", params.course);
    if (params?.b2b) q.set("b2b", params.b2b);
    const s = q.toString();
    return `/training/session/new/${s ? `?${s}` : ""}`;
  },
  learner: (id: Id) => `/training/learner/?id=${id}`,
  trainer: (id: Id) => `/training/trainer/?id=${id}`,
  request: (id: Id) => `/training/b2b/request/?id=${id}`,
  company: (id: Id) => `/training/company/?id=${id}`,
};

// ───────────── People ─────────────
export const personName = (p: Pick<Trainer | Learner, "firstName" | "lastName"> | undefined) => (p ? `${p.firstName} ${p.lastName}` : "—");

// ───────────── Courses ─────────────
export const CATEGORY_ICONS: Partial<Record<string, LucideIcon>> = {
  "concierge-bell": ConciergeBell,
  "chef-hat": ChefHat,
  "shield-check": ShieldCheck,
  languages: Languages,
  table: Table2,
  users: Users,
  handshake: Handshake,
  "party-popper": PartyPopper,
};

export const categoryColor = (category: Category | undefined) => category?.color ?? "#189997";

/** Generated course cover: category-coloured gradient with a soft highlight. */
export function coverStyle(color: string, seed: string): CSSProperties {
  const angle = 120 + (cyrb53(seed) % 60);
  return {
    backgroundImage: `radial-gradient(120% 90% at 100% 0%, ${color}55, transparent 55%), radial-gradient(80% 80% at 0% 100%, #ffffff22, transparent 60%), linear-gradient(${angle}deg, ${color}, ${color}cc 45%, #0e1116 140%)`,
  };
}

export function hasQuiz(db: DB, courseId: Id): boolean {
  return Object.values(db.lessons).some((l) => l.courseId === courseId && l.type === "quiz");
}

// ───────────── Sessions ─────────────
/** Display status: planned/open/full become ongoing/completed from the dates and the clock (plans/06 §B4). */
export function effectiveStatus(session: Session, today: ISODate): SessionStatus {
  if (session.status === "planned" || session.status === "open" || session.status === "full") {
    if (session.endDate < today) return "completed";
    if (session.startDate <= today) return "ongoing";
  }
  if (session.status === "ongoing" && session.endDate < today) return "completed";
  return session.status;
}

export type SessionGroup = "ongoing" | "upcoming" | "open" | "done" | "cancelled";

export function sessionGroup(status: SessionStatus): SessionGroup {
  switch (status) {
    case "ongoing":
      return "ongoing";
    case "open":
    case "full":
      return "open";
    case "completed":
    case "closed":
      return "done";
    case "cancelled":
      return "cancelled";
    default:
      return "upcoming";
  }
}

/** Allowed manual transitions (ongoing/completed are derived). */
export const SESSION_TRANSITIONS: Record<SessionStatus, SessionStatus[]> = {
  draft: ["planned", "open"],
  planned: ["open", "draft"],
  open: ["full", "planned"],
  full: ["open"],
  ongoing: [],
  completed: [],
  closed: [],
  cancelled: [],
};

export const slotHours = (s: Pick<SessionSlot, "start" | "end">) => slotMinutes(s) / 60;

/** `{COURSE}-{SITE}-{YYMM}-{seq}` (e.g. SOF-100-SS-2701-01). */
export function sessionCode(courseCode: string, siteCode: string, startDate: ISODate, existing: string[]): string {
  const prefix = `${courseCode}-${siteCode}-${startDate.slice(2, 4)}${startDate.slice(5, 7)}-`;
  const taken = existing.filter((c) => c.startsWith(prefix)).map((c) => Number(c.slice(prefix.length)) || 0);
  const seq = (taken.length ? Math.max(...taken) : 0) + 1;
  return `${prefix}${String(seq).padStart(2, "0")}`;
}

/** `HLV-{SITECODE}-{YYYY}-{seq}`. */
export function certificateNumber(siteCode: string, year: string, existing: string[]): string {
  const prefix = `HLV-${siteCode}-${year}-`;
  const taken = existing.filter((n) => n.startsWith(prefix)).map((n) => Number(n.slice(prefix.length)) || 0);
  return `${prefix}${String((taken.length ? Math.max(...taken) : 0) + 1).padStart(4, "0")}`;
}

export const verificationCode = (seed: string) => encodeCode(cyrb53(seed), 8);

export const LOW_FILL = 0.5;
export const LOW_ATTENDANCE = 0.8;
