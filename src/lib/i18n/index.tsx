"use client";

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { IntlProvider, useFormatter, useLocale, useTranslations } from "use-intl";
import { useSession } from "@/data/session";
import type { HHmm, ISODate, ISODateTime, Locale, LocalizedText, MessageRef } from "@/domain/types";
import { frMessages, loadMessages, type Messages } from "@/messages";
import { TZ } from "@/lib/dates";
import { now } from "@/lib/clock";

declare module "use-intl" {
  interface AppConfig {
    Messages: Messages;
    Locale: Locale;
  }
}

export const LOCALES: { code: Locale; label: string; dir: "ltr" | "rtl" }[] = [
  { code: "fr", label: "Français", dir: "ltr" },
  { code: "en", label: "English", dir: "ltr" },
  { code: "ar", label: "العربية", dir: "rtl" },
];

/** Intl locale per UI language. Arabic uses Western digits as in Tunisia. */
export function intlLocaleOf(locale: Locale): string {
  return locale === "ar" ? "ar-TN-u-nu-latn" : locale === "en" ? "en-GB" : "fr-FR";
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const locale = useSession((s) => s.locale);
  const [loaded, setLoaded] = useState<{ locale: Locale; messages: Messages }>({ locale: "fr", messages: frMessages });

  useEffect(() => {
    let cancelled = false;
    void loadMessages(locale).then((messages) => {
      if (!cancelled) setLoaded({ locale, messages });
    });
    return () => {
      cancelled = true;
    };
  }, [locale]);

  return (
    <IntlProvider
      locale={loaded.locale}
      messages={loaded.messages}
      timeZone={TZ}
      onError={(err) => {
        if (process.env.NODE_ENV !== "production") console.warn(err.message);
      }}
      getMessageFallback={({ namespace, key }) => `⟦${namespace ? `${namespace}.` : ""}${key}⟧`}
    >
      {children}
    </IntlProvider>
  );
}

/** Resolve a LocalizedText in the active language, falling back to French. */
export function useL(): (text: LocalizedText | undefined | null) => string {
  const locale = useLocale();
  return useCallback((text) => (text ? (text[locale] ?? text.fr) : ""), [locale]);
}

export function hasTranslation(text: LocalizedText | undefined, locale: Locale): boolean {
  return !!text && (locale === "fr" || !!text[locale]);
}

/** Render a stored MessageRef (notifications, insights) in the viewer's language. */
export function useMessageRef(): (ref: MessageRef) => string {
  const t = useTranslations();
  const locale = useLocale();
  return useCallback(
    (ref: MessageRef) => {
      // Keys are data-driven (stored in the DB), so they cannot be statically typed.
      const dynamicT = t as unknown as (key: string, params?: Record<string, string | number>) => string;
      const params = ref.params
        ? Object.fromEntries(Object.entries(ref.params).map(([k, v]) => [k, typeof v === "object" ? (v[locale] ?? v.fr) : v]))
        : undefined;
      return dynamicT(ref.key, params);
    },
    [t, locale],
  );
}

/** Enum label: `te("sessionStatus", s.status)`. */
export function useEnum(): (group: keyof Messages["enums"], value: string) => string {
  const t = useTranslations("enums");
  return useCallback(
    (group, value) => {
      // Enum values come from typed unions; the message tree mirrors them (checked by tsc on JSON shape).
      const dynamicT = t as unknown as (key: string) => string;
      return dynamicT(`${group}.${value}`);
    },
    [t],
  );
}

function asDate(v: ISODate | ISODateTime | number | Date): Date {
  if (v instanceof Date) return v;
  if (typeof v === "number") return new Date(v);
  return v.length === 10 ? new Date(`${v}T12:00:00+01:00`) : new Date(v);
}

export interface Formatters {
  date(v: ISODate | ISODateTime | number | Date): string;
  dateShort(v: ISODate | ISODateTime | number | Date): string;
  dateLong(v: ISODate | ISODateTime | number | Date): string;
  weekdayShort(v: ISODate | number | Date): string;
  monthYear(v: ISODate | string | number | Date): string;
  monthShort(v: ISODate | string | number | Date): string;
  time(v: HHmm | ISODateTime | number | Date): string;
  dateTime(v: ISODateTime | number | Date): string;
  relative(v: ISODateTime | number | Date): string;
  number(n: number, digits?: number): string;
  pct(ratio: number | null | undefined, digits?: number): string;
  tnd(millimes: number): string;
  hours(h: number): string;
}

export function useFmt(): Formatters {
  const format = useFormatter();
  const locale = useLocale();
  return useMemo<Formatters>(() => {
    const intl = intlLocaleOf(locale);
    return {
      date: (v) => format.dateTime(asDate(v), { day: "2-digit", month: "2-digit", year: "numeric" }),
      dateShort: (v) => format.dateTime(asDate(v), { day: "numeric", month: "short" }),
      dateLong: (v) => format.dateTime(asDate(v), { weekday: "long", day: "numeric", month: "long", year: "numeric" }),
      weekdayShort: (v) => format.dateTime(asDate(v), { weekday: "short" }),
      monthYear: (v) => format.dateTime(asDate(typeof v === "string" && v.length === 7 ? `${v}-15` : v), { month: "long", year: "numeric" }),
      monthShort: (v) => format.dateTime(asDate(typeof v === "string" && v.length === 7 ? `${v}-15` : v), { month: "short" }),
      time: (v) => (typeof v === "string" && v.length === 5 ? v : format.dateTime(asDate(v), { hour: "2-digit", minute: "2-digit", hour12: false })),
      dateTime: (v) => format.dateTime(asDate(v), { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }),
      relative: (v) => format.relativeTime(asDate(v), now()),
      number: (n, digits = 0) => new Intl.NumberFormat(intl, { maximumFractionDigits: digits }).format(n),
      pct: (r, digits = 0) => (r == null ? "—" : new Intl.NumberFormat(intl, { style: "percent", maximumFractionDigits: digits }).format(r)),
      tnd: (m) => new Intl.NumberFormat(intl, { style: "currency", currency: "TND", maximumFractionDigits: 0 }).format(m / 1000),
      hours: (h) => new Intl.NumberFormat(intl, { style: "unit", unit: "hour", unitDisplay: "narrow", maximumFractionDigits: 1 }).format(h),
    };
  }, [format, locale]);
}

export { useLocale, useTranslations };
