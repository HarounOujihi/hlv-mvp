"use client";

import { useEffect, useMemo, useRef } from "react";
import { inScope, sitesFor, type Permission, type SiteScope } from "@/domain/permissions";
import type { CollectionKey, DB, Id } from "@/domain/types";
import { recordAudit } from "./actions";
import { useScope, useUser } from "./auth";
import { useDB } from "./store";

export type Item<K extends CollectionKey> = DB[K][string];

/** Site(s) a record belongs to. `null` = not site-bound (e.g. virtual room). */
export type SiteOf<K extends CollectionKey> = (record: Item<K>, db: DB) => Id | Id[] | null | undefined;

function defaultSiteOf(record: object): Id | Id[] | null | undefined {
  if ("siteId" in record) return record.siteId as Id | null | undefined;
  if ("siteIds" in record) return record.siteIds as Id[];
  throw new Error("useScoped*: this collection has no siteId/siteIds — pass a `siteOf` resolver");
}

function visible(scope: SiteScope, site: Id | Id[] | null | undefined): boolean {
  if (scope === "all") return true;
  if (scope.size === 0) return false;
  if (site == null) return true; // not site-bound: any holder of the permission
  return Array.isArray(site) ? site.some((s) => scope.has(s)) : scope.has(site);
}

/**
 * THE read path for lists: records of `key` the signed-in user may see with `perm`,
 * narrowed by the global site switcher. Use for every list, KPI input and export.
 */
export function useScopedList<K extends CollectionKey>(key: K, perm: Permission, siteOf?: SiteOf<K>): Item<K>[] {
  const db = useDB();
  const scope = useScope(perm);
  return useMemo(() => {
    const resolve = siteOf ?? ((r: Item<K>) => defaultSiteOf(r as object));
    return (Object.values(db[key]) as Item<K>[]).filter((r) => visible(scope, resolve(r, db)));
  }, [db, key, scope, siteOf]);
}

export type ScopedRecord<T> = { status: "ok"; record: T } | { status: "forbidden" } | { status: "missing" };

/**
 * THE read path for detail pages: `missing` → NotFoundState, `forbidden` → ForbiddenState
 * (and an `access.denied` audit entry, once per record). Ignores the site switcher on purpose:
 * a deep link to a record in another of the user's sites still opens.
 */
export function useScopedRecord<K extends CollectionKey>(key: K, id: Id | null | undefined, perm: Permission, siteOf?: SiteOf<K>): ScopedRecord<Item<K>> {
  const db = useDB();
  const user = useUser();
  const record = id ? (db[key] as Record<Id, Item<K>>)[id] : undefined;
  const result = useMemo<ScopedRecord<Item<K>>>(() => {
    if (!record) return { status: "missing" };
    const site = (siteOf ?? ((r: Item<K>) => defaultSiteOf(r as object)))(record, db);
    return visible(sitesFor(user, perm), site) ? { status: "ok", record } : { status: "forbidden" };
  }, [db, record, user, perm, siteOf]);

  const logged = useRef<string | null>(null);
  useEffect(() => {
    if (result.status === "forbidden" && id && logged.current !== id) {
      logged.current = id;
      const site = record && "siteId" in record ? (record.siteId as Id | undefined) : undefined;
      recordAudit(user, { action: "access.denied", entityType: key, entityId: id, siteId: site ?? undefined, meta: { perm } });
    }
  }, [result.status, id, key, perm, record, user]);
  return result;
}

/** Non-hook variant for derived computations (e.g. inside useMemo over several collections). */
export function isVisible(scope: SiteScope, site: Id | Id[] | null | undefined): boolean {
  return visible(scope, site);
}

export { inScope };
