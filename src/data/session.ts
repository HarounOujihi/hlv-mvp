"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { Id, Locale, RoleKey } from "@/domain/types";
import { LAST_SESSION_KEY, SESSION_KEY } from "@/lib/session-keys";

/** Per-tab session (sessionStorage). Two tabs can be two different accounts and languages. */
export interface SessionState {
  userId: Id | null;
  activeRole: RoleKey | null;
  activeSiteId: Id | "all";
  locale: Locale;
}

function initialLocale(): Locale {
  if (typeof window === "undefined") return "fr";
  try {
    const last = JSON.parse(localStorage.getItem(LAST_SESSION_KEY) ?? "null") as Partial<SessionState> | null;
    if (last?.locale) return last.locale;
  } catch {
    // corrupted value: ignore
  }
  const nav = navigator.language.slice(0, 2);
  return nav === "ar" || nav === "en" ? nav : "fr";
}

export const useSession = create<SessionState>()(
  persist(
    (): SessionState => ({ userId: null, activeRole: null, activeSiteId: "all", locale: "fr" }),
    {
      name: SESSION_KEY,
      storage: createJSONStorage(() => sessionStorage),
      skipHydration: true,
    },
  ),
);

let hydrated = false;

export function initSession(): void {
  if (hydrated) return;
  hydrated = true;
  const hasTabSession = sessionStorage.getItem(SESSION_KEY) !== null;
  void useSession.persist.rehydrate();
  if (!hasTabSession) {
    try {
      const last = JSON.parse(localStorage.getItem(LAST_SESSION_KEY) ?? "null") as Partial<SessionState> | null;
      useSession.setState({
        userId: last?.userId ?? null,
        activeRole: last?.activeRole ?? null,
        activeSiteId: last?.activeSiteId ?? "all",
        locale: last?.locale ?? initialLocale(),
      });
    } catch {
      useSession.setState({ locale: initialLocale() });
    }
  }
  useSession.subscribe((s) => {
    localStorage.setItem(LAST_SESSION_KEY, JSON.stringify(s));
    applyLocaleToDocument(s.locale);
  });
  applyLocaleToDocument(useSession.getState().locale);
}

export function applyLocaleToDocument(locale: Locale): void {
  const el = document.documentElement;
  el.lang = locale;
  el.dir = locale === "ar" ? "rtl" : "ltr";
}

export function setLocale(locale: Locale): void {
  useSession.setState({ locale });
}
