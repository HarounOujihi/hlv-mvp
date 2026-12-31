"use client";

import { AlertOctagon, ArrowRight, CheckCircle2, Lightbulb, TriangleAlert } from "lucide-react";
import { useCallback, useMemo, type ReactNode } from "react";
import { useScope } from "@/data/auth";
import { isVisible } from "@/data/scoped";
import { useDB } from "@/data/store";
import { allConflicts, contextFromDB, isOverridden, type Conflict } from "@/domain/rules/conflicts";
import type { Id } from "@/domain/types";
import { Checkbox } from "@/components/ui/primitives";
import { nowTime, today } from "@/lib/clock";
import { useFmt, useL, useTranslations } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { personName } from "./lib";

export interface ScopedConflicts {
  list: Conflict[];
  bySlot: Map<Id, Conflict[]>;
  errors: number;
  warnings: number;
}

/** Current conflicts (today onwards, not done) touching a slot the user can see. */
export function useConflicts(): ScopedConflicts {
  const db = useDB();
  const scope = useScope("session.read");
  const day = today();
  return useMemo(() => {
    const ctx = contextFromDB(db, { notBefore: day, nowTime: nowTime() });
    const list = allConflicts(ctx, (s) => s.date >= day && s.status !== "done" && isVisible(scope, s.siteId));
    const bySlot = new Map<Id, Conflict[]>();
    let errors = 0;
    let warnings = 0;
    for (const c of list) {
      if (c.severity === "error") errors++;
      else if (!isOverridden(c, db.slots)) warnings++;
      for (const id of c.slotIds) {
        const arr = bySlot.get(id);
        if (arr) arr.push(c);
        else bySlot.set(id, [c]);
      }
    }
    return { list, bySlot, errors, warnings };
  }, [db, scope, day]);
}

/** Human message for a conflict, in the viewer's language. */
export function useConflictText(): { title: (c: Conflict) => string; detail: (c: Conflict) => string } {
  const t = useTranslations("training");
  const db = useDB();
  const l = useL();
  const f = useFmt();
  const detail = useCallback(
    (c: Conflict) => {
      const p = c.params;
      const str = (k: string) => (p[k] == null ? "" : String(p[k]));
      const date = (k: string) => (p[k] ? f.date(String(p[k])) : "");
      const values = {
        trainer: personName(db.trainers[str("trainerId")]),
        room: l(db.rooms[str("roomId")]?.name) || "—",
        learner: personName(db.learners[str("learnerId")]),
        fromSite: l(db.sites[str("fromSiteId")]?.name),
        toSite: l(db.sites[str("toSiteId")]?.name),
        site: l(db.sites[str("siteId")]?.name),
        date: date("date"),
        from: date("from"),
        to: date("to"),
        week: date("week"),
        start: str("start"),
        end: str("end"),
        otherStart: str("otherStart"),
        otherEnd: str("otherEnd"),
        reason: str("reason") || "—",
        gap: Number(p.gap ?? 0),
        min: Number(p.min ?? 0),
        capacity: Number(p.capacity ?? 0),
        roomCapacity: Number(p.roomCapacity ?? 0),
        hours: Number(p.hours ?? 0),
        max: Number(p.max ?? 0),
      };
      return t(`conflict.detail.${c.rule}`, values);
    },
    [t, db, l, f],
  );
  const title = useCallback((c: Conflict) => t(`conflict.rule.${c.rule}`), [t]);
  return { title, detail };
}

export function SeverityIcon({ severity, className }: { severity: Conflict["severity"]; className?: string }) {
  return severity === "error" ? (
    <AlertOctagon className={cn("size-4 shrink-0 text-rose-600", className)} />
  ) : (
    <TriangleAlert className={cn("size-4 shrink-0 text-amber-600", className)} />
  );
}

/** Conflict row: severity, title, message, optional suggestion and actions. */
export function ConflictCard({ conflict, overridden, actions, extra, className }: { conflict: Conflict; overridden?: boolean; actions?: ReactNode; extra?: ReactNode; className?: string }) {
  const t = useTranslations("training");
  const text = useConflictText();
  const f = useFmt();
  const s = conflict.suggestion;
  return (
    <div
      className={cn(
        "rounded-2xl border-s-4 bg-white p-4 shadow-card ring-1 ring-ink-100",
        conflict.severity === "error" ? "border-s-rose-500" : overridden ? "border-s-ink-300 opacity-75" : "border-s-amber-400",
        className,
      )}
    >
      <div className="flex items-start gap-2.5">
        <SeverityIcon severity={conflict.severity} className="mt-0.5" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-semibold text-ink-900">{text.title(conflict)}</p>
            <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", conflict.severity === "error" ? "bg-rose-50 text-rose-700" : "bg-amber-50 text-amber-800")}>
              {t(`conflict.severity.${conflict.severity}`)}
            </span>
            {overridden && (
              <span className="inline-flex items-center gap-1 rounded-full bg-ink-100 px-2 py-0.5 text-[11px] font-semibold text-ink-600">
                <CheckCircle2 className="size-3" />
                {t("conflict.confirmed")}
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-ink-600">{text.detail(conflict)}</p>
          {extra}
          {s && (
            <p className="mt-2 inline-flex flex-wrap items-center gap-1.5 rounded-xl bg-brand-50 px-2.5 py-1.5 text-xs font-medium text-brand-800">
              <Lightbulb className="size-3.5" />
              {t("conflict.suggestion")}
              <ArrowRight className="size-3 rtl:-scale-x-100" />
              <bdi>
                {f.dateShort(s.date)} · {s.start}–{s.end}
              </bdi>
            </p>
          )}
        </div>
      </div>
      {actions && <div className="mt-3 flex flex-wrap justify-end gap-2">{actions}</div>}
    </div>
  );
}

/** Stepper / reschedule: errors block, each warning needs an explicit confirmation. */
export function ConflictChecklist({ conflicts, confirmed, onToggle }: { conflicts: Conflict[]; confirmed: ReadonlySet<string>; onToggle: (key: string, on: boolean) => void }) {
  const t = useTranslations("training");
  const text = useConflictText();
  const errors = conflicts.filter((c) => c.severity === "error");
  const warnings = conflicts.filter((c) => c.severity === "warning");
  if (conflicts.length === 0) {
    return (
      <div className="flex items-center gap-3 rounded-2xl bg-emerald-50 p-4 text-emerald-800 ring-1 ring-emerald-200 animate-fade-in">
        <CheckCircle2 className="size-6 shrink-0" />
        <div>
          <p className="font-semibold">{t("conflict.noneTitle")}</p>
          <p className="text-sm">{t("conflict.noneBody")}</p>
        </div>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      {errors.length > 0 && (
        <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm font-medium text-rose-800 ring-1 ring-rose-200">{t("conflict.errorsBlock", { n: errors.length })}</p>
      )}
      {errors.map((c) => (
        <ConflictCard key={c.key} conflict={c} />
      ))}
      {warnings.map((c) => (
        <ConflictCard
          key={c.key}
          conflict={c}
          extra={
            <label className="mt-3 flex min-h-11 cursor-pointer items-center gap-3 rounded-xl bg-amber-50/70 px-3 py-2 text-sm font-medium text-amber-900">
              <Checkbox checked={confirmed.has(c.key)} onCheckedChange={(v) => onToggle(c.key, v === true)} aria-label={text.title(c)} />
              {t("conflict.confirmWarning")}
            </label>
          }
        />
      ))}
    </div>
  );
}

/** True when nothing blocks saving: no error, every warning confirmed. */
export function conflictsCleared(conflicts: Conflict[], confirmed: ReadonlySet<string>): boolean {
  return conflicts.every((c) => c.severity === "warning" && confirmed.has(c.key));
}
