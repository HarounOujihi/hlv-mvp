"use client";

import { Check, KeyRound, Lock, Minus, ShieldCheck, ToggleLeft } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useTranslations } from "use-intl";
import { PageHeader, Section } from "@/components/common/page";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/input";
import { Avatar } from "@/components/ui/primitives";
import { useUser } from "@/data/auth";
import { useCollection, useFlags } from "@/data/store";
import { DELEGATION_PERMISSIONS, PERMISSIONS, ROLE_PERMISSIONS, allPermissions, rolesOf, type Permission } from "@/domain/permissions";
import type { Domain, RoleKey } from "@/domain/types";
import { canAccess, NAV_GROUP_ORDER, NAV_ITEMS, ruleFor, type NavGroup } from "@/features/nav/routes";
import { useEnum } from "@/lib/i18n";
import { cn, groupBy } from "@/lib/utils";
import { domainOf, domainsOfAssignment, DOMAINS, ROLE_ORDER } from "./shared";
import { ScopeChips, useOrgLabels } from "./ui";

const PERMS_BY_DOMAIN = groupBy([...PERMISSIONS], (p) => domainOf(p));

/** Nav labels are keyed by NAV_ITEMS keys (code constants mirrored in nav.json). */
function useNavLabels() {
  const t = useTranslations("nav");
  const dyn = t as unknown as (key: string) => string;
  return { item: (key: string) => dyn(`items.${key}`), group: (g: NavGroup) => t(`groups.${g}`) };
}

// ───────────── Role × permission matrix (settings) ─────────────
export function SettingsAccessPage() {
  const t = useTranslations("org.access");
  const te = useEnum();
  const labels = useOrgLabels();
  const users = useCollection("users");
  const [role, setRole] = useState<RoleKey>("site_manager");

  const accountsByRole = useMemo(() => {
    const m = new Map<RoleKey, { id: string; fullName: string; avatarColor: string; active: boolean }[]>();
    for (const u of Object.values(users)) for (const r of rolesOf(u)) m.set(r, [...(m.get(r) ?? []), u]);
    return m;
  }, [users]);

  return (
    <div className="animate-fade-in">
      <PageHeader backHref="/settings/" title={t("matrixTitle")} subtitle={t("matrixSubtitle")} />

      {/* Mobile: one role at a time */}
      <div className="lg:hidden">
        <Select value={role} onChange={(e) => setRole(ROLE_ORDER.find((r) => r === e.target.value) ?? "site_manager")} aria-label={t("role")} className="mb-4">
          {ROLE_ORDER.map((r) => (
            <option key={r} value={r}>
              {te("role", r)} · {ROLE_PERMISSIONS[r].length}
            </option>
          ))}
        </Select>
        {DOMAINS.map((d) => {
          const perms = PERMS_BY_DOMAIN.get(d) ?? [];
          const granted = perms.filter((p) => ROLE_PERMISSIONS[role].includes(p));
          return (
            <Section key={d} title={`${te("domain", d)} · ${granted.length}/${perms.length}`}>
              <Card className="divide-y divide-ink-100">
                {perms.map((p) => {
                  const on = ROLE_PERMISSIONS[role].includes(p);
                  return (
                    <div key={p} className={cn("flex items-center gap-3 px-4 py-2.5", !on && "opacity-50")}>
                      <span className={cn("flex size-6 shrink-0 items-center justify-center rounded-full", on ? "bg-emerald-100 text-emerald-700" : "bg-ink-100 text-ink-400")}>
                        {on ? <Check className="size-3.5" /> : <Minus className="size-3.5" />}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm text-ink-900">{labels.perm(p)}</span>
                        <bdi className="block font-mono text-[11px] text-ink-400">{p}</bdi>
                      </span>
                    </div>
                  );
                })}
              </Card>
            </Section>
          );
        })}
      </div>

      {/* Desktop: full matrix */}
      <Card className="mb-6 hidden overflow-x-auto lg:block">
        <table className="w-full text-sm">
          <thead className="sticky top-0 bg-ink-50 text-xs text-ink-500">
            <tr>
              <th className="sticky start-0 bg-ink-50 px-4 py-3 text-start font-semibold">{t("permission")}</th>
              {ROLE_ORDER.map((r) => (
                <th key={r} className="px-2 py-3 text-center font-semibold">
                  <span className="block max-w-24 leading-tight">{te("role", r)}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {DOMAINS.map((d) => (
              <MatrixDomain key={d} domain={d} />
            ))}
          </tbody>
        </table>
      </Card>

      <Section title={t("delegationTitle")} description={t("delegationBody")}>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {(["hr", "training", "finance", "reporting"] as Domain[]).map((d) => (
            <Card key={d} className="p-4">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-ink-900">{te("domain", d)}</span>
                <Badge tone="violet">{t("permCount", { n: DELEGATION_PERMISSIONS[d].length })}</Badge>
              </div>
              <p className="mt-2 line-clamp-3 text-xs text-ink-500">{DELEGATION_PERMISSIONS[d].map((p) => labels.perm(p)).join(" · ")}</p>
            </Card>
          ))}
        </div>
      </Section>

      <Section title={t("accountsTitle")}>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          {ROLE_ORDER.map((r) => {
            const list = accountsByRole.get(r) ?? [];
            return (
              <Card key={r} className="p-4">
                <div className="text-sm font-semibold text-ink-900">{te("role", r)}</div>
                <div className="mt-1 text-2xl font-bold tabular text-ink-900">{list.filter((u) => u.active).length}</div>
                <div className="text-xs text-ink-500">{t("disabledAccounts", { n: list.filter((u) => !u.active).length })}</div>
                <div className="mt-3 flex -space-x-2 rtl:space-x-reverse">
                  {list.slice(0, 6).map((u) => (
                    <Link key={u.id} href={`/users/view/?id=${u.id}`} title={u.fullName} className={cn(!u.active && "opacity-40")}>
                      <Avatar name={u.fullName} color={u.avatarColor} size="sm" />
                    </Link>
                  ))}
                  {list.length > 6 && <span className="flex size-8 items-center justify-center rounded-full bg-ink-100 text-xs font-semibold text-ink-600 ring-2 ring-white">+{list.length - 6}</span>}
                </div>
              </Card>
            );
          })}
        </div>
      </Section>
    </div>
  );
}

function MatrixDomain({ domain }: { domain: Domain }) {
  const te = useEnum();
  const labels = useOrgLabels();
  const perms = PERMS_BY_DOMAIN.get(domain) ?? [];
  return (
    <>
      <tr className="bg-brand-50/60">
        <td colSpan={ROLE_ORDER.length + 1} className="px-4 py-2 text-xs font-bold uppercase tracking-wide text-brand-800">
          {te("domain", domain)}
        </td>
      </tr>
      {perms.map((p) => (
        <tr key={p} className="border-t border-ink-100 hover:bg-ink-50/60">
          <td className="sticky start-0 bg-white px-4 py-2">
            <span className="block text-ink-900">{labels.perm(p)}</span>
            <bdi className="block font-mono text-[11px] text-ink-400">{p}</bdi>
          </td>
          {ROLE_ORDER.map((r) => (
            <td key={r} className="px-2 py-2 text-center">
              {ROLE_PERMISSIONS[r].includes(p) ? <Check className="mx-auto size-4 text-emerald-600" aria-label="✓" /> : <span className="text-ink-200">·</span>}
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

// ───────────── My access ─────────────
export function MyAccessPage() {
  const t = useTranslations("org.access");
  const te = useEnum();
  const labels = useOrgLabels();
  const nav = useNavLabels();
  const user = useUser();
  const flags = useFlags();
  const perms = allPermissions(user);

  const { allowed, denied } = useMemo(() => {
    const allowedItems = NAV_ITEMS.filter((i) => canAccess(user, i.href, flags));
    const deniedItems = NAV_ITEMS.filter((i) => !canAccess(user, i.href, flags));
    return { allowed: groupBy(allowedItems, (i) => i.group), denied: deniedItems };
  }, [user, flags]);

  const deniedReason = (href: string): { flag: boolean; perms: Permission[] } => {
    const req = ruleFor(href)?.req;
    if (!req || req.kind === "auth") return { flag: false, perms: [] };
    const flagOff = !!req.flag && !flags[req.flag];
    return { flag: flagOff, perms: req.kind === "any" ? req.perms : [] };
  };

  return (
    <div className="animate-fade-in">
      <PageHeader backHref="/me/" title={t("myTitle")} subtitle={t("mySubtitle")} />

      <Section title={t("myRoles")}>
        <div className="grid gap-3 lg:grid-cols-2">
          {user.roleAssignments.map((a, i) => (
            <Card key={i} className="p-4">
              <div className="flex items-center gap-3">
                <span className="flex size-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                  <ShieldCheck className="size-5" />
                </span>
                <div className="min-w-0">
                  <div className="font-semibold text-ink-900">{te("role", a.role)}</div>
                  <div className="text-xs text-ink-500">{t("permCount", { n: ROLE_PERMISSIONS[a.role].length + (a.delegatedDomains ?? []).reduce((n, d) => n + DELEGATION_PERMISSIONS[d].length, 0) })}</div>
                </div>
              </div>
              <div className="mt-3">
                <div className="mb-1 text-xs font-medium text-ink-500">{t("scopeSites")}</div>
                <ScopeChips assignment={a} />
              </div>
              <div className="mt-3">
                <div className="mb-1 text-xs font-medium text-ink-500">{t("scopeDomains")}</div>
                <div className="flex flex-wrap gap-1">
                  {domainsOfAssignment(a).map((d) => (
                    <Badge key={d} tone="brand">
                      {te("domain", d)}
                    </Badge>
                  ))}
                </div>
              </div>
              {a.scope.companyId && (
                <p className="mt-3 text-xs text-ink-500">{t("companyScope")}</p>
              )}
            </Card>
          ))}
        </div>
      </Section>

      <Section title={t("allowedTitle", { n: NAV_ITEMS.length - denied.length })} description={t("allowedBody")}>
        <div className="flex flex-col gap-4">
          {NAV_GROUP_ORDER.filter((g) => allowed.has(g)).map((g) => (
            <div key={g}>
              <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-400">{nav.group(g)}</div>
              <div className="flex flex-wrap gap-2">
                {(allowed.get(g) ?? []).map((i) => {
                  const Icon = i.icon;
                  return (
                    <Link key={i.key} href={i.href} className="inline-flex h-10 items-center gap-2 rounded-xl bg-white px-3 text-sm font-medium text-ink-800 shadow-soft ring-1 ring-ink-100 transition hover:bg-brand-50 hover:ring-brand-200">
                      <Icon className="size-4 text-brand-600" /> {nav.item(i.key)}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </Section>

      <Section title={t("deniedTitle", { n: denied.length })} description={t("deniedBody")}>
        <Card className="divide-y divide-ink-100">
          {denied.map((i) => {
            const why = deniedReason(i.href);
            return (
              <div key={i.key} className="flex items-start gap-3 px-4 py-3">
                <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-ink-100 text-ink-400">
                  {why.flag ? <ToggleLeft className="size-4" /> : <Lock className="size-4" />}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium text-ink-700">{nav.item(i.key)}</div>
                  <div className="text-xs text-ink-500">
                    {why.flag ? t("flagOff") : why.perms.length ? t("requires", { perms: why.perms.map((p) => labels.perm(p)).join(t("or")) }) : t("roleOnly")}
                  </div>
                </div>
              </div>
            );
          })}
        </Card>
      </Section>

      <Section title={t("myPermissions", { n: perms.size })}>
        <div className="flex flex-wrap gap-1.5">
          {[...perms].sort().map((p) => (
            <Badge key={p} tone="neutral">
              <KeyRound className="size-3" /> {labels.perm(p)}
            </Badge>
          ))}
        </div>
      </Section>
    </div>
  );
}
