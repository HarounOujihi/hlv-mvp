"use client";

import { ArrowLeft, Inbox, SearchX, ShieldAlert } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { useTranslations } from "use-intl";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface PageHeaderProps {
  title: ReactNode;
  subtitle?: ReactNode;
  /** Small label above the title (e.g. entity type or code). */
  eyebrow?: ReactNode;
  backHref?: string;
  actions?: ReactNode;
  /** Extra content under the title row (chips, stats, tabs). */
  children?: ReactNode;
  className?: string;
}

/** Page title block. On mobile, actions wrap below the title; back link sits above it. */
export function PageHeader({ title, subtitle, eyebrow, backHref, actions, children, className }: PageHeaderProps) {
  const t = useTranslations("common.actions");
  return (
    <header className={cn("mb-5 sm:mb-6", className)}>
      {backHref && (
        <Link href={backHref} className="mb-2 inline-flex items-center gap-1.5 text-sm font-medium text-ink-500 hover:text-brand-700">
          <ArrowLeft className="size-4 rtl:-scale-x-100" />
          {t("back")}
        </Link>
      )}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          {eyebrow && <div className="mb-1 text-xs font-semibold uppercase tracking-wider text-brand-700">{eyebrow}</div>}
          <h1 className="text-2xl font-bold tracking-tight text-ink-900 sm:text-[1.75rem]">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-ink-500 sm:text-base">{subtitle}</p>}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {children && <div className="mt-4">{children}</div>}
    </header>
  );
}

export function Section({ title, description, actions, children, className }: { title?: ReactNode; description?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("mb-6", className)}>
      {(title || actions) && (
        <div className="mb-3 flex items-end justify-between gap-3">
          <div>
            {title && <h2 className="text-base font-semibold text-ink-900">{title}</h2>}
            {description && <p className="text-sm text-ink-500">{description}</p>}
          </div>
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

export function EmptyState({ icon, title, body, action, className }: { icon?: ReactNode; title: ReactNode; body?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center justify-center rounded-2xl border border-dashed border-ink-200 bg-white/60 px-6 py-12 text-center", className)}>
      <div className="mb-3 flex size-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 [&_svg]:size-6">{icon ?? <Inbox />}</div>
      <p className="font-semibold text-ink-800">{title}</p>
      {body && <p className="mt-1 max-w-sm text-sm text-ink-500">{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function NoResults() {
  const t = useTranslations("common.states");
  return <EmptyState icon={<SearchX />} title={t("noResults")} body={t("noResultsHint")} />;
}

export function ForbiddenState() {
  const t = useTranslations("common.states");
  const tn = useTranslations("nav");
  return (
    <div data-testid="forbidden" className="mx-auto flex max-w-md flex-col items-center py-16 text-center">
      <div className="mb-4 flex size-16 items-center justify-center rounded-3xl bg-rose-50 text-rose-600">
        <ShieldAlert className="size-8" />
      </div>
      <h1 className="text-xl font-bold text-ink-900">{t("forbiddenTitle")}</h1>
      <p className="mt-2 text-sm text-ink-500">{t("forbiddenBody")}</p>
      <div className="mt-6 flex gap-2">
        <Button asChild variant="secondary">
          <Link href="/me/access/">{tn("items.myAccess")}</Link>
        </Button>
        <Button asChild>
          <Link href="/home/">{tn("home")}</Link>
        </Button>
      </div>
    </div>
  );
}

export function NotFoundState({ backHref }: { backHref?: string }) {
  const t = useTranslations("common");
  return (
    <EmptyState
      icon={<SearchX />}
      title={t("states.notFoundTitle")}
      body={t("states.notFoundBody")}
      action={
        backHref ? (
          <Button asChild variant="secondary">
            <Link href={backHref}>{t("actions.back")}</Link>
          </Button>
        ) : undefined
      }
    />
  );
}

/** Label/value pair for detail pages. */
export function InfoRow({ label, children, className }: { label: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cn("flex items-start justify-between gap-4 py-2.5 text-sm", className)}>
      <dt className="shrink-0 text-ink-500">{label}</dt>
      <dd className="min-w-0 text-end font-medium text-ink-900">{children}</dd>
    </div>
  );
}

export function InfoList({ children, className }: { children: ReactNode; className?: string }) {
  return <dl className={cn("divide-y divide-ink-100", className)}>{children}</dl>;
}
