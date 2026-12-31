"use client";

import { Direction } from "radix-ui";
import { useEffect, type ReactNode } from "react";
import { Toaster } from "sonner";
import { initSession, useSession } from "@/data/session";
import { initDB, installCrossTabSync, useDBReady } from "@/data/store";
import { I18nProvider } from "@/lib/i18n";
import { Splash } from "./splash";

// Client bootstrap at module load (browser only): the per-tab session hydrates synchronously
// before the first render; the shared DB hydrates/seeds asynchronously (splash until ready).
if (typeof window !== "undefined") {
  initSession();
  void initDB();
}

/** Providers: shared DB gate, cross-tab sync, i18n, RTL direction for Radix, toasts. */
export function Providers({ children }: { children: ReactNode }) {
  const ready = useDBReady();
  const locale = useSession((s) => s.locale);

  useEffect(() => installCrossTabSync(), []);

  const dir = locale === "ar" ? "rtl" : "ltr";
  return (
    <Direction.Provider dir={dir}>
      <I18nProvider>
        {ready ? children : <Splash />}
        <Toaster position="top-center" dir={dir} richColors closeButton toastOptions={{ className: "!rounded-2xl" }} />
      </I18nProvider>
    </Direction.Provider>
  );
}
