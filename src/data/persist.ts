// Diff persistence: the seed is deterministic, so localStorage keeps only what changed
// since `buildSeed()` (+ meta). This keeps the payload tiny (iOS WebKit stores UTF-16 and
// caps localStorage at 5 MiB; the full DB would be ~6.4 MiB there).
import type { CollectionKey, DB, Id } from "@/domain/types";
import { buildSeed, SEED_VERSION } from "./seed";

export interface DBDiff {
  seedVersion: number;
  meta: DB["meta"];
  upserts: Partial<Record<CollectionKey, Record<Id, unknown>>>;
  deletes: Partial<Record<CollectionKey, Id[]>>;
}

let baselineCache: DB | null = null;

/** The seed, built once per page load. Never mutated: the store only replaces it via immer. */
export function baseline(): DB {
  baselineCache ??= buildSeed();
  return baselineCache;
}

function collections(db: DB): CollectionKey[] {
  return Object.keys(db).filter((k): k is CollectionKey => k !== "meta");
}

/** Records whose reference differs from the baseline (immer keeps untouched records identical). */
export function diffDB(base: DB, db: DB): DBDiff {
  const upserts: DBDiff["upserts"] = {};
  const deletes: DBDiff["deletes"] = {};
  for (const key of collections(db)) {
    const cur = db[key] as Record<Id, unknown>;
    const old = (base[key] ?? {}) as Record<Id, unknown>;
    if (cur === old) continue;
    let changed: Record<Id, unknown> | undefined;
    for (const id in cur) {
      if (cur[id] !== old[id]) (changed ??= {})[id] = cur[id];
    }
    if (changed) upserts[key] = changed;
    const removed = Object.keys(old).filter((id) => !(id in cur));
    if (removed.length) deletes[key] = removed;
  }
  return { seedVersion: SEED_VERSION, meta: db.meta, upserts, deletes };
}

/** Rebuild a DB from the baseline + diff, sharing untouched records with the baseline. */
export function applyDiff(base: DB, diff: DBDiff): DB {
  const db = { ...base, meta: diff.meta } as DB;
  for (const key of collections(base)) {
    const up = diff.upserts[key];
    const del = diff.deletes[key];
    if (!up && !del) continue;
    const col = { ...(base[key] as Record<Id, unknown>), ...up };
    for (const id of del ?? []) delete col[id];
    (db as unknown as Record<CollectionKey, Record<Id, unknown>>)[key] = col;
  }
  return db;
}
