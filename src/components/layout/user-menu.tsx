"use client";

import { Building2, Check, ChevronDown, FlaskConical, Globe, KeyRound, LogOut, RotateCcw, UserRound, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { useLocale, useTranslations } from "use-intl";
import { ConfirmSheet, SearchInput } from "@/components/common/controls";
import { Badge } from "@/components/ui/badge";
import { Avatar, Menu, MenuContent, MenuItem, MenuLabel, MenuRadioGroup, MenuRadioItem, MenuSeparator, MenuTrigger } from "@/components/ui/primitives";
import { Sheet } from "@/components/ui/sheet";
import { logout, setActiveRole, setActiveSite, switchAccount, useActiveRole, useUser } from "@/data/auth";
import { setLocale, useSession } from "@/data/session";
import { resetDB, useCollection } from "@/data/store";
import { rolesOf, sitesFor } from "@/domain/permissions";
import type { Locale, User } from "@/domain/types";
import { landingFor } from "@/features/nav/routes";
import { LOCALES, useEnum, useL } from "@/lib/i18n";
import { cn, matches } from "@/lib/utils";

export function UserMenu({ compact }: { compact?: boolean }) {
  const user = useUser();
  const role = useActiveRole();
  const t = useTranslations("auth");
  const te = useEnum();
  const router = useRouter();
  const [accountsOpen, setAccountsOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);

  return (
    <>
      <Menu>
        <MenuTrigger asChild>
          <button
            type="button"
            className={cn(
              "flex min-w-0 items-center gap-2.5 rounded-2xl text-start transition-colors hover:bg-ink-100",
              compact ? "p-0.5" : "w-full p-2",
            )}
          >
            <Avatar name={user.fullName} color={user.avatarColor} size={compact ? "sm" : "md"} />
            {!compact && (
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-ink-900">{user.fullName}</span>
                <span className="block truncate text-xs text-ink-500">{te("role", role)}</span>
              </span>
            )}
            {!compact && <ChevronDown className="size-4 shrink-0 text-ink-400" />}
          </button>
        </MenuTrigger>
        <MenuContent className="w-72" align={compact ? "end" : "start"} side={compact ? "bottom" : "top"}>
          <div className="flex items-center gap-3 px-2.5 py-2">
            <Avatar name={user.fullName} color={user.avatarColor} />
            <div className="min-w-0">
              <div className="truncate font-semibold text-ink-900">{user.fullName}</div>
              <div className="truncate text-xs text-ink-500" dir="ltr">{user.email}</div>
            </div>
          </div>
          <RoleSwitch user={user} />
          <SiteSwitch user={user} />
          <LanguageSwitch />
          <MenuSeparator />
          <MenuItem asChild>
            <Link href="/me/">
              <UserRound /> {t("profile")}
            </Link>
          </MenuItem>
          <MenuItem asChild>
            <Link href="/me/access/">
              <KeyRound /> {t("myAccess")}
            </Link>
          </MenuItem>
          <MenuSeparator />
          <MenuLabel>{t("demoTools")}</MenuLabel>
          <MenuItem onSelect={() => setAccountsOpen(true)}>
            <Users /> {t("switchAccount")}
          </MenuItem>
          <MenuItem onSelect={() => setResetOpen(true)}>
            <RotateCcw /> {t("resetDemo")}
          </MenuItem>
          <MenuSeparator />
          <MenuItem
            className="text-rose-600 data-[highlighted]:text-rose-700 [&_svg]:text-rose-500"
            onSelect={() => {
              logout();
              router.replace("/login/");
            }}
          >
            <LogOut /> {t("logout")}
          </MenuItem>
        </MenuContent>
      </Menu>

      <AccountSwitcher open={accountsOpen} onOpenChange={setAccountsOpen} />
      <ConfirmSheet
        open={resetOpen}
        onOpenChange={setResetOpen}
        title={t("resetDemo")}
        description={t("resetDemoConfirm")}
        tone="danger"
        onConfirm={() => {
          resetDB();
          toast.success(t("resetDone"));
          router.replace(landingFor(role));
        }}
      />
    </>
  );
}

function RoleSwitch({ user }: { user: User }) {
  const t = useTranslations("auth");
  const te = useEnum();
  const role = useActiveRole();
  const router = useRouter();
  const roles = rolesOf(user);
  if (roles.length < 2) return null;
  return (
    <>
      <MenuSeparator />
      <MenuLabel>{t("switchRole")}</MenuLabel>
      <MenuRadioGroup
        value={role}
        onValueChange={(v) => {
          const r = roles.find((x) => x === v);
          if (!r) return;
          setActiveRole(r);
          router.push(landingFor(r));
        }}
      >
        {roles.map((r) => (
          <MenuRadioItem key={r} value={r}>
            {te("role", r)}
          </MenuRadioItem>
        ))}
      </MenuRadioGroup>
    </>
  );
}

function SiteSwitch({ user }: { user: User }) {
  const t = useTranslations("auth");
  const tc = useTranslations("common.labels");
  const sites = useCollection("sites");
  const l = useL();
  const active = useSession((s) => s.activeSiteId);
  const scope = sitesFor(user, "site.read");
  const available = Object.values(sites).filter((s) => s.status === "active" && (scope === "all" || scope.has(s.id)));
  if (available.length < 2) return null;
  return (
    <>
      <MenuSeparator />
      <MenuLabel>{t("switchSite")}</MenuLabel>
      <MenuRadioGroup value={active} onValueChange={(v) => setActiveSite(v)}>
        <MenuRadioItem value="all">
          <Building2 className="size-4 text-ink-400" /> {tc("mySites")}
        </MenuRadioItem>
        {available.map((s) => (
          <MenuRadioItem key={s.id} value={s.id}>
            <span className="size-2.5 rounded-full" style={{ background: s.color }} /> {l(s.name)}
          </MenuRadioItem>
        ))}
      </MenuRadioGroup>
    </>
  );
}

function LanguageSwitch() {
  const t = useTranslations("common.labels");
  const locale = useLocale();
  return (
    <>
      <MenuSeparator />
      <MenuLabel className="flex items-center gap-1.5">
        <Globe className="size-3.5" /> {t("language")}
      </MenuLabel>
      <div className="grid grid-cols-3 gap-1 px-1.5 pb-1">
        {LOCALES.map((l) => (
          <button
            key={l.code}
            type="button"
            lang={l.code}
            onClick={() => setLocale(l.code)}
            className={cn(
              "flex h-9 items-center justify-center gap-1 rounded-xl text-sm font-medium transition-colors",
              locale === l.code ? "bg-brand-600 text-white" : "bg-ink-50 text-ink-700 hover:bg-ink-100",
            )}
          >
            {locale === l.code && <Check className="size-3.5" />}
            {l.label}
          </button>
        ))}
      </div>
    </>
  );
}

/** Standalone language pill (login screen, mobile header). */
export function LanguagePills({ className, tone = "light" }: { className?: string; tone?: "light" | "dark" }) {
  const locale = useLocale();
  return (
    <div className={cn("inline-flex rounded-full p-1", tone === "dark" ? "bg-white/10 ring-1 ring-white/15" : "bg-white ring-1 ring-ink-200", className)}>
      {LOCALES.map((l) => (
        <button
          key={l.code}
          type="button"
          lang={l.code}
          onClick={() => setLocale(l.code as Locale)}
          className={cn(
            "h-8 rounded-full px-3 text-xs font-semibold transition-all",
            locale === l.code
              ? tone === "dark" ? "bg-white text-brand-800" : "bg-ink-900 text-white"
              : tone === "dark" ? "text-white/75 hover:text-white" : "text-ink-500 hover:text-ink-900",
          )}
        >
          {l.code === "ar" ? "عربي" : l.code.toUpperCase()}
        </button>
      ))}
    </div>
  );
}

function AccountSwitcher({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const t = useTranslations("auth");
  const te = useEnum();
  const l = useL();
  const users = useCollection("users");
  const router = useRouter();
  const [q, setQ] = useState("");
  const accounts = useMemo(
    () =>
      Object.values(users)
        .filter((u) => u.testAccountCode)
        .sort((a, b) => Number(a.testAccountCode!.slice(1)) - Number(b.testAccountCode!.slice(1))),
    [users],
  );
  const filtered = accounts.filter((u) => matches(q, u.fullName, u.email, ...u.roleAssignments.map((r) => te("role", r.role))));
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={t("switchAccount")} description={t("testAccountsHint", { password: "Demo@2027" })} size="lg">
      <SearchInput value={q} onChange={setQ} placeholder={t("searchAccounts")} className="mb-3" />
      <ul className="grid gap-2 sm:grid-cols-2">
        {filtered.map((u) => (
          <li key={u.id}>
            <button
              type="button"
              disabled={!u.active}
              onClick={() => {
                const res = switchAccount(u.id);
                if (res.ok) {
                  onOpenChange(false);
                  router.replace("/home/");
                }
              }}
              className="flex w-full items-center gap-3 rounded-2xl p-3 text-start ring-1 ring-ink-100 transition hover:bg-brand-50/50 hover:ring-brand-200 disabled:opacity-50"
            >
              <Avatar name={u.fullName} color={u.avatarColor} size="sm" />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5">
                  <span className="truncate text-sm font-semibold text-ink-900">{u.fullName}</span>
                  <Badge tone="neutral" className="shrink-0">{u.testAccountCode}</Badge>
                </span>
                <span className="block truncate text-xs text-ink-500">{u.roleAssignments.map((r) => te("role", r.role)).join(" · ")}</span>
                {u.testHint && <span className="mt-0.5 line-clamp-1 block text-xs text-ink-400">{l(u.testHint)}</span>}
              </span>
              {!u.active && <Badge tone="danger">{t("disabledBadge")}</Badge>}
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-3 flex items-center gap-1.5 text-xs text-ink-400">
        <FlaskConical className="size-3.5" /> {t("demoBanner")}
      </p>
    </Sheet>
  );
}
