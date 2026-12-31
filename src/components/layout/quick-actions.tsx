"use client";

import { ChevronRight, Zap } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { useTranslations } from "use-intl";
import { Sheet } from "@/components/ui/sheet";
import { useActiveRole, useUser } from "@/data/auth";
import { useFlags } from "@/data/store";
import { quickActionsFor } from "@/features/nav/quick-actions";
import { cn } from "@/lib/utils";

export function QuickActionsSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const t = useTranslations("nav.quick");
  const user = useUser();
  const role = useActiveRole();
  const flags = useFlags();
  const actions = useMemo(() => quickActionsFor(user, role, flags), [user, role, flags]);
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      size="lg"
      title={
        <span className="flex items-center gap-2">
          <span className="flex size-8 items-center justify-center rounded-xl bg-gradient-to-br from-accent-400 to-accent-600 text-white shadow-sm">
            <Zap className="size-4 fill-current" />
          </span>
          {t("title")}
        </span>
      }
      description={t("subtitle")}
    >
      <ul className="grid grid-cols-2 gap-2.5 pb-2 sm:grid-cols-3">
        {actions.map((a, i) => {
          const Icon = a.icon;
          // Keys come from the curated list in quick-actions.ts; the message tree mirrors it.
          const label = t as unknown as (key: string) => string;
          return (
            <li key={a.key} className="animate-slide-up" style={{ animationDelay: `${i * 35}ms` }}>
              <Link
                href={a.href}
                onClick={() => onOpenChange(false)}
                className="group flex h-full flex-col gap-3 rounded-2xl bg-white p-3.5 ring-1 ring-ink-100 transition hover:-translate-y-0.5 hover:shadow-card hover:ring-brand-200 active:scale-[0.98]"
              >
                <span className="flex items-start justify-between">
                  <span className={cn("flex size-11 items-center justify-center rounded-2xl bg-gradient-to-br text-white shadow-sm", a.tone)}>
                    <Icon className="size-5" />
                  </span>
                  <ChevronRight className="size-4 text-ink-300 transition group-hover:text-brand-600 rtl:-scale-x-100" />
                </span>
                <span>
                  <span className="block text-sm font-semibold leading-tight text-ink-900">{label(`${a.key}.title`)}</span>
                  <span className="mt-0.5 line-clamp-2 block text-xs text-ink-500">{label(`${a.key}.desc`)}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </Sheet>
  );
}

/** Raised centre button of the mobile tab bar: bigger, gradient, overlaps the bar. */
export function QuickActionsFab({ onClick, open }: { onClick: () => void; open: boolean }) {
  const t = useTranslations("nav.quick");
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={t("open")}
      aria-expanded={open}
      className={cn(
        "relative -mt-7 flex size-16 items-center justify-center rounded-full bg-gradient-to-br from-accent-400 via-accent-500 to-accent-600 text-white shadow-[0_10px_24px_-6px_rgb(239_91_46/0.6)] ring-[5px] ring-white transition-transform active:scale-95",
      )}
    >
      {!open && <span aria-hidden className="pointer-events-none absolute inset-0 rounded-full animate-pulse-ring" />}
      <Zap className={cn("size-7 fill-current transition-transform duration-300", open && "rotate-12 scale-110")} />
    </button>
  );
}

/** Desktop variant in the top bar. */
export function QuickActionsButton({ onClick }: { onClick: () => void }) {
  const t = useTranslations("nav.quick");
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex h-10 items-center gap-2 rounded-full bg-gradient-to-br from-accent-400 to-accent-600 px-4 text-sm font-semibold text-white shadow-[0_8px_20px_-8px_rgb(239_91_46/0.7)] transition hover:brightness-105 active:scale-95"
    >
      <Zap className="size-4 fill-current" />
      {t("title")}
    </button>
  );
}
