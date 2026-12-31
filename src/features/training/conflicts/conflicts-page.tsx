"use client";

import { CalendarRange, CheckCircle2, ShieldCheck, Wand2 } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmSheet, FilterChips } from "@/components/common/controls";
import { EmptyState, PageHeader } from "@/components/common/page";
import { Stat } from "@/components/common/kpi";
import { SiteChip } from "@/components/common/status";
import { commit } from "@/data/actions";
import { useUser } from "@/data/auth";
import { useDB } from "@/data/store";
import { can } from "@/domain/permissions";
import { isOverridden, type Conflict } from "@/domain/rules/conflicts";
import type { SessionSlot } from "@/domain/types";
import { useFmt, useL, useTranslations } from "@/lib/i18n";
import { markOverridden } from "../shared/actions";
import { ConflictCard, useConflicts, useConflictText } from "../shared/conflicts";
import { href, personName } from "../shared/lib";
import { SlotEditSheet } from "../shared/slot-sheets";

type Filter = "all" | "error" | "warning" | "confirmed";

export function ConflictsPage() {
  const t = useTranslations("training");
  const db = useDB();
  const { list, errors, warnings } = useConflicts();
  const [filter, setFilter] = useState<Filter>("all");
  const confirmedCount = list.filter((c) => isOverridden(c, db.slots)).length;
  const rows = useMemo(
    () =>
      list.filter((c) => {
        const over = isOverridden(c, db.slots);
        if (filter === "error") return c.severity === "error";
        if (filter === "warning") return c.severity === "warning" && !over;
        if (filter === "confirmed") return over;
        return true;
      }),
    [list, filter, db.slots],
  );

  return (
    <>
      <PageHeader
        title={t("conflicts.title")}
        subtitle={t("conflicts.subtitle")}
        actions={
          <Button asChild variant="secondary">
            <Link href="/training/planning/">
              <CalendarRange />
              {t("nav.planning")}
            </Link>
          </Button>
        }
      />
      <div className="mb-5 grid grid-cols-3 gap-2.5 sm:gap-4">
        <Stat label={t("conflicts.errors")} value={<span className="text-rose-600">{errors}</span>} />
        <Stat label={t("conflicts.warnings")} value={<span className="text-amber-600">{warnings}</span>} />
        <Stat label={t("conflicts.confirmedCount")} value={confirmedCount} />
      </div>
      <FilterChips<Filter>
        className="mb-4"
        value={filter}
        onChange={setFilter}
        options={[
          { value: "all", label: t("conflicts.filter.all"), count: list.length },
          { value: "error", label: t("conflicts.filter.error"), count: errors },
          { value: "warning", label: t("conflicts.filter.warning"), count: warnings },
          { value: "confirmed", label: t("conflicts.filter.confirmed"), count: confirmedCount },
        ]}
      />
      {rows.length === 0 ? (
        <EmptyState icon={<ShieldCheck />} title={t("conflicts.emptyTitle")} body={t("conflicts.emptyBody")} />
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {rows.map((c) => (
            <ConflictRow key={c.key} conflict={c} />
          ))}
        </div>
      )}
    </>
  );
}

function ConflictRow({ conflict }: { conflict: Conflict }) {
  const t = useTranslations("training");
  const db = useDB();
  const user = useUser();
  const f = useFmt();
  const l = useL();
  const text = useConflictText();
  const [editing, setEditing] = useState<{ slot: SessionSlot; useSuggestion: boolean } | null>(null);
  const [confirming, setConfirming] = useState(false);
  const slots = conflict.slotIds.map((id) => db.slots[id]).filter((s): s is SessionSlot => !!s);
  const overridden = isOverridden(conflict, db.slots);
  const target = conflict.suggestion ? db.slots[conflict.suggestion.slotId] : slots[slots.length - 1];
  const canManage = !!target && can(user, "slot.manage", target.siteId);
  const shown = slots.slice(0, 4);

  return (
    <>
      <ConflictCard
        conflict={conflict}
        overridden={overridden}
        extra={
          <ul className="mt-3 flex flex-col gap-1.5">
            {shown.map((s) => {
              const session = db.sessions[s.sessionId];
              const course = session ? db.courses[session.courseId] : undefined;
              return (
                <li key={s.id}>
                  <Link href={href.session(s.sessionId, "slots")} className="flex min-h-11 flex-wrap items-center gap-x-2 gap-y-1 rounded-xl bg-ink-50 px-3 py-2 text-xs text-ink-700 hover:bg-brand-50">
                    <span className="font-mono font-semibold text-ink-900" dir="ltr">
                      {course?.code}
                    </span>
                    <bdi className="tabular">
                      {f.dateShort(s.date)} · {s.start}–{s.end}
                    </bdi>
                    <SiteChip siteId={s.siteId} compact />
                    <span className="text-ink-500">{personName(db.trainers[s.trainerId])}</span>
                    {s.roomId && <span className="text-ink-500">· {l(db.rooms[s.roomId]?.name)}</span>}
                  </Link>
                </li>
              );
            })}
            {slots.length > shown.length && <li className="text-xs text-ink-500">{t("conflicts.moreSlots", { n: slots.length - shown.length })}</li>}
          </ul>
        }
        actions={
          canManage && target ? (
            <>
              {conflict.severity === "warning" && !overridden && (
                <Button size="sm" variant="secondary" onClick={() => setConfirming(true)}>
                  <CheckCircle2 />
                  {t("conflicts.confirm")}
                </Button>
              )}
              {conflict.suggestion && (
                <Button size="sm" variant="soft" onClick={() => setEditing({ slot: target, useSuggestion: true })}>
                  <Wand2 />
                  {t("conflicts.applySuggestion")}
                </Button>
              )}
              <Button size="sm" onClick={() => setEditing({ slot: target, useSuggestion: false })}>
                {t("conflicts.resolve")}
              </Button>
            </>
          ) : undefined
        }
      />
      {editing && (
        <SlotEditSheet
          key={`${editing.slot.id}-${editing.useSuggestion}`}
          slot={editing.slot}
          open
          onOpenChange={(o) => !o && setEditing(null)}
          initial={editing.useSuggestion && conflict.suggestion ? { date: conflict.suggestion.date, start: conflict.suggestion.start, end: conflict.suggestion.end } : undefined}
        />
      )}
      <ConfirmSheet
        open={confirming}
        onOpenChange={setConfirming}
        title={t("conflicts.confirmTitle")}
        description={text.detail(conflict)}
        requireReason
        onConfirm={(reason) => {
          if (!target) return;
          const res = commit(
            user,
            { perm: "slot.manage", action: "slot.conflict_override", entityType: "slot", entityId: target.id, siteId: target.siteId, reason: `${text.detail(conflict)} — ${reason}`, meta: { rule: conflict.rule, key: conflict.key } },
            (d) => markOverridden(d, conflict.slotIds, conflict.key),
          );
          if (res.ok) toast.success(t("conflicts.confirmed"));
        }}
      />
    </>
  );
}
