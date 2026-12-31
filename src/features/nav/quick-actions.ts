import {
  Award, BellRing, BookOpen, CalendarClock, CalendarPlus, CalendarRange, CheckCheck, Clock, FileBarChart, LayoutDashboard,
  type LucideIcon, MapPinPlus, Megaphone, Newspaper, Palmtree, ScanLine, Sparkles, TriangleAlert, UserPlus, ClipboardList,
} from "lucide-react";
import type { FeatureFlags, RoleKey, User } from "@/domain/types";
import { canAccess } from "./routes";

export interface QuickAction {
  key: string; // nav.quick.<key>.title / .desc
  href: string;
  icon: LucideIcon;
  /** Tailwind gradient for the tile icon. */
  tone: string;
}

const A: Record<string, QuickAction> = {
  publishNews: { key: "publishNews", href: "/news/new/", icon: Megaphone, tone: "from-accent-400 to-accent-600" },
  news: { key: "news", href: "/news/", icon: Newspaper, tone: "from-sky-400 to-sky-600" },
  newSession: { key: "newSession", href: "/training/session/new/", icon: CalendarPlus, tone: "from-brand-400 to-brand-700" },
  planning: { key: "planning", href: "/training/planning/", icon: CalendarRange, tone: "from-violet-400 to-violet-600" },
  conflicts: { key: "conflicts", href: "/training/conflicts/", icon: TriangleAlert, tone: "from-amber-400 to-amber-600" },
  validations: { key: "validations", href: "/validations/", icon: CheckCheck, tone: "from-emerald-400 to-emerald-600" },
  timeToday: { key: "timeToday", href: "/hr/time/", icon: Clock, tone: "from-sky-400 to-sky-600" },
  leaveInbox: { key: "leaveInbox", href: "/hr/leave/", icon: Palmtree, tone: "from-emerald-400 to-emerald-600" },
  requestLeave: { key: "requestLeave", href: "/me/leave/", icon: Palmtree, tone: "from-emerald-400 to-emerald-600" },
  myTime: { key: "myTime", href: "/me/time/", icon: Clock, tone: "from-sky-400 to-sky-600" },
  teachToday: { key: "teachToday", href: "/teach/", icon: CalendarClock, tone: "from-brand-400 to-brand-700" },
  availability: { key: "availability", href: "/teach/availability/", icon: CalendarRange, tone: "from-violet-400 to-violet-600" },
  checkin: { key: "checkin", href: "/learn/checkin/", icon: ScanLine, tone: "from-brand-400 to-brand-700" },
  continueLearning: { key: "continueLearning", href: "/learn/courses/", icon: BookOpen, tone: "from-violet-400 to-violet-600" },
  certificates: { key: "certificates", href: "/learn/certificates/", icon: Award, tone: "from-amber-400 to-amber-600" },
  assistant: { key: "assistant", href: "/assistant/", icon: Sparkles, tone: "from-violet-400 to-violet-600" },
  executive: { key: "executive", href: "/dashboard/executive/", icon: LayoutDashboard, tone: "from-brand-400 to-brand-700" },
  siteDashboard: { key: "siteDashboard", href: "/dashboard/site/", icon: LayoutDashboard, tone: "from-brand-400 to-brand-700" },
  reports: { key: "reports", href: "/reports/", icon: FileBarChart, tone: "from-sky-400 to-sky-600" },
  newSite: { key: "newSite", href: "/sites/new/", icon: MapPinPlus, tone: "from-brand-400 to-brand-700" },
  users: { key: "users", href: "/users/", icon: UserPlus, tone: "from-violet-400 to-violet-600" },
  simulator: { key: "simulator", href: "/settings/notify/", icon: BellRing, tone: "from-accent-400 to-accent-600" },
  clientRequests: { key: "clientRequests", href: "/client/requests/", icon: ClipboardList, tone: "from-brand-400 to-brand-700" },
};

/** Curated shortcuts per active role, most important first (filtered by route access). */
const BY_ROLE: Record<RoleKey, string[]> = {
  executive: ["assistant", "executive", "publishNews", "reports", "simulator", "news"],
  group_admin: ["newSite", "users", "publishNews", "simulator", "news"],
  site_manager: ["validations", "newSession", "timeToday", "publishNews", "conflicts", "requestLeave"],
  hr_manager: ["leaveInbox", "timeToday", "validations", "publishNews", "requestLeave", "news"],
  training_manager: ["newSession", "planning", "conflicts", "publishNews", "validations", "requestLeave"],
  finance_manager: ["siteDashboard", "reports", "requestLeave", "news"],
  trainer: ["teachToday", "availability", "requestLeave", "news"],
  employee: ["requestLeave", "myTime", "news"],
  learner: ["checkin", "continueLearning", "certificates", "news"],
  company_contact: ["clientRequests", "news"],
};

export function quickActionsFor(user: User, role: RoleKey, flags: FeatureFlags): QuickAction[] {
  return BY_ROLE[role]
    .map((k) => A[k])
    .filter((a): a is QuickAction => !!a && canAccess(user, a.href, flags));
}
