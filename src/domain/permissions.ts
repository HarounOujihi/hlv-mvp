import type { Domain, Id, RoleKey, User } from "./types";

export const PERMISSIONS = [
  // org
  "site.read", "site.manage", "department.manage", "user.read", "user.manage", "settings.manage", "audit.read",
  // hr
  "employee.read", "employee.read_sensitive", "employee.manage",
  "time.read", "time.import", "time.correct.request", "time.correct.approve", "time.self",
  "leave.request_self", "leave.read", "leave.approve.site", "leave.approve.hr",
  "payroll.read", "payroll.check_site", "payroll.validate_hr", "payroll.send", "payroll.reopen",
  // training
  "catalog.read", "catalog.manage", "lms.author",
  "session.read", "session.manage", "session.close", "slot.manage",
  "slot.teach", "attendance.mark", "attendance.correct",
  "enrollment.manage", "enrollment.self",
  "learner.read", "learner.manage", "trainer.read", "trainer.manage", "trainer.availability_self",
  "b2b.read", "b2b.manage", "certificate.issue", "lms.learn", "client.portal",
  // steering
  "dashboard.executive", "dashboard.site", "dashboard.hr", "dashboard.training",
  "report.read", "export.csv", "assistant.use",
  // finance
  "finance.read", "finance.manage",
  // communication (plans/15)
  "announcement.read", "announcement.publish", "notification.simulate",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

const ORG: Permission[] = [
  "site.read", "site.manage", "department.manage", "user.read", "user.manage", "settings.manage", "audit.read",
  "announcement.publish", "notification.simulate",
];

const HR_FULL: Permission[] = [
  "announcement.publish", "site.read", "employee.read", "employee.read_sensitive", "employee.manage",
  "time.read", "time.import", "time.correct.request", "time.correct.approve",
  "leave.read", "leave.approve.hr", "payroll.read", "payroll.validate_hr", "payroll.send", "payroll.reopen",
  "trainer.read", "dashboard.hr", "report.read", "export.csv", "audit.read", "assistant.use",
];

const TRAINING_FULL: Permission[] = [
  "announcement.publish", "site.read", "catalog.read", "catalog.manage", "lms.author",
  "session.read", "session.manage", "session.close", "slot.manage", "attendance.mark", "attendance.correct",
  "enrollment.manage", "learner.read", "learner.manage", "trainer.read", "trainer.manage",
  "b2b.read", "b2b.manage", "certificate.issue", "dashboard.training", "report.read", "export.csv", "assistant.use",
];

const FINANCE_FULL: Permission[] = ["site.read", "payroll.read", "finance.read", "finance.manage", "b2b.read", "report.read", "export.csv"];

export const ROLE_PERMISSIONS: Record<RoleKey, Permission[]> = {
  group_admin: ORG,
  executive: [
    "site.read", "employee.read", "time.read", "leave.read", "payroll.read",
    "catalog.read", "session.read", "learner.read", "trainer.read", "b2b.read",
    "dashboard.executive", "dashboard.site", "dashboard.hr", "dashboard.training",
    "report.read", "export.csv", "assistant.use", "audit.read", "leave.request_self", "time.self",
    "announcement.publish", "notification.simulate",
  ],
  site_manager: [
    "announcement.publish",
    "site.read", "employee.read", "time.read", "time.correct.request", "leave.read", "leave.approve.site",
    "payroll.read", "payroll.check_site",
    "catalog.read", "session.read", "session.manage", "slot.manage", "attendance.mark", "attendance.correct",
    "enrollment.manage", "learner.read", "learner.manage", "trainer.read", "b2b.read", "b2b.manage",
    "dashboard.site", "dashboard.hr", "dashboard.training", "report.read", "export.csv", "assistant.use", "audit.read",
    "leave.request_self", "time.self",
  ],
  hr_manager: [...HR_FULL, "leave.request_self", "time.self"],
  training_manager: [...TRAINING_FULL, "leave.request_self", "time.self"],
  finance_manager: [...FINANCE_FULL, "dashboard.site", "leave.request_self", "time.self"],
  employee: ["leave.request_self", "time.self"],
  trainer: ["slot.teach", "attendance.mark", "trainer.availability_self"],
  learner: ["lms.learn", "enrollment.self"],
  company_contact: ["client.portal"],
};

/** Business permissions a group_admin gains only through explicit delegation. */
export const DELEGATION_PERMISSIONS: Record<Domain, Permission[]> = {
  org: [],
  hr: HR_FULL,
  training: TRAINING_FULL,
  finance: FINANCE_FULL,
  reporting: ["dashboard.executive", "dashboard.site", "report.read", "export.csv"],
};

export type SiteScope = "all" | Set<Id>;

/** Granted to every active account on its own scope (reading the news feed). */
const UNIVERSAL: Permission[] = ["announcement.read"];

function permissionsOfAssignment(a: User["roleAssignments"][number]): Permission[] {
  const base = [...ROLE_PERMISSIONS[a.role], ...UNIVERSAL];
  if (a.role !== "group_admin" || !a.delegatedDomains?.length) return base;
  return [...base, ...a.delegatedDomains.flatMap((d) => DELEGATION_PERMISSIONS[d])];
}

/** Sites on which `user` holds `perm`; empty set = not granted. */
export function sitesFor(user: User | null | undefined, perm: Permission): SiteScope {
  const out = new Set<Id>();
  if (!user || !user.active) return out;
  for (const a of user.roleAssignments) {
    if (!permissionsOfAssignment(a).includes(perm)) continue;
    if (a.scope.sites === "all") return "all";
    for (const s of a.scope.sites) out.add(s);
  }
  return out;
}

export function can(user: User | null | undefined, perm: Permission, siteId?: Id | null): boolean {
  const scope = sitesFor(user, perm);
  if (scope === "all") return true;
  if (siteId == null) return scope.size > 0;
  return scope.has(siteId);
}

export function inScope(scope: SiteScope, siteId: Id | null | undefined): boolean {
  if (scope === "all") return true;
  return siteId != null && scope.has(siteId);
}

export function allPermissions(user: User | null | undefined): Set<Permission> {
  const out = new Set<Permission>();
  if (!user || !user.active) return out;
  for (const a of user.roleAssignments) for (const p of permissionsOfAssignment(a)) out.add(p);
  return out;
}

export function hasRole(user: User | null | undefined, role: RoleKey): boolean {
  return !!user?.roleAssignments.some((a) => a.role === role);
}

export function rolesOf(user: User | null | undefined): RoleKey[] {
  return user ? [...new Set(user.roleAssignments.map((a) => a.role))] : [];
}

/** Priority used to pick the default "active role" (home + nav) for multi-role accounts. */
export const ROLE_PRIORITY: RoleKey[] = [
  "executive", "group_admin", "site_manager", "hr_manager", "training_manager",
  "finance_manager", "trainer", "employee", "learner", "company_contact",
];

export function primaryRole(user: User): RoleKey {
  const roles = rolesOf(user);
  return ROLE_PRIORITY.find((r) => roles.includes(r)) ?? "employee";
}
