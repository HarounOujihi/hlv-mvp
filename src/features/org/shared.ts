import { z } from "zod";
import { ROLE_PERMISSIONS, type Permission } from "@/domain/permissions";
import type { SiteOf } from "@/data/scoped";
import type { Activity, CollectionKey, DB, Domain, Id, RoleAssignment, RoleKey, Site, User } from "@/domain/types";
import { CODE_ALPHABET } from "@/lib/hash";
import { addDays } from "@/lib/dates";

// ───────────── Scope resolvers (module level: stable identity) ─────────────
export const siteSelf: SiteOf<"sites"> = (s) => s.id;

/** Accounts are bound to the sites of their assignments; "all" or no assignment = not site-bound. */
export const userSites: SiteOf<"users"> = (u) => {
  const out: Id[] = [];
  for (const a of u.roleAssignments) {
    if (a.scope.sites === "all") return null;
    out.push(...a.scope.sites);
  }
  return out.length ? out : null;
};

/** Sentinel that no scope set contains: audit entries without a site are only visible to "all" scopes. */
const GLOBAL_ONLY = "__global__";
export const auditSite: SiteOf<"audit"> = (e) => e.siteId ?? GLOBAL_ONLY;

// ───────────── Roles ─────────────
export const ROLE_ORDER: RoleKey[] = [
  "group_admin", "executive", "site_manager", "hr_manager", "training_manager",
  "finance_manager", "employee", "trainer", "learner", "company_contact",
];

export const DOMAINS: Domain[] = ["org", "hr", "training", "finance", "reporting"];

const PERM_DOMAIN: Record<string, Domain> = {
  site: "org", department: "org", user: "org", settings: "org", audit: "org",
  employee: "hr", time: "hr", leave: "hr", payroll: "hr",
  catalog: "training", lms: "training", session: "training", slot: "training", attendance: "training",
  enrollment: "training", learner: "training", trainer: "training", b2b: "training", certificate: "training", client: "training",
  dashboard: "reporting", report: "reporting", export: "reporting", assistant: "reporting",
  finance: "finance",
};

export function domainOf(perm: Permission): Domain {
  return PERM_DOMAIN[perm.split(".")[0] ?? ""] ?? "org";
}

/** Business domains an assignment reaches (role permissions + explicit delegation). */
export function domainsOfAssignment(a: RoleAssignment): Domain[] {
  const set = new Set<Domain>();
  for (const p of ROLE_PERMISSIONS[a.role]) if (!p.endsWith("_self") && p !== "time.self") set.add(domainOf(p));
  for (const d of a.delegatedDomains ?? []) set.add(d);
  return DOMAINS.filter((d) => set.has(d));
}

/** Account fields safe to store in audit before/after (never the password hash or salt). */
export function userAuditView(u: User) {
  return {
    email: u.email, fullName: u.fullName, phone: u.phone, active: u.active, locale: u.locale, roleAssignments: u.roleAssignments,
    employeeId: u.employeeId, trainerId: u.trainerId, learnerId: u.learnerId, companyId: u.companyId,
  };
}

export function isActiveGroupAdmin(u: User): boolean {
  return u.active && u.roleAssignments.some((a) => a.role === "group_admin");
}

/** True when replacing `userId` by `next` (or removing it) leaves ≥ 1 active group admin. */
export function keepsGroupAdmin(users: Record<Id, User>, userId: Id, next: User | null): boolean {
  if (next && isActiveGroupAdmin(next)) return true;
  return Object.values(users).some((u) => u.id !== userId && isActiveGroupAdmin(u));
}

// ───────────── Sites ─────────────
export const ACTIVITIES: Activity[] = ["formation_pro", "formation_initiale", "b2b", "restauration", "evenementiel"];

export const SITE_CODE_RE = /^[A-Z]{2,3}$/;

export function siteCodeError(code: string, sites: Record<Id, Site>, selfId?: Id): "format" | "taken" | null {
  if (!SITE_CODE_RE.test(code)) return "format";
  if (Object.values(sites).some((s) => s.id !== selfId && s.code.toUpperCase() === code)) return "taken";
  return null;
}

export interface SiteImpact {
  ongoing: { id: Id; code: string; courseId: Id }[];
  upcoming: number;
  employees: number;
  pendingLeave: number;
  rooms: number;
  accounts: number;
}

const UPCOMING: Partial<Record<string, true>> = { planned: true, open: true, full: true };

export function siteImpact(db: DB, siteId: Id): SiteImpact {
  const sessions = Object.values(db.sessions).filter((s) => s.siteId === siteId);
  return {
    ongoing: sessions.filter((s) => s.status === "ongoing").map((s) => ({ id: s.id, code: s.code, courseId: s.courseId })),
    upcoming: sessions.filter((s) => UPCOMING[s.status]).length,
    employees: Object.values(db.employees).filter((e) => e.siteId === siteId && e.status !== "left").length,
    pendingLeave: Object.values(db.leaveRequests).filter((l) => l.siteId === siteId && (l.status === "submitted" || l.status === "manager_approved")).length,
    rooms: Object.values(db.rooms).filter((r) => r.siteId === siteId && r.active).length,
    accounts: Object.values(db.users).filter((u) => u.active && u.roleAssignments.some((a) => a.scope.sites !== "all" && a.scope.sites.includes(siteId))).length,
  };
}

export interface SiteStats {
  headcount: number;
  ongoing: number;
  upcoming: number;
  fill: number | null;
  absence: number | null;
}

/** Per-site figures computed from the rows of that site only. */
export function siteStats(db: DB, siteId: Id, today: string): SiteStats {
  const sessions = Object.values(db.sessions).filter((s) => s.siteId === siteId);
  const live = sessions.filter((s) => s.status === "open" || s.status === "full" || s.status === "ongoing");
  const liveIds = new Set(live.map((s) => s.id));
  let seats = 0;
  for (const e of Object.values(db.enrollments)) {
    if (liveIds.has(e.sessionId) && (e.status === "validated" || e.status === "in_progress" || e.status === "pending")) seats++;
  }
  const capacity = live.reduce((n, s) => n + s.capacity, 0);
  const from = addDays(today, -30);
  const slotDate = new Map<Id, string>();
  for (const sl of Object.values(db.slots)) if (sl.siteId === siteId) slotDate.set(sl.id, sl.date);
  let marked = 0;
  let absent = 0;
  for (const a of Object.values(db.attendance)) {
    const d = slotDate.get(a.slotId);
    if (!d || d < from || d > today) continue;
    marked++;
    if (a.status === "absent") absent++;
  }
  return {
    headcount: Object.values(db.employees).filter((e) => e.siteId === siteId && e.status !== "left").length,
    ongoing: sessions.filter((s) => s.status === "ongoing").length,
    upcoming: sessions.filter((s) => UPCOMING[s.status]).length,
    fill: capacity > 0 ? seats / capacity : null,
    absence: marked > 0 ? absent / marked : null,
  };
}

export const SITE_COLORS = ["#0f766e", "#7c3aed", "#d97706", "#2563eb", "#db2777", "#059669", "#dc2626", "#4f46e5"];

// ───────────── Passwords ─────────────
function randomIndex(n: number): number {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return (buf[0] ?? 0) % n;
}

/** Readable one-time password, e.g. `Hlv-7KQM-R4TZ`. */
export function generatePassword(): string {
  const part = () => Array.from({ length: 4 }, () => CODE_ALPHABET[randomIndex(CODE_ALPHABET.length)]).join("");
  return `Hlv-${part()}-${part()}`;
}

export function generateSalt(): string {
  return Array.from({ length: 12 }, () => CODE_ALPHABET[randomIndex(CODE_ALPHABET.length)]).join("").toLowerCase();
}

// ───────────── Audit ─────────────
/** Route of an audited entity when one exists (trailing slash + query param). */
export function auditEntityHref(entityType: string, entityId: Id | undefined, siteId: Id | undefined): string | null {
  switch (entityType) {
    case "site":
    case "sites":
      return entityId ? `/sites/view/?id=${entityId}` : null;
    case "department":
    case "departments":
    case "room":
    case "rooms":
      return siteId ? `/sites/view/?id=${siteId}` : null;
    case "user":
    case "users":
      return entityId ? `/users/view/?id=${entityId}` : null;
    case "leaveRequest":
    case "leaveRequests":
    case "leave":
      return entityId ? `/hr/leave/view/?id=${entityId}` : null;
    case "session":
    case "sessions":
      return entityId ? `/training/session/?id=${entityId}` : null;
    case "course":
    case "courses":
      return entityId ? `/training/course/?id=${entityId}` : null;
    case "learner":
    case "learners":
      return entityId ? `/training/learner/?id=${entityId}` : null;
    case "trainer":
    case "trainers":
      return entityId ? `/training/trainer/?id=${entityId}` : null;
    case "company":
    case "companies":
      return entityId ? `/training/company/?id=${entityId}` : null;
    case "employee":
    case "employees":
      return entityId ? `/hr/employees/view/?id=${entityId}` : null;
    case "b2bRequest":
    case "b2bRequests":
      return entityId ? `/training/b2b/request/?id=${entityId}` : null;
    case "payrollPeriod":
    case "payrollPeriods":
      return entityId ? `/hr/payroll/period/?id=${entityId}` : null;
    case "settings":
    case "flags":
      return "/settings/";
    default:
      return null;
  }
}

export type DiffKind = "added" | "removed" | "changed";
export interface DiffRow {
  path: string;
  before: unknown;
  after: unknown;
  kind: DiffKind;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Field-by-field diff (nested objects flattened with dots, arrays compared as a whole). */
export function diffFields(before: unknown, after: unknown, prefix = "", depth = 0): DiffRow[] {
  if (isPlainObject(before) && isPlainObject(after) && depth < 4) {
    const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])];
    return keys.flatMap((k) => diffFields(before[k], after[k], prefix ? `${prefix}.${k}` : k, depth + 1));
  }
  if (JSON.stringify(before) === JSON.stringify(after)) return [];
  const path = prefix || "·";
  if (before === undefined) return [{ path, before, after, kind: "added" }];
  if (after === undefined) return [{ path, before, after, kind: "removed" }];
  return [{ path, before, after, kind: "changed" }];
}

export function formatValue(v: unknown): string {
  if (v === undefined || v === null || v === "") return "—";
  if (typeof v === "string") return v;
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  return JSON.stringify(v);
}

// ───────────── Backup ─────────────
export const COLLECTIONS = [
  "sites", "departments", "users", "workSchedules", "holidays", "employees", "contracts", "timeEntries", "timeImports",
  "leaveTypes", "leaveRequests", "leaveBalances", "payrollPeriods", "payrollLines", "categories", "courses", "modules",
  "lessons", "quizzes", "rooms", "trainers", "learners", "sessions", "slots", "enrollments", "attendance", "lessonProgress",
  "quizAttempts", "evaluations", "certificateTemplates", "certificates", "companies", "b2bRequests", "kpiDefinitions",
  "targets", "budgetLines", "audit", "notifications", "announcements",
] as const satisfies readonly CollectionKey[];

// Compile-time exhaustiveness: every DB collection must be listed above.
type MissingCollection = Exclude<CollectionKey, (typeof COLLECTIONS)[number]>;
const exhaustive: [MissingCollection] extends [never] ? true : never = true;
void exhaustive;

const record = z.record(z.string(), z.looseObject({}));

const backupSchema = z.object({
  meta: z.object({
    seedVersion: z.number().int(),
    demoAnchor: z.object({ demoTime: z.number(), realTime: z.number() }),
    flags: z.object({ finance: z.boolean(), assistant: z.boolean(), qrAttendance: z.boolean(), clientPortal: z.boolean() }),
  }),
  ...Object.fromEntries(COLLECTIONS.map((k) => [k, record])),
});

export type BackupParse =
  | { ok: true; db: DB; counts: { key: CollectionKey; n: number }[]; seedVersion: number }
  | { ok: false; error: "json" | "structure" | "version"; detail?: string };

export function parseBackup(text: string, expectedSeedVersion: number): BackupParse {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: "json" };
  }
  const res = backupSchema.safeParse(raw);
  if (!res.success) {
    const issue = res.error.issues[0];
    return { ok: false, error: "structure", detail: issue ? `${issue.path.join(".")}: ${issue.message}` : undefined };
  }
  const meta = res.data.meta;
  if (meta.seedVersion !== expectedSeedVersion) return { ok: false, error: "version", detail: String(meta.seedVersion) };
  // Shape checked by zod above (top-level collections + meta); entity fields are trusted as exported by this app.
  const db = raw as DB;
  return { ok: true, db, seedVersion: meta.seedVersion, counts: COLLECTIONS.map((key) => ({ key, n: Object.keys(db[key]).length })) };
}

/** `hlv-backup-YYYYMMDD-HHmm.json` in business-local time. */
export function backupFileName(localDate: string, localTime: string): string {
  return `hlv-backup-${localDate.replaceAll("-", "")}-${localTime.replace(":", "")}.json`;
}
