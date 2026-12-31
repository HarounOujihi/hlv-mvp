"use client";

import type { Draft } from "immer";
import { can, primaryRole, type Permission } from "@/domain/permissions";
import type { AuditEntry, DB, Id, MessageRef, Notification, User } from "@/domain/types";
import { nowISO } from "@/lib/clock";
import { cyrb53 } from "@/lib/hash";
import { getDB, mutateDB } from "./store";
import { useSession } from "./session";

let counter = 0;
/** Runtime id: prefix + time + counter (seed ids stay readable and deterministic). */
export function newId(prefix: string): Id {
  counter = (counter + 1) % 1_000_000;
  return `${prefix}_${Date.now().toString(36)}${counter.toString(36)}`;
}

export type AuditInput = Omit<AuditEntry, "id" | "at" | "actorId" | "actorRole">;

export function appendAudit(draft: Draft<DB>, actor: User | null, entry: AuditInput): void {
  const id = newId("aud");
  draft.audit[id] = {
    ...entry,
    id,
    at: nowISO(),
    actorId: actor?.id ?? null,
    actorRole: actor ? (useSession.getState().activeRole ?? primaryRole(actor)) : undefined,
  } as Draft<AuditEntry>;
}

export interface NotifyInput {
  userId: Id;
  type: string;
  title: MessageRef;
  body: MessageRef;
  link: string;
  severity?: Notification["severity"];
  dedupeKey?: string;
}

export function appendNotification(draft: Draft<DB>, n: NotifyInput): void {
  // Deduped reminders get a deterministic id: two tabs racing write the same record, never two.
  const id = n.dedupeKey ? `ntf_${cyrb53(`${n.dedupeKey}|${n.userId}`).toString(36)}` : newId("ntf");
  if (n.dedupeKey && draft.notifications[id]) return;
  draft.notifications[id] = { ...n, id, at: nowISO(), read: false, severity: n.severity ?? "info" } as Draft<Notification>;
}

/** Users holding `perm` on `siteId` (to address notifications). */
export function usersWith(perm: Permission, siteId: Id | null): User[] {
  return Object.values(getDB().users).filter((u) => u.active && can(u, perm, siteId));
}

export type CommitResult = { ok: true } | { ok: false; error: "forbidden" };

export interface CommitOptions extends AuditInput {
  /** Permission required on `siteId` (omit for self-service actions checked by the caller). */
  perm?: Permission;
}

/**
 * The single write path for features: checks the permission on the record's site,
 * applies the recipe and appends the audit entry atomically. A refusal is audited too.
 */
export function commit(actor: User, opts: CommitOptions, recipe: (draft: Draft<DB>) => void): CommitResult {
  const { perm, ...entry } = opts;
  if (perm && !can(actor, perm, entry.siteId ?? null)) {
    mutateDB((d) =>
      appendAudit(d, actor, { action: "access.denied", entityType: entry.entityType, entityId: entry.entityId, siteId: entry.siteId, meta: { attempted: entry.action, perm } }),
    );
    return { ok: false, error: "forbidden" };
  }
  mutateDB((d) => {
    recipe(d);
    appendAudit(d, actor, entry);
  });
  return { ok: true };
}

/** Audit only (e.g. exports, logins, denied routes). */
export function recordAudit(actor: User | null, entry: AuditInput): void {
  mutateDB((d) => appendAudit(d, actor, entry));
}
