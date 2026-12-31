"use client";

import { produce, type Draft } from "immer";
import { toast } from "sonner";
import { create } from "zustand";
import { persist, type PersistStorage, type StorageValue } from "zustand/middleware";
import type { CollectionKey, DB } from "@/domain/types";
import { applyDiff, baseline, baselineFingerprint, diffDB, rebase, type DBDiff } from "./persist";

export const DB_STORAGE_KEY = "hlv-db";

interface DBState {
  db: DB | null;
  hydrated: boolean;
}

type Persisted = { db: DB | null };

/** localStorage holds `{ diff }` against the deterministic seed, never the full DB. */
const diffStorage: PersistStorage<Persisted> = {
  getItem: (name) => {
    const raw = localStorage.getItem(name);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as StorageValue<{ diff: DBDiff | null }>;
      const diff = parsed.state.diff;
      const db = diff && diff.seed === baselineFingerprint() ? applyDiff(baseline(), diff) : null;
      return { state: { db }, version: parsed.version };
    } catch {
      return null; // corrupted payload: reseed
    }
  },
  setItem: (name, value) => {
    const db = value.state.db;
    const payload = JSON.stringify({ state: { diff: db ? diffDB(baseline(), db) : null }, version: value.version });
    try {
      localStorage.setItem(name, payload);
    } catch (err) {
      // Quota or private mode: keep working in memory and tell the user once per error burst.
      toast.error("Stockage local plein — les modifications ne seront pas conservées après rechargement.", { id: "persist-error" });
      console.error("persist failed", err);
    }
  },
  removeItem: (name) => localStorage.removeItem(name),
};

/**
 * Shared data store (all tabs): persisted (as a diff) to localStorage and re-hydrated when
 * another tab writes (`installCrossTabSync`). Per-tab state lives in `session.ts`.
 */
export const useDBStore = create<DBState>()(
  persist((): DBState => ({ db: null, hydrated: false }), {
    name: DB_STORAGE_KEY,
    storage: diffStorage,
    partialize: (s): Persisted => ({ db: s.db }),
    merge: (persisted, current) => ({ ...current, db: (persisted as Persisted | undefined)?.db ?? current.db }),
    skipHydration: true,
  }),
);

let seeding: Promise<void> | null = null;
const STALE_ANCHOR_MS = 12 * 60 * 60 * 1000;

/** Hydrate from localStorage (seed + diff), or start from the seed on first visit / version bump. */
export function initDB(): Promise<void> {
  if (seeding) return seeding;
  seeding = (async () => {
    await useDBStore.persist.rehydrate();
    const db = useDBStore.getState().db;
    if (!db) resetDB();
    else if (Date.now() - db.meta.demoAnchor.realTime > STALE_ANCHOR_MS) {
      // Reopened hours/days later: restart the demo clock at the anchored demo time so the
      // planted "today" (slots, gaps, scheduled post) lines up again. Data is kept.
      useDBStore.setState({ db: produce(db, (d) => void (d.meta.demoAnchor.realTime = Date.now())) });
    }
    useDBStore.setState({ hydrated: true });
  })();
  return seeding;
}

/** Back to the seed. `demoTime` (epoch ms) re-anchors the demo clock. */
export function resetDB(demoTime?: number): void {
  const base = baseline();
  const db = produce(base, (d) => {
    d.meta.demoAnchor = { demoTime: demoTime ?? base.meta.demoAnchor.demoTime, realTime: Date.now() };
  });
  useDBStore.setState({ db });
}

/** Restore (backup import): structurally-equal records are re-shared with the seed so persistence stays a small diff. */
export function replaceDB(db: DB): void {
  useDBStore.setState({ db: rebase(baseline(), db) });
}

export function installCrossTabSync(): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key === DB_STORAGE_KEY) void useDBStore.persist.rehydrate();
  };
  window.addEventListener("storage", onStorage);
  return () => window.removeEventListener("storage", onStorage);
}

export function getDB(): DB {
  const db = useDBStore.getState().db;
  if (!db) throw new Error("DB not initialised");
  return db;
}

/** Apply an immer recipe to the database (structural sharing keeps unchanged records identical). */
export function mutateDB(recipe: (draft: Draft<DB>) => void): void {
  const db = getDB();
  useDBStore.setState({ db: produce(db, recipe) });
}

/** Whole database; re-renders on any change. Prefer `useCollection` when one collection is enough. */
export function useDB(): DB {
  const db = useDBStore((s) => s.db);
  if (!db) throw new Error("useDB used before the database is ready");
  return db;
}

/** One collection; stable reference until that collection changes. */
export function useCollection<K extends CollectionKey>(key: K): DB[K] {
  const col = useDBStore((s) => s.db?.[key]);
  if (!col) throw new Error("useCollection used before the database is ready");
  return col;
}

export function useDBReady(): boolean {
  return useDBStore((s) => s.hydrated && s.db !== null);
}

export function useFlags(): DB["meta"]["flags"] {
  const flags = useDBStore((s) => s.db?.meta.flags);
  if (!flags) throw new Error("useFlags used before the database is ready");
  return flags;
}

export function values<T>(record: Record<string, T>): T[] {
  return Object.values(record);
}
