"use client";

import { Bell, BellRing, CheckCheck, ChevronRight, Clock, Eye, EyeOff, Globe, KeyRound, Lock, Mail, Palmtree, Phone } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { toast } from "sonner";
import { useTranslations } from "use-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/input";
import { Avatar } from "@/components/ui/primitives";
import { commit } from "@/data/actions";
import { useActiveRole, useUser } from "@/data/auth";
import { setLocale } from "@/data/session";
import { useDB, useFlags } from "@/data/store";
import { can } from "@/domain/permissions";
import type { Locale } from "@/domain/types";
import { canAccess } from "@/features/nav/routes";
import { today } from "@/lib/clock";
import { minutesOf, monthOf } from "@/lib/dates";
import { hashPassword } from "@/lib/hash";
import { LOCALES, useEnum, useFmt, useL, useLocale } from "@/lib/i18n";
import { disableSystemNotifications, enableSystemNotifications, showSystemNotification, systemNotificationState, type SystemNotificationState } from "@/lib/platform";
import { cn } from "@/lib/utils";
import { IconTile, ScopeChips } from "./ui";

export function MePage() {
  const t = useTranslations("org.me");
  const te = useEnum();
  const l = useL();
  const f = useFmt();
  const user = useUser();
  const role = useActiveRole();
  const db = useDB();
  const flags = useFlags();
  const locale = useLocale();
  const employee = user.employeeId ? db.employees[user.employeeId] : undefined;

  const quick = useMemo(() => {
    const d = today();
    const year = Number(d.slice(0, 4));
    const month = monthOf(d);
    let balance: number | null = null;
    if (employee && can(user, "leave.request_self")) {
      balance = 0;
      for (const b of Object.values(db.leaveBalances)) {
        if (b.employeeId !== employee.id || b.year !== year || !db.leaveTypes[b.typeId]?.countsAgainstBalance) continue;
        balance += b.opening + b.accrued - b.taken - b.pending;
      }
    }
    let hours: number | null = null;
    if (employee && can(user, "time.self")) {
      let minutes = 0;
      for (const e of Object.values(db.timeEntries)) {
        if (e.employeeId !== employee.id || monthOf(e.date) !== month || !e.clockIn || !e.clockOut) continue;
        minutes += Math.max(0, minutesOf(e.clockOut) - minutesOf(e.clockIn) - e.breakMinutes);
      }
      hours = minutes / 60;
    }
    const unread = Object.values(db.notifications).filter((n) => n.userId === user.id && !n.read).length;
    return { balance, hours, unread };
  }, [db, employee, user]);

  const chooseLocale = (next: Locale) => {
    setLocale(next);
    if (next === user.locale) return;
    commit(user, { action: "profile.locale", entityType: "user", entityId: user.id, before: { locale: user.locale }, after: { locale: next } }, (d) => {
      const u = d.users[user.id];
      if (u) u.locale = next;
    });
  };

  const cards: { key: string; href: string; icon: ReactNode; tone: "emerald" | "sky" | "amber" | "violet" | "brand"; label: string; value: string; hint: string }[] = [];
  if (quick.balance !== null && canAccess(user, "/me/leave/", flags)) cards.push({ key: "leave", href: "/me/leave/", icon: <Palmtree />, tone: "emerald", label: t("cards.leave"), value: t("days", { n: Math.round(quick.balance * 10) / 10 }), hint: t("cards.leaveHint") });
  if (quick.hours !== null && canAccess(user, "/me/time/", flags)) cards.push({ key: "time", href: "/me/time/", icon: <Clock />, tone: "sky", label: t("cards.time"), value: f.hours(quick.hours), hint: f.monthYear(monthOf(today())) });
  cards.push({ key: "notif", href: "/notifications/", icon: <Bell />, tone: "amber", label: t("cards.notifications"), value: f.number(quick.unread), hint: t("cards.unread") });
  if (canAccess(user, "/validations/", flags)) cards.push({ key: "valid", href: "/validations/", icon: <CheckCheck />, tone: "violet", label: t("cards.validations"), value: "→", hint: t("cards.validationsHint") });
  cards.push({ key: "access", href: "/me/access/", icon: <KeyRound />, tone: "brand", label: t("cards.access"), value: f.number(user.roleAssignments.length), hint: t("cards.accessHint") });

  return (
    <div className="mx-auto max-w-5xl animate-fade-in">
      <div className="relative mb-6 overflow-hidden rounded-3xl bg-gradient-to-br from-brand-700 via-brand-600 to-brand-500 p-5 text-white shadow-float sm:p-7">
        <div className="pointer-events-none absolute -end-16 -top-16 size-56 rounded-full bg-white/10" />
        <div className="pointer-events-none absolute -bottom-20 end-24 size-40 rounded-full bg-accent-400/20" />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center">
          <Avatar name={user.fullName} color={user.avatarColor} size="xl" className="ring-4 ring-white/30" />
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-2xl font-bold">{user.fullName}</h1>
            <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-white/85">
              <span className="inline-flex items-center gap-1.5" dir="ltr">
                <Mail className="size-4" /> {user.email}
              </span>
              {user.phone && (
                <span className="inline-flex items-center gap-1.5" dir="ltr">
                  <Phone className="size-4" /> {user.phone}
                </span>
              )}
            </div>
            {employee && <div className="mt-1 text-sm text-white/75">{l(employee.position)}</div>}
            <div className="mt-3 flex flex-wrap gap-1.5">
              {[...new Set(user.roleAssignments.map((a) => a.role))].map((r) => (
                <span key={r} className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold", r === role ? "bg-white text-brand-800" : "bg-white/15 text-white")}>
                  {te("role", r)}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-5">
        {cards.map((c) => (
          <Link key={c.key} href={c.href} className="group flex flex-col rounded-2xl bg-white p-4 shadow-card ring-1 ring-ink-100 transition hover:-translate-y-0.5 hover:shadow-float">
            <div className="flex items-center justify-between">
              <IconTile tone={c.tone}>{c.icon}</IconTile>
              <ChevronRight className="size-4 text-ink-300 group-hover:text-brand-600 rtl:-scale-x-100" />
            </div>
            <div className="mt-3 text-xl font-bold tabular text-ink-900">{c.value}</div>
            <div className="text-sm font-medium text-ink-700">{c.label}</div>
            <div className="truncate text-xs text-ink-400">{c.hint}</div>
          </Link>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="flex flex-col gap-5">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>{t("scopeTitle")}</CardTitle>
                <CardDescription>{t("scopeBody")}</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              {user.roleAssignments.map((a, i) => (
                <div key={i} className="flex flex-col gap-1.5 rounded-xl bg-ink-50 p-3">
                  <Badge tone="brand" className="self-start">
                    {te("role", a.role)}
                  </Badge>
                  <ScopeChips assignment={a} />
                </div>
              ))}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Globe className="size-5 text-brand-600" /> {t("languageTitle")}
                </CardTitle>
                <CardDescription>{t("languageBody")}</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <LanguagePickerSaving current={locale} onPick={chooseLocale} />
            </CardContent>
          </Card>
          <SystemNotificationsCard />
        </div>
        <ChangePassword />
      </div>
    </div>
  );
}

// The permission/preference lives outside React (browser + localStorage): re-read it after each change.
const systemListeners = new Set<() => void>();
function subscribeSystem(listener: () => void) {
  systemListeners.add(listener);
  return () => systemListeners.delete(listener);
}
const notifySystem = () => systemListeners.forEach((l) => l());
const serverSystemState = (): SystemNotificationState => "unsupported";

function SystemNotificationsCard() {
  const t = useTranslations("comms.system");
  const router = useRouter();
  const state = useSyncExternalStore(subscribeSystem, systemNotificationState, serverSystemState);
  const status = state === "on" ? t("enabled") : state === "denied" ? t("denied") : state === "unsupported" ? t("unsupported") : null;
  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle className="flex items-center gap-2">
            <BellRing className="size-5 text-brand-600" /> {t("title")}
          </CardTitle>
          <CardDescription>{t("description")}</CardDescription>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {status && <p className={cn("rounded-xl p-3 text-sm", state === "on" ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-800")}>{status}</p>}
        <div className="flex flex-wrap gap-2">
          {state === "on" ? (
            <>
              <Button variant="secondary" onClick={() => showSystemNotification(t("testTitle"), t("testBody"), "hlv-test", () => router.push("/notifications/"))}>
                {t("test")}
              </Button>
              <Button variant="ghost" onClick={() => { disableSystemNotifications(); notifySystem(); }}>
                {t("disable")}
              </Button>
            </>
          ) : (
            <Button disabled={state === "unsupported"} onClick={() => void enableSystemNotifications().then(notifySystem)}>
              {t("enable")}
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

/** Switches this tab's language and stores it as the account's default language. */
function LanguagePickerSaving({ current, onPick }: { current: Locale; onPick: (l: Locale) => void }) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {LOCALES.map((o) => (
        <button
          key={o.code}
          type="button"
          lang={o.code}
          onClick={() => onPick(o.code)}
          className={cn("h-12 rounded-xl text-sm font-semibold ring-1 transition", current === o.code ? "bg-ink-900 text-white ring-ink-900" : "bg-white text-ink-700 ring-ink-200 hover:bg-ink-50")}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function ChangePassword() {
  const t = useTranslations("org.me");
  const tv = useTranslations("common.validation");
  const user = useUser();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [touched, setTouched] = useState(false);
  const [wrongCurrent, setWrongCurrent] = useState(false);

  const errors = {
    current: !current ? tv("required") : wrongCurrent ? t("pwd.wrongCurrent") : undefined,
    next: next.length < 8 ? tv("minLength", { min: 8 }) : next === current ? t("pwd.same") : undefined,
    confirm: confirm !== next ? t("pwd.mismatch") : undefined,
  };

  const submit = () => {
    setTouched(true);
    if (errors.next || errors.confirm || !current) return;
    if (hashPassword(current, user.passwordSalt) !== user.passwordHash) {
      setWrongCurrent(true);
      return;
    }
    const res = commit(user, { action: "user.password_change", entityType: "user", entityId: user.id }, (d) => {
      const u = d.users[user.id];
      if (u) u.passwordHash = hashPassword(next, u.passwordSalt);
    });
    if (res.ok) {
      toast.success(t("pwd.changed"));
      setCurrent("");
      setNext("");
      setConfirm("");
      setTouched(false);
    }
  };

  const type = show ? "text" : "password";
  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle className="flex items-center gap-2">
            <Lock className="size-5 text-brand-600" /> {t("pwd.title")}
          </CardTitle>
          <CardDescription>{t("pwd.body")}</CardDescription>
        </div>
        <Button variant="ghost" size="icon-sm" onClick={() => setShow((s) => !s)} aria-label={show ? t("pwd.hide") : t("pwd.show")}>
          {show ? <EyeOff /> : <Eye />}
        </Button>
      </CardHeader>
      <CardContent>
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <Field label={t("pwd.current")} htmlFor="pwd-current" required error={touched ? errors.current : undefined}>
            <Input id="pwd-current" type={type} dir="ltr" autoComplete="current-password" value={current} onChange={(e) => { setCurrent(e.target.value); setWrongCurrent(false); }} />
          </Field>
          <Field label={t("pwd.new")} htmlFor="pwd-new" required hint={t("pwd.hint")} error={touched ? errors.next : undefined}>
            <Input id="pwd-new" type={type} dir="ltr" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
          </Field>
          <Field label={t("pwd.confirm")} htmlFor="pwd-confirm" required error={touched ? errors.confirm : undefined}>
            <Input id="pwd-confirm" type={type} dir="ltr" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </Field>
          <PasswordStrength value={next} />
          <Button type="submit" className="self-end">
            {t("pwd.submit")}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

function PasswordStrength({ value }: { value: string }) {
  const t = useTranslations("org.me.pwd");
  const score = [value.length >= 8, /[A-Z]/.test(value) && /[a-z]/.test(value), /\d/.test(value), /[^A-Za-z0-9]/.test(value)].filter(Boolean).length;
  const colors = ["bg-rose-500", "bg-amber-500", "bg-amber-400", "bg-emerald-500"];
  return (
    <div>
      <div className="flex gap-1">
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={cn("h-1.5 flex-1 rounded-full", i < score ? colors[score - 1] : "bg-ink-100")} />
        ))}
      </div>
      <p className="mt-1 text-xs text-ink-500">{t(`strength.${Math.max(score, 1) as 1 | 2 | 3 | 4}`)}</p>
    </div>
  );
}
