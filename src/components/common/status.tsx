"use client";

import { Badge, type Tone } from "@/components/ui/badge";
import type { Messages } from "@/messages";
import { useEnum, useL } from "@/lib/i18n";
import { useCollection } from "@/data/store";
import type { Id } from "@/domain/types";
import { cn } from "@/lib/utils";

type EnumGroup = keyof Messages["enums"];

/** Status → tone, shared so every screen colours a status the same way. */
const TONES: Partial<Record<EnumGroup, Record<string, Tone>>> = {
  sessionStatus: { draft: "neutral", planned: "info", open: "brand", full: "violet", ongoing: "accent", completed: "success", closed: "neutral", cancelled: "danger" },
  slotStatus: { scheduled: "info", in_progress: "accent", done: "success", cancelled: "danger" },
  enrollmentStatus: { pending: "warning", validated: "brand", waitlisted: "violet", cancelled: "neutral", in_progress: "accent", completed: "success", failed: "danger", no_show: "danger" },
  attendanceStatus: { present: "success", late: "warning", absent: "danger", excused: "info" },
  leaveStatus: { draft: "neutral", submitted: "warning", manager_approved: "info", approved: "success", rejected: "danger", cancelled: "neutral" },
  payrollStatus: { open: "warning", site_checked: "info", hr_validated: "brand", sent_to_payroll: "violet", archived: "neutral" },
  payrollLineStatus: { draft: "neutral", checked: "info", validated: "success" },
  timeStatus: { ok: "success", anomaly: "danger", corrected: "info", justified: "violet" },
  b2bStatus: { new: "accent", qualifying: "warning", proposal_sent: "info", accepted: "brand", scheduled: "brand", in_delivery: "violet", delivered: "success", closed: "neutral", lost: "danger" },
  courseStatus: { draft: "neutral", published: "success", archived: "neutral" },
  siteStatus: { active: "success", inactive: "neutral" },
  employeeStatus: { active: "success", on_leave: "info", suspended: "warning", left: "neutral" },
  certificateStatus: { issued: "success", revoked: "danger" },
  correctionStatus: { pending: "warning", approved: "success", rejected: "danger" },
  approvalDecision: { pending: "warning", approved: "success", rejected: "danger" },
  severity: { info: "info", warning: "warning", critical: "danger" },
  modality: { presentiel: "brand", distanciel: "violet", hybride: "info" },
  anomaly: { missing_in: "danger", missing_out: "danger", late: "warning", early_leave: "warning", overtime: "info", unexpected_presence: "violet", absent_unjustified: "danger" },
};

export function statusTone(group: EnumGroup, value: string): Tone {
  return TONES[group]?.[value] ?? "neutral";
}

export function StatusBadge({ group, value, className, size }: { group: EnumGroup; value: string; className?: string; size?: "sm" | "md" }) {
  const te = useEnum();
  return (
    <Badge tone={statusTone(group, value)} dot size={size} className={className}>
      {te(group, value)}
    </Badge>
  );
}

/** Coloured site chip: code + name; inactive sites are dimmed. */
export function SiteChip({ siteId, compact, className }: { siteId: Id | null | undefined; compact?: boolean; className?: string }) {
  const sites = useCollection("sites");
  const l = useL();
  const site = siteId ? sites[siteId] : undefined;
  if (!site) return null;
  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center gap-1.5 truncate rounded-full bg-white px-2 py-0.5 text-xs font-medium text-ink-700 ring-1 ring-inset ring-ink-200",
        site.status === "inactive" && "opacity-60",
        className,
      )}
    >
      <span className="size-2 shrink-0 rounded-full" style={{ background: site.color }} />
      {compact ? site.code : l(site.name)}
    </span>
  );
}
