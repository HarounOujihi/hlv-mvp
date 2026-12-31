"use client";

import { Check, Search, X } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { useLocale, useTranslations } from "use-intl";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import type { Locale, LocalizedText } from "@/domain/types";
import { cn } from "@/lib/utils";

// ───────────── Search ─────────────
export function SearchInput({ value, onChange, placeholder, className }: { value: string; onChange: (v: string) => void; placeholder?: string; className?: string }) {
  const t = useTranslations("common.actions");
  return (
    <div className={cn("relative", className)}>
      <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-ink-400" />
      <Input type="search" dir="auto" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder ?? t("search")} className="ps-9 pe-9" />
      {value && (
        <button type="button" onClick={() => onChange("")} className="absolute end-2 top-1/2 -translate-y-1/2 rounded-full p-1 text-ink-400 hover:bg-ink-100" aria-label="clear">
          <X className="size-4" />
        </button>
      )}
    </div>
  );
}

// ───────────── Filter chips (horizontal scroll on mobile) ─────────────
export interface ChipOption<T extends string> {
  value: T;
  label: ReactNode;
  count?: number;
}

export function FilterChips<T extends string>({ value, onChange, options, className }: { value: T; onChange: (v: T) => void; options: ChipOption<T>[]; className?: string }) {
  return (
    <div className={cn("scrollbar-none -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0", className)}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            onClick={() => onChange(o.value)}
            className={cn(
              "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium transition-all",
              active ? "bg-ink-900 text-white shadow-sm" : "bg-white text-ink-600 ring-1 ring-inset ring-ink-200 hover:bg-ink-50",
            )}
          >
            {o.label}
            {o.count != null && <span className={cn("rounded-full px-1.5 text-xs tabular", active ? "bg-white/20" : "bg-ink-100 text-ink-500")}>{o.count}</span>}
          </button>
        );
      })}
    </div>
  );
}

// ───────────── Toolbar: search + filters row ─────────────
export function Toolbar({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("mb-4 flex flex-col gap-3 sm:flex-row sm:items-center", className)}>{children}</div>;
}

// ───────────── Confirm with (optional) mandatory reason ─────────────
export interface ConfirmSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  confirmLabel?: ReactNode;
  tone?: "primary" | "danger";
  requireReason?: boolean;
  onConfirm: (reason: string) => void;
  children?: ReactNode;
}

export function ConfirmSheet({ open, onOpenChange, title, description, confirmLabel, tone = "primary", requireReason, onConfirm, children }: ConfirmSheetProps) {
  const t = useTranslations("common");
  const [reason, setReason] = useState("");
  const [touched, setTouched] = useState(false);
  const invalid = !!requireReason && reason.trim().length < 5;
  const close = (o: boolean) => {
    if (!o) {
      setReason("");
      setTouched(false);
    }
    onOpenChange(o);
  };
  return (
    <Sheet
      open={open}
      onOpenChange={close}
      title={title}
      description={description}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={() => close(false)}>
            {t("actions.cancel")}
          </Button>
          <Button
            variant={tone === "danger" ? "danger" : "primary"}
            onClick={() => {
              setTouched(true);
              if (invalid) return;
              onConfirm(reason.trim());
              close(false);
            }}
          >
            {confirmLabel ?? t("actions.confirm")}
          </Button>
        </>
      }
    >
      {children}
      {requireReason && (
        <Field label={t("labels.reasonRequired")} required error={touched && invalid ? t("reasonTooShort") : undefined} className="mt-2">
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t("labels.reasonPlaceholder")} aria-invalid={touched && invalid} autoFocus />
        </Field>
      )}
    </Sheet>
  );
}

// ───────────── Stepper (mobile-friendly multi-step header) ─────────────
export function Stepper({ steps, current, className }: { steps: ReactNode[]; current: number; className?: string }) {
  return (
    <ol className={cn("flex items-center gap-2", className)}>
      {steps.map((label, i) => (
        <li key={i} className="flex min-w-0 flex-1 items-center gap-2">
          <span
            className={cn(
              "flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold transition-colors",
              i < current ? "bg-brand-600 text-white" : i === current ? "bg-brand-100 text-brand-700 ring-2 ring-brand-500" : "bg-ink-100 text-ink-400",
            )}
          >
            {i < current ? <Check className="size-4" /> : i + 1}
          </span>
          <span className={cn("hidden truncate text-sm font-medium md:block", i === current ? "text-ink-900" : "text-ink-400")}>{label}</span>
          {i < steps.length - 1 && <span className={cn("h-0.5 flex-1 rounded-full", i < current ? "bg-brand-500" : "bg-ink-200")} />}
        </li>
      ))}
    </ol>
  );
}

// ───────────── Timeline (status history / audit) ─────────────
export interface TimelineItem {
  id: string;
  title: ReactNode;
  meta?: ReactNode;
  body?: ReactNode;
  tone?: "brand" | "success" | "danger" | "warning" | "neutral";
  icon?: ReactNode;
}

export function Timeline({ items, className }: { items: TimelineItem[]; className?: string }) {
  const tones = { brand: "bg-brand-500", success: "bg-emerald-500", danger: "bg-rose-500", warning: "bg-amber-500", neutral: "bg-ink-300" };
  return (
    <ol className={cn("relative", className)}>
      {items.map((it, i) => (
        <li key={it.id} className="relative flex gap-3 pb-5 last:pb-0">
          {i < items.length - 1 && <span className="absolute start-[7px] top-5 h-[calc(100%-12px)] w-0.5 bg-ink-100" />}
          <span className={cn("mt-1.5 size-4 shrink-0 rounded-full ring-4 ring-white", tones[it.tone ?? "neutral"])} />
          <div className="min-w-0 flex-1">
            <div className="text-sm font-medium text-ink-900">{it.title}</div>
            {it.meta && <div className="text-xs text-ink-500">{it.meta}</div>}
            {it.body && <div className="mt-1.5 text-sm text-ink-600">{it.body}</div>}
          </div>
        </li>
      ))}
    </ol>
  );
}

// ───────────── Localized text input (FR required, EN/AR optional) ─────────────
export function LocalizedTextInput({ value, onChange, multiline, label, required }: { value: LocalizedText; onChange: (v: LocalizedText) => void; multiline?: boolean; label: ReactNode; required?: boolean }) {
  const uiLocale = useLocale();
  const id = useId();
  const [tab, setTab] = useState<Locale>(uiLocale);
  const langs: { code: Locale; label: string }[] = [
    { code: "fr", label: "FR" },
    { code: "en", label: "EN" },
    { code: "ar", label: "ع" },
  ];
  const current = value[tab] ?? "";
  const set = (v: string) => onChange({ ...value, [tab]: tab === "fr" ? v : v || undefined });
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between">
        <label htmlFor={id} className="text-sm font-medium text-ink-700">
          {label}
          {required && <span className="ms-0.5 text-accent-600">*</span>}
        </label>
        <div className="inline-flex rounded-lg bg-ink-100 p-0.5">
          {langs.map((l) => (
            <button
              key={l.code}
              type="button"
              onClick={() => setTab(l.code)}
              className={cn("relative h-6 min-w-8 rounded-md px-2 text-xs font-semibold", tab === l.code ? "bg-white text-ink-900 shadow-soft" : "text-ink-500")}
            >
              {l.label}
              {l.code !== "fr" && !value[l.code] && <span className="absolute -end-0.5 -top-0.5 size-1.5 rounded-full bg-amber-400" />}
            </button>
          ))}
        </div>
      </div>
      {multiline ? (
        <Textarea id={id} dir={tab === "ar" ? "rtl" : "ltr"} lang={tab} value={current} onChange={(e) => set(e.target.value)} />
      ) : (
        <Input id={id} dir={tab === "ar" ? "rtl" : "ltr"} lang={tab} value={current} onChange={(e) => set(e.target.value)} />
      )}
    </div>
  );
}
