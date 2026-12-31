// Diff persistence: the seed is deterministic, so localStorage keeps only what changed
// since `buildSeed()` (+ meta). This keeps the payload tiny (iOS WebKit stores UTF-16 and
// caps localStorage at 5 MiB; the full DB would be ~6.4 MiB there).
import type { CollectionKey, DB, Id } from "@/domain/types";
import { cyrb53 } from "@/lib/hash";
import { buildSeed } from "./seed";

export interface DBDiff {
  /** Fingerprint of the seed the diff was taken against; any seed change invalidates it. */
  seed: number;
  meta: DB["meta"];
  upserts: Partial<Record<CollectionKey, Record<Id, unknown>>>;
  deletes: Partial<Record<CollectionKey, Id[]>>;
}

let baselineCache: DB | null = null;
let fingerprintCache: number | null = null;

/** The seed, built once per page load. Never mutated: the store only replaces it via immer. */
export function baseline(): DB {
  baselineCache ??= buildSeed();
  return baselineCache;
}

/** Content hash of the seed (not a hand-bumped version), so stale diffs are never replayed. */
export function baselineFingerprint(): number {
  fingerprintCache ??= cyrb53(JSON.stringify(baseline()));
  return fingerprintCache;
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
  return { seed: baselineFingerprint(), meta: db.meta, upserts, deletes };
}

/**
 * For a DB that shares no references with the baseline (e.g. a restored JSON backup):
 * reuse baseline records that are structurally equal, so the next diff stays small.
 */
export function rebase(base: DB, db: DB): DB {
  const out = { ...db } as unknown as Record<CollectionKey, Record<Id, unknown>>;
  for (const key of collections(db)) {
    const cur = db[key] as Record<Id, unknown>;
    const old = (base[key] ?? {}) as Record<Id, unknown>;
    const col: Record<Id, unknown> = {};
    let same = Object.keys(cur).length === Object.keys(old).length;
    for (const id in cur) {
      const prev = old[id];
      if (prev !== undefined && JSON.stringify(prev) === JSON.stringify(cur[id])) col[id] = prev;
      else {
        col[id] = cur[id];
        same = false;
      }
    }
    out[key] = same ? old : col;
  }
  return out as unknown as DB;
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
