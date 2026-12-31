import {
  Award, BellRing, Newspaper, BarChart3, BookOpen, Briefcase, Building2, CalendarClock, CalendarDays, CalendarRange, CheckCheck,
  ClipboardList, Clock, FileBarChart, GraduationCap, HandCoins, Home, Inbox, KeyRound, LayoutDashboard, LibraryBig,
  type LucideIcon, Map, Palmtree, PieChart, Presentation, ScrollText, Settings, ShieldCheck, Sparkles,
  TriangleAlert, UserCog, UserRound, Users, Wallet,
} from "lucide-react";
import { allPermissions, hasRole, type Permission } from "@/domain/permissions";
import type { FeatureFlags, RoleKey, User } from "@/domain/types";

// ───────────── Route access map (plans/04 §2) ─────────────
export type Requirement =
  | { kind: "auth" }
  | { kind: "any"; perms: Permission[]; flag?: keyof FeatureFlags }
  | { kind: "role"; role: RoleKey; flag?: keyof FeatureFlags };

export interface RouteRule {
  prefix: string;
  req: Requirement;
}

const anyOf = (perms: Permission[], flag?: keyof FeatureFlags): Requirement => ({ kind: "any", perms, flag });

/** Longest prefix wins. Every page under (app) must be covered. */
export const ROUTE_RULES: RouteRule[] = [
  { prefix: "/home/", req: { kind: "auth" } },
  { prefix: "/me/", req: { kind: "auth" } },
  { prefix: "/me/leave/", req: anyOf(["leave.request_self"]) },
  { prefix: "/me/time/", req: anyOf(["time.self"]) },
  { prefix: "/notifications/", req: { kind: "auth" } },
  { prefix: "/news/", req: anyOf(["announcement.read"]) },
  { prefix: "/news/new/", req: anyOf(["announcement.publish"]) },
  { prefix: "/settings/notify/", req: anyOf(["notification.simulate"]) },
  { prefix: "/validations/", req: anyOf(["leave.approve.site", "leave.approve.hr", "time.correct.approve", "enrollment.manage", "payroll.check_site", "payroll.validate_hr"]) },
  { prefix: "/sites/", req: anyOf(["site.read"]) },
  { prefix: "/sites/new/", req: anyOf(["site.manage"]) },
  { prefix: "/users/", req: anyOf(["user.manage"]) },
  { prefix: "/settings/", req: anyOf(["settings.manage"]) },
  { prefix: "/audit/", req: anyOf(["audit.read"]) },
  { prefix: "/hr/employees/", req: anyOf(["employee.read"]) },
  { prefix: "/hr/employees/new/", req: anyOf(["employee.manage"]) },
  { prefix: "/hr/time/", req: anyOf(["time.read"]) },
  { prefix: "/hr/time/import/", req: anyOf(["time.import"]) },
  { prefix: "/hr/leave/", req: anyOf(["leave.read", "leave.approve.site", "leave.approve.hr"]) },
  { prefix: "/hr/payroll/", req: anyOf(["payroll.read"]) },
  { prefix: "/training/catalog/", req: anyOf(["catalog.read"]) },
  { prefix: "/training/course/", req: anyOf(["catalog.read"]) },
  { prefix: "/training/course/edit/", req: anyOf(["catalog.manage"]) },
  { prefix: "/training/sessions/", req: anyOf(["session.read"]) },
  { prefix: "/training/session/", req: anyOf(["session.read"]) },
  { prefix: "/training/session/new/", req: anyOf(["session.manage"]) },
  { prefix: "/training/planning/", req: anyOf(["session.read"]) },
  { prefix: "/training/conflicts/", req: anyOf(["session.read"]) },
  { prefix: "/training/learners/", req: anyOf(["learner.read"]) },
  { prefix: "/training/learner/", req: anyOf(["learner.read"]) },
  { prefix: "/training/trainers/", req: anyOf(["trainer.read"]) },
  { prefix: "/training/trainer/", req: anyOf(["trainer.read"]) },
  { prefix: "/training/b2b/", req: anyOf(["b2b.read"]) },
  { prefix: "/training/companies/", req: anyOf(["b2b.read"]) },
  { prefix: "/training/company/", req: anyOf(["b2b.read"]) },
  { prefix: "/teach/", req: anyOf(["slot.teach"]) },
  { prefix: "/learn/", req: anyOf(["lms.learn"]) },
  { prefix: "/learn/certificate/", req: anyOf(["lms.learn", "certificate.issue", "client.portal"]) },
  { prefix: "/client/", req: { kind: "role", role: "company_contact", flag: "clientPortal" } },
  { prefix: "/dashboard/executive/", req: anyOf(["dashboard.executive"]) },
  { prefix: "/dashboard/site/", req: anyOf(["dashboard.site"]) },
  { prefix: "/dashboard/hr/", req: anyOf(["dashboard.hr"]) },
  { prefix: "/dashboard/training/", req: anyOf(["dashboard.training"]) },
  { prefix: "/reports/", req: anyOf(["report.read"]) },
  { prefix: "/assistant/", req: anyOf(["assistant.use"], "assistant") },
  { prefix: "/finance/", req: anyOf(["finance.read"], "finance") },
];

export function normalizePath(path: string): string {
  const p = path.split("?")[0] ?? "/";
  return p.endsWith("/") ? p : `${p}/`;
}

export function ruleFor(path: string): RouteRule | undefined {
  const p = normalizePath(path);
  let best: RouteRule | undefined;
  for (const r of ROUTE_RULES) if (p.startsWith(r.prefix) && (!best || r.prefix.length > best.prefix.length)) best = r;
  return best;
}

export function meets(user: User, req: Requirement, flags: FeatureFlags): boolean {
  if (!user.active) return false;
  switch (req.kind) {
    case "auth":
      return true;
    case "role":
      return hasRole(user, req.role) && (!req.flag || flags[req.flag]);
    case "any": {
      if (req.flag && !flags[req.flag]) return false;
      const perms = allPermissions(user);
      return req.perms.some((p) => perms.has(p));
    }
  }
}

/** Default-deny: a page under (app) that is not in ROUTE_RULES is refused for everyone. */
export function canAccess(user: User, path: string, flags: FeatureFlags): boolean {
  const rule = ruleFor(path);
  return rule ? meets(user, rule.req, flags) : false;
}

// ───────────── Navigation ─────────────
export type NavGroup = "steering" | "training" | "hr" | "teach" | "learn" | "client" | "me" | "admin";

export interface NavItem {
  key: string; // nav.items.<key>
  href: string;
  icon: LucideIcon;
  group: NavGroup;
}

export const NAV_ITEMS: NavItem[] = [
  { key: "dashboardExecutive", href: "/dashboard/executive/", icon: LayoutDashboard, group: "steering" },
  { key: "dashboardSite", href: "/dashboard/site/", icon: Building2, group: "steering" },
  { key: "dashboardHr", href: "/dashboard/hr/", icon: PieChart, group: "steering" },
  { key: "dashboardTraining", href: "/dashboard/training/", icon: BarChart3, group: "steering" },
  { key: "reports", href: "/reports/", icon: FileBarChart, group: "steering" },
  { key: "assistant", href: "/assistant/", icon: Sparkles, group: "steering" },
  { key: "finance", href: "/finance/", icon: Wallet, group: "steering" },

  { key: "sessions", href: "/training/sessions/", icon: Presentation, group: "training" },
  { key: "planning", href: "/training/planning/", icon: CalendarRange, group: "training" },
  { key: "catalog", href: "/training/catalog/", icon: LibraryBig, group: "training" },
  { key: "conflicts", href: "/training/conflicts/", icon: TriangleAlert, group: "training" },
  { key: "learners", href: "/training/learners/", icon: GraduationCap, group: "training" },
  { key: "trainers", href: "/training/trainers/", icon: UserCog, group: "training" },
  { key: "b2b", href: "/training/b2b/", icon: Briefcase, group: "training" },
  { key: "companies", href: "/training/companies/", icon: Building2, group: "training" },

  { key: "employees", href: "/hr/employees/", icon: Users, group: "hr" },
  { key: "time", href: "/hr/time/", icon: Clock, group: "hr" },
  { key: "leave", href: "/hr/leave/", icon: Palmtree, group: "hr" },
  { key: "payroll", href: "/hr/payroll/", icon: HandCoins, group: "hr" },

  { key: "teachToday", href: "/teach/", icon: CalendarClock, group: "teach" },
  { key: "teachSessions", href: "/teach/sessions/", icon: Presentation, group: "teach" },
  { key: "teachPlanning", href: "/teach/planning/", icon: CalendarDays, group: "teach" },
  { key: "teachAvailability", href: "/teach/availability/", icon: CalendarRange, group: "teach" },
  { key: "teachActivity", href: "/teach/activity/", icon: BarChart3, group: "teach" },

  { key: "learnHome", href: "/learn/", icon: Home, group: "learn" },
  { key: "learnCourses", href: "/learn/courses/", icon: BookOpen, group: "learn" },
  { key: "learnPlanning", href: "/learn/planning/", icon: CalendarDays, group: "learn" },
  { key: "learnCatalog", href: "/learn/catalog/", icon: LibraryBig, group: "learn" },
  { key: "learnCertificates", href: "/learn/certificates/", icon: Award, group: "learn" },

  { key: "clientHome", href: "/client/", icon: Home, group: "client" },
  { key: "clientRequests", href: "/client/requests/", icon: ClipboardList, group: "client" },
  { key: "clientSessions", href: "/client/sessions/", icon: Presentation, group: "client" },
  { key: "clientLearners", href: "/client/learners/", icon: GraduationCap, group: "client" },

  { key: "news", href: "/news/", icon: Newspaper, group: "me" },
  { key: "me", href: "/me/", icon: UserRound, group: "me" },
  { key: "myLeave", href: "/me/leave/", icon: Palmtree, group: "me" },
  { key: "myTime", href: "/me/time/", icon: Clock, group: "me" },
  { key: "validations", href: "/validations/", icon: CheckCheck, group: "me" },
  { key: "notifications", href: "/notifications/", icon: Inbox, group: "me" },
  { key: "myAccess", href: "/me/access/", icon: KeyRound, group: "me" },

  { key: "sites", href: "/sites/", icon: Map, group: "admin" },
  { key: "users", href: "/users/", icon: Users, group: "admin" },
  { key: "audit", href: "/audit/", icon: ScrollText, group: "admin" },
  { key: "settings", href: "/settings/", icon: Settings, group: "admin" },
  { key: "accessMatrix", href: "/settings/access/", icon: ShieldCheck, group: "admin" },
  { key: "notifySimulator", href: "/settings/notify/", icon: BellRing, group: "admin" },
];

export const NAV_GROUP_ORDER: NavGroup[] = ["steering", "training", "hr", "teach", "learn", "client", "me", "admin"];

/** Bottom tabs (max 4 + "More") per active role — plans/10 §3. */
export const ROLE_TABS: Record<RoleKey, string[]> = {
  executive: ["dashboardExecutive", "sites", "reports", "assistant"],
  group_admin: ["sites", "users", "audit", "settings"],
  site_manager: ["dashboardSite", "sessions", "time", "validations"],
  hr_manager: ["dashboardHr", "employees", "time", "leave"],
  training_manager: ["dashboardTraining", "sessions", "planning", "catalog"],
  finance_manager: ["dashboardSite", "reports", "payroll", "me"],
  trainer: ["teachToday", "teachSessions", "teachPlanning", "news"],
  employee: ["news", "me", "myLeave", "myTime"],
  learner: ["learnHome", "learnCourses", "news", "learnCertificates"],
  company_contact: ["clientHome", "clientRequests", "clientSessions", "clientLearners"],
};

const LANDING: Record<RoleKey, string> = {
  executive: "/dashboard/executive/",
  group_admin: "/sites/",
  site_manager: "/dashboard/site/",
  hr_manager: "/dashboard/hr/",
  training_manager: "/dashboard/training/",
  finance_manager: "/dashboard/site/",
  trainer: "/teach/",
  employee: "/me/",
  learner: "/learn/",
  company_contact: "/client/",
};

export function landingFor(role: RoleKey): string {
  return LANDING[role];
}

export function visibleNav(user: User, flags: FeatureFlags): NavItem[] {
  return NAV_ITEMS.filter((item) => canAccess(user, item.href, flags));
}
