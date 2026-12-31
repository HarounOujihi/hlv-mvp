"use client";

import { ShieldCheck, UserPlus, Users, UserX } from "lucide-react";
import { useMemo, useState } from "react";
import { useTranslations } from "use-intl";
import { FilterChips, SearchInput, Toolbar } from "@/components/common/controls";
import { DataTable } from "@/components/common/data-table";
import { KpiCard } from "@/components/common/kpi";
import { PageHeader } from "@/components/common/page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { Avatar } from "@/components/ui/primitives";
import { useScopedList } from "@/data/scoped";
import { useCollection } from "@/data/store";
import { rolesOf } from "@/domain/permissions";
import type { Id, RoleKey, User } from "@/domain/types";
import { useEnum, useFmt, useL } from "@/lib/i18n";
import { cn, matches } from "@/lib/utils";
import { CreateAccountSheet } from "./account-create";
import { ROLE_ORDER, userSites } from "./shared";
import { ScopeChips } from "./ui";

type ActiveFilter = "all" | "active" | "inactive";

function reachesSite(u: User, siteId: Id): boolean {
  return u.roleAssignments.some((a) => a.scope.sites === "all" || a.scope.sites.includes(siteId));
}

export function UsersListPage() {
  const t = useTranslations("org.users");
  const tc = useTranslations("common.labels");
  const te = useEnum();
  const l = useL();
  const f = useFmt();
  const users = useScopedList("users", "user.manage", userSites);
  const sites = useCollection("sites");
  const [q, setQ] = useState("");
  const [role, setRole] = useState<RoleKey | "">("");
  const [site, setSite] = useState<Id | "">("");
  const [active, setActive] = useState<ActiveFilter>("active");
  const [createOpen, setCreateOpen] = useState(false);

  const rows = useMemo(
    () =>
      users
        .filter((u) => active === "all" || u.active === (active === "active"))
        .filter((u) => !role || rolesOf(u).includes(role))
        .filter((u) => !site || reachesSite(u, site))
        .filter((u) => matches(q, u.fullName, u.email, u.phone, u.testAccountCode))
        .sort((a, b) => a.fullName.localeCompare(b.fullName)),
    [users, active, role, site, q],
  );
  const activeCount = users.filter((u) => u.active).length;
  const admins = users.filter((u) => u.active && rolesOf(u).includes("group_admin")).length;

  return (
    <div className="animate-fade-in">
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
        actions={
          <Button onClick={() => setCreateOpen(true)}>
            <UserPlus /> {t("new")}
          </Button>
        }
      />
      <div className="mb-6 grid grid-cols-3 gap-3">
        <KpiCard label={t("kpi.active")} value={f.number(activeCount)} icon={<Users />} />
        <KpiCard label={t("kpi.disabled")} value={f.number(users.length - activeCount)} icon={<UserX />} tone="amber" />
        <KpiCard label={t("kpi.admins")} value={f.number(admins)} icon={<ShieldCheck />} tone="violet" />
      </div>
      <Toolbar>
        <SearchInput value={q} onChange={setQ} placeholder={t("search")} className="sm:max-w-xs sm:flex-1" />
        <div className="grid grid-cols-2 gap-2 sm:flex">
          <Select value={role} onChange={(e) => setRole(ROLE_ORDER.find((r) => r === e.target.value) ?? "")} aria-label={t("filterRole")}>
            <option value="">{t("allRoles")}</option>
            {ROLE_ORDER.map((r) => (
              <option key={r} value={r}>
                {te("role", r)}
              </option>
            ))}
          </Select>
          <Select value={site} onChange={(e) => setSite(e.target.value)} aria-label={tc("site")}>
            <option value="">{tc("allSites")}</option>
            {Object.values(sites).map((s) => (
              <option key={s.id} value={s.id}>
                {l(s.name)}
              </option>
            ))}
          </Select>
        </div>
      </Toolbar>
      <FilterChips<ActiveFilter>
        className="mb-4"
        value={active}
        onChange={setActive}
        options={[
          { value: "active", label: t("activeOnly"), count: activeCount },
          { value: "inactive", label: t("disabledOnly"), count: users.length - activeCount },
          { value: "all", label: tc("all"), count: users.length },
        ]}
      />
      <DataTable
        rows={rows}
        rowKey={(u) => u.id}
        rowHref={(u) => `/users/view/?id=${u.id}`}
        columns={[
          {
            key: "name",
            header: t("col.account"),
            sortValue: (u) => u.fullName,
            cell: (u) => (
              <span className={cn("flex items-center gap-3", !u.active && "opacity-60")}>
                <Avatar name={u.fullName} color={u.avatarColor} size="sm" />
                <span className="min-w-0">
                  <span className="block truncate">{u.fullName}</span>
                  <span className="block truncate text-xs font-normal text-ink-500" dir="ltr">
                    {u.email}
                  </span>
                </span>
              </span>
            ),
          },
          {
            key: "roles",
            header: t("col.roles"),
            cell: (u) => (
              <span className="flex flex-wrap gap-1">
                {rolesOf(u).map((r) => (
                  <Badge key={r} tone="brand">
                    {te("role", r)}
                  </Badge>
                ))}
              </span>
            ),
          },
          {
            key: "scope",
            header: t("col.scope"),
            cell: (u) => (
              <span className="flex flex-col gap-1">
                {u.roleAssignments.slice(0, 2).map((a, i) => (
                  <ScopeChips key={i} assignment={a} />
                ))}
              </span>
            ),
          },
          { key: "login", header: t("col.lastLogin"), sortValue: (u) => u.lastLoginAt ?? "", cell: (u) => <span className="text-ink-600">{u.lastLoginAt ? f.relative(u.lastLoginAt) : t("never")}</span> },
          { key: "status", header: t("col.status"), cell: (u) => (u.active ? <Badge tone="success" dot>{t("active")}</Badge> : <Badge dot>{t("disabled")}</Badge>) },
        ]}
        card={(u) => (
          <div className={cn("flex gap-3", !u.active && "opacity-70")}>
            <Avatar name={u.fullName} color={u.avatarColor} />
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate font-semibold text-ink-900">{u.fullName}</div>
                  <div className="truncate text-xs text-ink-500" dir="ltr">
                    {u.email}
                  </div>
                </div>
                {u.testAccountCode && <Badge tone="accent">{u.testAccountCode}</Badge>}
                {!u.active && <Badge>{t("disabled")}</Badge>}
              </div>
              <div className="mt-2 flex flex-wrap gap-1">
                {rolesOf(u).map((r) => (
                  <Badge key={r} tone="brand">
                    {te("role", r)}
                  </Badge>
                ))}
              </div>
              {u.roleAssignments[0] && (
                <div className="mt-2">
                  <ScopeChips assignment={u.roleAssignments[0]} />
                </div>
              )}
            </div>
          </div>
        )}
      />
      <CreateAccountSheet open={createOpen} onOpenChange={setCreateOpen} />
    </div>
  );
}
