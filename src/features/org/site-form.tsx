"use client";

import { Check, X } from "lucide-react";
import { useState } from "react";
import { useTranslations } from "use-intl";
import { LocalizedTextInput } from "@/components/common/controls";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/input";
import { useCollection } from "@/data/store";
import type { Activity, ISODate, LocalizedText, Site } from "@/domain/types";
import { useEnum, useFmt, useL } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { ACTIVITIES, SITE_COLORS } from "./shared";

export interface SiteDraft {
  code: string;
  name: LocalizedText;
  city: LocalizedText;
  address: string;
  phone: string;
  color: string;
  openedAt: ISODate;
  activities: Activity[];
  settings: Site["settings"];
}

export function draftOf(s: Site): SiteDraft {
  return { code: s.code, name: s.name, city: s.city, address: s.address, phone: s.phone, color: s.color, openedAt: s.openedAt, activities: s.activities, settings: s.settings };
}

export type SiteErrors = Partial<Record<"code" | "name" | "city" | "activities" | "capacity" | "grace", string>>;

export function IdentityFields({ draft, onChange, errors, codeLocked }: { draft: SiteDraft; onChange: (d: SiteDraft) => void; errors: SiteErrors; codeLocked?: boolean }) {
  const t = useTranslations("org.siteForm");
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <LocalizedTextInput label={t("name")} required value={draft.name} onChange={(name) => onChange({ ...draft, name })} />
        {errors.name && <p className="mt-1 text-xs font-medium text-rose-600">{errors.name}</p>}
      </div>
      <Field label={t("code")} htmlFor="site-code" required hint={t("codeHint")} error={errors.code}>
        <Input
          id="site-code"
          dir="ltr"
          value={draft.code}
          maxLength={3}
          disabled={codeLocked}
          aria-invalid={!!errors.code}
          className="font-mono uppercase tracking-widest"
          onChange={(e) => onChange({ ...draft, code: e.target.value.toUpperCase().replace(/[^A-Z]/g, "") })}
        />
      </Field>
      <Field label={t("openedAt")} htmlFor="site-opened">
        <Input id="site-opened" type="date" dir="ltr" value={draft.openedAt} onChange={(e) => onChange({ ...draft, openedAt: e.target.value })} />
      </Field>
      <div className="sm:col-span-2">
        <LocalizedTextInput label={t("city")} required value={draft.city} onChange={(city) => onChange({ ...draft, city })} />
        {errors.city && <p className="mt-1 text-xs font-medium text-rose-600">{errors.city}</p>}
      </div>
      <Field label={t("address")} htmlFor="site-address" className="sm:col-span-2">
        <Input id="site-address" dir="auto" value={draft.address} onChange={(e) => onChange({ ...draft, address: e.target.value })} />
      </Field>
      <Field label={t("phone")} htmlFor="site-phone">
        <Input id="site-phone" type="tel" dir="ltr" value={draft.phone} onChange={(e) => onChange({ ...draft, phone: e.target.value })} />
      </Field>
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-ink-700">{t("color")}</span>
        <div className="flex flex-wrap gap-2">
          {SITE_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              aria-label={c}
              aria-pressed={draft.color === c}
              onClick={() => onChange({ ...draft, color: c })}
              className={cn("flex size-9 items-center justify-center rounded-full ring-offset-2 transition", draft.color === c && "ring-2 ring-ink-900")}
              style={{ background: c }}
            >
              {draft.color === c && <Check className="size-4 text-white" />}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function ActivityPicker({ value, onChange, error }: { value: Activity[]; onChange: (v: Activity[]) => void; error?: string }) {
  const te = useEnum();
  const t = useTranslations("org.siteForm");
  return (
    <div>
      <div className="grid gap-2 sm:grid-cols-2">
        {ACTIVITIES.map((a) => {
          const on = value.includes(a);
          return (
            <button
              key={a}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(on ? value.filter((x) => x !== a) : [...value, a])}
              className={cn(
                "flex min-h-14 items-center gap-3 rounded-2xl p-3 text-start ring-1 transition",
                on ? "bg-brand-50 ring-2 ring-brand-500" : "bg-white ring-ink-200 hover:bg-ink-50",
              )}
            >
              <span className={cn("flex size-6 shrink-0 items-center justify-center rounded-lg", on ? "bg-brand-600 text-white" : "bg-ink-100")}>{on && <Check className="size-4" />}</span>
              <span className="min-w-0">
                <span className="block font-medium text-ink-900">{te("activity", a)}</span>
                <span className="block text-xs text-ink-500">{t(`activityHint.${a}`)}</span>
              </span>
            </button>
          );
        })}
      </div>
      {error && <p className="mt-2 text-xs font-medium text-rose-600">{error}</p>}
    </div>
  );
}

export function SettingsFields({ value, onChange, errors }: { value: Site["settings"]; onChange: (v: Site["settings"]) => void; errors: SiteErrors }) {
  const t = useTranslations("org.siteForm");
  const l = useL();
  const f = useFmt();
  const schedules = useCollection("workSchedules");
  const [holiday, setHoliday] = useState("");
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label={t("schedule")} htmlFor="site-ws" className="sm:col-span-2">
        <Select id="site-ws" value={value.workScheduleId} onChange={(e) => onChange({ ...value, workScheduleId: e.target.value })}>
          {Object.values(schedules).map((ws) => (
            <option key={ws.id} value={ws.id}>
              {l(ws.name)} · {f.hours(ws.weeklyHours)}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={t("capacity")} htmlFor="site-cap" error={errors.capacity} hint={t("capacityHint")}>
        <Input id="site-cap" type="number" inputMode="numeric" min={1} max={200} dir="ltr" value={value.defaultSessionCapacity} onChange={(e) => onChange({ ...value, defaultSessionCapacity: Number(e.target.value) })} />
      </Field>
      <Field label={t("grace")} htmlFor="site-grace" error={errors.grace} hint={t("graceHint")}>
        <Input id="site-grace" type="number" inputMode="numeric" min={0} max={60} dir="ltr" value={value.attendanceGraceMinutes} onChange={(e) => onChange({ ...value, attendanceGraceMinutes: Number(e.target.value) })} />
      </Field>
      <div className="flex flex-col gap-1.5 sm:col-span-2">
        <span className="text-sm font-medium text-ink-700">{t("holidays")}</span>
        <div className="flex gap-2">
          <Input type="date" dir="ltr" value={holiday} onChange={(e) => setHoliday(e.target.value)} aria-label={t("holidays")} />
          <Button
            variant="secondary"
            disabled={!holiday || value.localHolidays.includes(holiday)}
            onClick={() => {
              onChange({ ...value, localHolidays: [...value.localHolidays, holiday].sort() });
              setHoliday("");
            }}
          >
            {t("addHoliday")}
          </Button>
        </div>
        {value.localHolidays.length === 0 ? (
          <p className="text-xs text-ink-500">{t("noHolidays")}</p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {value.localHolidays.map((d) => (
              <span key={d} className="inline-flex items-center gap-1 rounded-full bg-amber-50 py-1 pe-1 ps-2.5 text-xs font-medium text-amber-800 ring-1 ring-amber-200">
                {f.date(d)}
                <button type="button" className="rounded-full p-0.5 hover:bg-amber-100" aria-label={t("removeHoliday")} onClick={() => onChange({ ...value, localHolidays: value.localHolidays.filter((x) => x !== d) })}>
                  <X className="size-3" />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/** Validation shared by the wizard and the edit sheet. Returns translated messages. */
export function useSiteValidation() {
  const t = useTranslations("org.siteForm");
  return (d: SiteDraft, codeError: "format" | "taken" | null): SiteErrors => {
    const e: SiteErrors = {};
    if (codeError) e.code = t(codeError === "format" ? "codeFormat" : "codeTaken");
    if (!d.name.fr.trim()) e.name = t("nameRequired");
    if (!d.city.fr.trim()) e.city = t("cityRequired");
    if (d.activities.length === 0) e.activities = t("activitiesRequired");
    if (!(d.settings.defaultSessionCapacity >= 1 && d.settings.defaultSessionCapacity <= 200)) e.capacity = t("capacityRange");
    if (!(d.settings.attendanceGraceMinutes >= 0 && d.settings.attendanceGraceMinutes <= 60)) e.grace = t("graceRange");
    return e;
  };
}
