"use client";

import { FlaskConical, Lock, ShieldAlert } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslations } from "use-intl";
import { CHART_COLORS } from "@/components/common/charts";
import { Popover, PopoverContent, PopoverTrigger, Avatar } from "@/components/ui/primitives";
import { useUser } from "@/data/auth";
import { can } from "@/domain/permissions";
import { mask } from "@/domain/rules/hr";
import type { Employee, Id, LeaveType } from "@/domain/types";
import { cyrb53 } from "@/lib/hash";
import { useL } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { fullName } from "./data";

export function employeeColor(id: Id): string {
  return CHART_COLORS[cyrb53(id) % CHART_COLORS.length] ?? "#189997";
}

export function EmployeeCell({ employee, sub, size = "sm", className }: { employee: Pick<Employee, "id" | "firstName" | "lastName" | "matricule">; sub?: ReactNode; size?: "xs" | "sm" | "md" | "lg"; className?: string }) {
  const name = fullName(employee);
  return (
    <span className={cn("flex min-w-0 items-center gap-2.5", className)}>
      <Avatar name={name} color={employeeColor(employee.id)} size={size} />
      <span className="min-w-0">
        <span className="block truncate font-medium text-ink-900">{name}</span>
        <span className="block truncate text-xs text-ink-500">
          <bdi dir="ltr" className="font-mono">{employee.matricule}</bdi>
          {sub && <> · {sub}</>}
        </span>
      </span>
    </span>
  );
}

/** "Règle à confirmer" marker (D-08) with the rule explanation in a popover. */
export function RuleBadge({ children }: { children?: ReactNode }) {
  const t = useTranslations("hr");
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800 ring-1 ring-inset ring-amber-200">
          <FlaskConical className="size-3" />
          {t("rules.toConfirm")}
        </button>
      </PopoverTrigger>
      <PopoverContent className="text-ink-600">{children ?? t("rules.toConfirmBody")}</PopoverContent>
    </Popover>
  );
}

export function useCanSensitive(siteId: Id | undefined): boolean {
  const user = useUser();
  return !!siteId && can(user, "employee.read_sensitive", siteId);
}

/** Sensitive value, masked unless the viewer holds `employee.read_sensitive`. */
export function Sensitive({ value, allowed, visible = 2, ltr }: { value: ReactNode; allowed: boolean; visible?: number; ltr?: boolean }) {
  const tc = useTranslations("common.labels");
  if (allowed) return ltr ? <bdi dir="ltr">{value}</bdi> : <>{value}</>;
  return (
    <span className="inline-flex items-center gap-1 text-ink-400" title={tc("sensitive")}>
      <Lock className="size-3" />
      <bdi dir="ltr" className="font-mono tracking-wider">{typeof value === "string" ? mask(value, visible) : "••••"}</bdi>
    </span>
  );
}

export function LeaveTypeChip({ type, className }: { type: LeaveType | undefined; className?: string }) {
  const l = useL();
  if (!type) return null;
  return (
    <span className={cn("inline-flex max-w-full items-center gap-1.5 truncate rounded-full bg-white px-2 py-0.5 text-xs font-medium text-ink-700 ring-1 ring-inset ring-ink-200", className)}>
      <span className="size-2 shrink-0 rounded-full" style={{ background: type.color }} />
      {l(type.label)}
    </span>
  );
}

/** RH-05 guardrail banner. */
export function GuardrailBanner({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("flex items-start gap-3 rounded-2xl bg-sky-50 px-4 py-3 text-sm text-sky-900 ring-1 ring-inset ring-sky-200", className)}>
      <ShieldAlert className="mt-0.5 size-4 shrink-0 text-sky-600" />
      <div>{children}</div>
    </div>
  );
}
