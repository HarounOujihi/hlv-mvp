"use client";

import { Bell, LayoutGrid } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "use-intl";
import { ForbiddenState } from "@/components/common/page";
import { Sheet, useIsDesktop } from "@/components/ui/sheet";
import { QuickActionsButton, QuickActionsFab, QuickActionsSheet } from "./quick-actions";
import { recordAudit } from "@/data/actions";
import { useActiveRole, useUser } from "@/data/auth";
import { useCollection, useFlags } from "@/data/store";
import { NotificationCenter } from "@/features/comms/notification-center";
import { canAccess, NAV_GROUP_ORDER, normalizePath, ROLE_TABS, visibleNav, type NavItem } from "@/features/nav/routes";
import { cn } from "@/lib/utils";
import { Wordmark } from "./logo";
import { UserMenu } from "./user-menu";

/** Detail pages that live outside their list's path highlight that list. */
const DETAIL_TO_LIST: Record<string, string> = {
  "/training/session/": "/training/sessions/",
  "/training/course/": "/training/catalog/",
  "/training/learner/": "/training/learners/",
  "/training/trainer/": "/training/trainers/",
  "/training/company/": "/training/companies/",
  "/learn/course/": "/learn/courses/",
  "/learn/lesson/": "/learn/courses/",
  "/learn/certificate/": "/learn/certificates/",
};

/** Exactly one active entry: the nav item with the longest href matching the path. */
function activeHrefOf(pathname: string, items: NavItem[]): string | null {
  let p = normalizePath(pathname);
  const alias = Object.keys(DETAIL_TO_LIST).find((from) => p.startsWith(from));
  if (alias) p = DETAIL_TO_LIST[alias] ?? p;
  let best: string | null = null;
  for (const { href } of items) if (p.startsWith(href) && (!best || href.length > best.length)) best = href;
  return best;
}

function useNav(): { tabs: NavItem[]; grouped: [string, NavItem[]][]; activeHref: string | null } {
  const user = useUser();
  const flags = useFlags();
  const role = useActiveRole();
  const pathname = usePathname();
  const nav = useMemo(() => {
    const items = visibleNav(user, flags);
    const byKey = new Map(items.map((i) => [i.key, i]));
    const tabs = ROLE_TABS[role].map((k) => byKey.get(k)).filter((i): i is NavItem => !!i);
    const grouped = NAV_GROUP_ORDER.map((g) => [g, items.filter((i) => i.group === g)] as [string, NavItem[]]).filter(([, list]) => list.length > 0);
    return { items, tabs, grouped };
  }, [user, flags, role]);
  const activeHref = useMemo(() => activeHrefOf(pathname, nav.items), [pathname, nav.items]);
  return { tabs: nav.tabs, grouped: nav.grouped, activeHref };
}

function useUnreadCount(): number {
  const user = useUser();
  const notifications = useCollection("notifications");
  return useMemo(() => Object.values(notifications).filter((n) => n.userId === user.id && !n.read).length, [notifications, user.id]);
}

function NotificationBell({ className }: { className?: string }) {
  const unread = useUnreadCount();
  const t = useTranslations("nav.items");
  return (
    <Link href="/notifications/" aria-label={t("notifications")} className={cn("relative flex size-10 items-center justify-center rounded-full text-ink-600 transition-colors hover:bg-ink-100", className)}>
      <Bell className="size-5" />
      {unread > 0 && (
        <span className="absolute end-1 top-1 flex min-w-[18px] items-center justify-center rounded-full bg-accent-500 px-1 text-[10px] font-bold leading-[18px] text-white ring-2 ring-white">
          {unread > 99 ? "99+" : unread}
        </span>
      )}
    </Link>
  );
}

function Sidebar() {
  const { grouped, activeHref } = useNav();
  const t = useTranslations("nav");
  return (
    <aside className="fixed inset-y-0 start-0 z-30 hidden w-[17rem] print:!hidden flex-col border-e border-ink-200/70 bg-white/80 backdrop-blur-xl lg:flex">
      <div className="flex h-16 shrink-0 items-center px-5">
        <Link href="/home/">
          <Wordmark />
        </Link>
      </div>
      <nav className="scrollbar-thin min-h-0 flex-1 overflow-y-auto px-3 pb-4">
        {grouped.map(([group, items]) => (
          <div key={group} className="mt-4 first:mt-1">
            <div className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-400">{t(`groups.${group as NavItem["group"]}`)}</div>
            <ul className="flex flex-col gap-0.5">
              {items.map((item) => {
                const active = item.href === activeHref;
                const Icon = item.icon;
                return (
                  <li key={item.key}>
                    <Link
                      href={item.href}
                      className={cn(
                        "group flex h-10 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-all",
                        active ? "bg-brand-600 text-white shadow-glow" : "text-ink-600 hover:bg-ink-100 hover:text-ink-900",
                      )}
                    >
                      <Icon className={cn("size-[18px] shrink-0", active ? "text-white" : "text-ink-400 group-hover:text-brand-600")} />
                      <span className="truncate">{t(`items.${item.key}` as "items.sites")}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
      <div className="shrink-0 border-t border-ink-100 p-3">
        <UserMenu />
      </div>
    </aside>
  );
}

function DesktopTopBar() {
  const desktop = useIsDesktop();
  const [quickOpen, setQuickOpen] = useState(false);
  return (
    <div className="sticky top-0 z-20 hidden h-16 items-center print:!hidden justify-end gap-2 border-b border-ink-200/60 bg-sand-100/80 px-8 backdrop-blur-xl lg:flex">
      <DemoBadge />
      <QuickActionsButton onClick={() => setQuickOpen(true)} />
      <NotificationBell />
      {desktop && <QuickActionsSheet open={quickOpen} onOpenChange={setQuickOpen} />}
    </div>
  );
}

function DemoBadge() {
  const t = useTranslations("auth");
  return (
    <span className="me-auto inline-flex items-center gap-2 rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-800 ring-1 ring-inset ring-amber-200">
      <span className="size-1.5 animate-pulse rounded-full bg-amber-500" />
      {t("demoBanner")}
    </span>
  );
}

function MobileTopBar() {
  return (
    <header className="sticky top-0 z-30 print:hidden border-b border-ink-200/60 bg-white/85 pt-safe backdrop-blur-xl lg:hidden">
      <div className="flex h-14 items-center justify-between gap-2 px-4">
        <Link href="/home/">
          <Wordmark className="[&_svg]:size-8" />
        </Link>
        <div className="flex items-center gap-1">
          <NotificationBell />
          <UserMenu compact />
        </div>
      </div>
    </header>
  );
}

function TabLink({ item, active }: { item: NavItem; active: boolean }) {
  const t = useTranslations("nav");
  const Icon = item.icon;
  return (
    <li className="flex-1">
      <Link href={item.href} className={cn("relative flex h-full flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors", active ? "text-brand-700" : "text-ink-500")}>
        <span className={cn("flex h-7 w-12 items-center justify-center rounded-full transition-all", active && "bg-brand-100")}>
          <Icon className="size-[20px]" />
        </span>
        <span className="max-w-full truncate px-1">{t.has(`short.${item.key}` as "short.sites") ? t(`short.${item.key}` as "short.sites") : t(`items.${item.key}` as "items.sites")}</span>
      </Link>
    </li>
  );
}

/** Mobile tab bar: tab · tab · ⚡ quick actions (raised) · tab · More. The 4th role tab lives in More. */
function BottomNav() {
  const { tabs, grouped, activeHref } = useNav();
  const t = useTranslations("nav");
  const desktop = useIsDesktop();
  const [moreOpen, setMoreOpen] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const left = tabs.slice(0, 2);
  const right = tabs.slice(2, 3);
  const tabActive = [...left, ...right].some((tab) => tab.href === activeHref);

  return (
    <>
      <nav className="fixed inset-x-0 bottom-0 z-40 print:hidden border-t border-ink-200/70 bg-white/90 pb-safe backdrop-blur-xl lg:hidden">
        <ul className="mx-auto flex h-16 max-w-xl items-stretch">
          {left.map((item) => (
            <TabLink key={item.key} item={item} active={item.href === activeHref} />
          ))}
          <li className="flex flex-1 items-start justify-center">
            <QuickActionsFab open={quickOpen} onClick={() => setQuickOpen(true)} />
          </li>
          {right.map((item) => (
            <TabLink key={item.key} item={item} active={item.href === activeHref} />
          ))}
          <li className="flex-1">
            <button type="button" onClick={() => setMoreOpen(true)} className={cn("flex h-full w-full flex-col items-center justify-center gap-1 text-[11px] font-medium", !tabActive ? "text-brand-700" : "text-ink-500")}>
              <span className={cn("flex h-7 w-12 items-center justify-center rounded-full", !tabActive && "bg-brand-100")}>
                <LayoutGrid className="size-[20px]" />
              </span>
              {t("more")}
            </button>
          </li>
        </ul>
      </nav>
      <Sheet open={moreOpen} onOpenChange={setMoreOpen} title={t("menu")}>
        <div className="flex flex-col gap-5 pb-2">
          {grouped.map(([group, items]) => (
            <div key={group}>
              <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-400">{t(`groups.${group as NavItem["group"]}`)}</div>
              <div className="grid grid-cols-3 gap-2">
                {items.map((item) => {
                  const Icon = item.icon;
                  const active = item.href === activeHref;
                  return (
                    <Link
                      key={item.key}
                      href={item.href}
                      onClick={() => setMoreOpen(false)}
                      className={cn("flex flex-col items-center gap-2 rounded-2xl p-3 text-center text-xs font-medium ring-1 transition", active ? "bg-brand-50 text-brand-700 ring-brand-200" : "bg-white text-ink-700 ring-ink-100")}
                    >
                      <span className={cn("flex size-10 items-center justify-center rounded-xl", active ? "bg-brand-600 text-white" : "bg-ink-50 text-ink-600")}>
                        <Icon className="size-5" />
                      </span>
                      <span className="line-clamp-2 leading-tight">{t(`items.${item.key}` as "items.sites")}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </Sheet>
      {!desktop && <QuickActionsSheet open={quickOpen} onOpenChange={setQuickOpen} />}
    </>
  );
}

/** Blocks pages the account may not open (route access map) and audits the attempt once per path. */
function RouteGuard({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const user = useUser();
  const flags = useFlags();
  const allowed = canAccess(user, pathname, flags);
  const logged = useRef<string | null>(null);
  useEffect(() => {
    if (!allowed && logged.current !== pathname) {
      logged.current = pathname;
      recordAudit(user, { action: "access.denied", entityType: "route", meta: { path: pathname } });
    }
  }, [allowed, pathname, user]);
  return allowed ? <>{children}</> : <ForbiddenState />;
}

export function AppShell({ children }: { children: ReactNode }) {
  const t = useTranslations("nav");
  return (
    <div className="min-h-dvh">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:start-3 focus:top-3 focus:z-50 focus:rounded-xl focus:bg-white focus:px-4 focus:py-2 focus:shadow-float">
        {t("skipToContent")}
      </a>
      <Sidebar />
      <div className="lg:ps-[17rem] print:!ps-0">
        <MobileTopBar />
        <DesktopTopBar />
        <main id="main" className="mx-auto w-full max-w-[90rem] px-4 pb-28 pt-5 sm:px-6 lg:px-8 lg:pb-12 lg:pt-6 print:max-w-none print:p-0">
          <RouteGuard>{children}</RouteGuard>
        </main>
      </div>
      <BottomNav />
      <NotificationCenter />
    </div>
  );
}
