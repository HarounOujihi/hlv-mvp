"use client";

import { useMemo } from "react";
import { primaryRole, rolesOf, sitesFor, type Permission, type SiteScope } from "@/domain/permissions";
import type { Id, RoleKey, User } from "@/domain/types";
import { hashPassword } from "@/lib/hash";
import { nowISO } from "@/lib/clock";
import { appendAudit } from "./actions";
import { useSession } from "./session";
import { getDB, mutateDB, useDBStore } from "./store";

export type LoginResult = { ok: true; user: User } | { ok: false; error: "invalid" | "disabled" };

export function login(email: string, password: string): LoginResult {
  const db = getDB();
  const user = Object.values(db.users).find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
  if (!user || hashPassword(password, user.passwordSalt) !== user.passwordHash) {
    mutateDB((d) => appendAudit(d, null, { action: "auth.login_failed", entityType: "user", entityId: user?.id, meta: { email: email.trim() } }));
    return { ok: false, error: "invalid" };
  }
  if (!user.active) {
    mutateDB((d) => appendAudit(d, user, { action: "auth.login_refused", entityType: "user", entityId: user.id }));
    return { ok: false, error: "disabled" };
  }
  startSession(user);
  return { ok: true, user };
}

/** Demo-mode account switch (no password): used by the "switch test account" menu. */
export function switchAccount(userId: Id): LoginResult {
  const user = getDB().users[userId];
  if (!user) return { ok: false, error: "invalid" };
  if (!user.active) return { ok: false, error: "disabled" };
  startSession(user);
  return { ok: true, user };
}

function startSession(user: User): void {
  mutateDB((d) => {
    const u = d.users[user.id];
    if (u) u.lastLoginAt = nowISO();
    appendAudit(d, user, { action: "auth.login", entityType: "user", entityId: user.id });
  });
  useSession.setState({ userId: user.id, activeRole: primaryRole(user), activeSiteId: "all", locale: user.locale });
}

export function logout(): void {
  useSession.setState({ userId: null, activeRole: null, activeSiteId: "all" });
}

export function useCurrentUser(): User | null {
  const userId = useSession((s) => s.userId);
  return useDBStore((s) => (userId ? (s.db?.users[userId] ?? null) : null));
}

/** Signed-in user inside the authenticated app shell. */
export function useUser(): User {
  const user = useCurrentUser();
  if (!user) throw new Error("useUser used outside the authenticated shell");
  return user;
}

export function useActiveRole(): RoleKey {
  const user = useUser();
  const active = useSession((s) => s.activeRole);
  return active && rolesOf(user).includes(active) ? active : primaryRole(user);
}

export function setActiveRole(role: RoleKey): void {
  useSession.setState({ activeRole: role });
}

export function setActiveSite(siteId: Id | "all"): void {
  useSession.setState({ activeSiteId: siteId });
}

/**
 * Sites the user may see for `perm`, narrowed by the global site switcher.
 * Every list, KPI and export must filter with this (or `sitesFor`) — never unscoped.
 */
export function useScope(perm: Permission): SiteScope {
  const user = useUser();
  const active = useSession((s) => s.activeSiteId);
  return useMemo(() => {
    const scope = sitesFor(user, perm);
    if (active === "all") return scope;
    if (scope === "all") return new Set([active]);
    return scope.has(active) ? new Set([active]) : new Set<Id>();
  }, [user, perm, active]);
}
