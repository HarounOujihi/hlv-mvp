"use client";

import { AlertOctagon, AlertTriangle, ArrowUpRight, Check, Info, NotebookPen, Sparkles } from "lucide-react";
import Link from "next/link";
import { useCallback, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { toast } from "sonner";
import { Badge, type Tone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { useUser } from "@/data/auth";
import { useSession } from "@/data/session";
import { useCollection, useDB, useFlags } from "@/data/store";
import { can } from "@/domain/permissions";
import type { Period } from "@/domain/rules/kpi";
import {
  accessFor, insightProvider, scopedSnapshot, type Confidence, type Insight, type InsightContext, type Severity, type SourceRef,
} from "@/domain/rules/insights";
import type { Id, ISODate, MessageRef } from "@/domain/types";
import { canAccess } from "@/features/nav/routes";
import { useEnum, useFmt, useL, useMessageRef, useTranslations } from "@/lib/i18n";
import { cn } from "@/lib/utils";

// ───────────── Rendering MessageRefs with formatted params ─────────────
/**
 * Insight params follow a naming convention so they render in the viewer's language:
 * `site` = site id, `date*` = ISO date, `month` = YYYY-MM, `dept` = department kind,
 * numeric `pct*` = ratio, `amount*` = millimes, `hours*` = hours, `score` = /5.
 */
export function useRefText(): (ref: MessageRef) => string {
  const render = useMessageRef();
  const f = useFmt();
  const l = useL();
  const te = useEnum();
  const sites = useCollection("sites");
  return useCallback(
    (ref: MessageRef) => {
      const params: Record<string, string | number> = {};
      for (const [k, v] of Object.entries(ref.params ?? {})) {
        if (typeof v === "object") {
          params[k] = l(v);
        } else if (typeof v === "number") {
          params[k] = k.startsWith("pct") ? f.pct(v) : k.startsWith("amount") ? f.tnd(v) : k.startsWith("hours") ? f.hours(v) : k === "score" ? f.number(v, 1) : v;
        } else {
          params[k] = k === "site" ? l(sites[v]?.name) || v : k.startsWith("date") && v.length === 10 ? f.date(v) : k === "month" ? f.monthYear(v) : k === "dept" ? te("departmentKind", v) : v;
        }
      }
      return render({ key: ref.key, params });
    },
    [render, f, l, te, sites],
  );
}

// ───────────── Context ─────────────
/** Scoped read-only snapshot for the assistant; null when the module is off or out of scope. */
export function useInsightContext(period: Period, asOf: ISODate, siteId?: Id | "all"): InsightContext | null {
  const db = useDB();
  const user = useUser();
  const flags = useFlags();
  const active = useSession((s) => s.activeSiteId);
  const site = siteId ?? active;
  return useMemo(() => {
    if (!flags.assistant || !can(user, "assistant.use")) return null;
    const { sites, access } = accessFor(user, site);
    if (sites !== "all" && sites.size === 0) return null;
    return { db: scopedSnapshot(db, sites, access), sites, access, period, asOf };
  }, [db, user, flags.assistant, site, period, asOf]);
}

// ───────────── Personal marks (seen / notes), device-local, never business data ─────────────
interface Marks {
  seen: Record<string, true>;
  notes: Record<string, string>;
}
const EMPTY_MARKS: Marks = { seen: {}, notes: {} };
const markListeners = new Set<() => void>();
let markCache: { key: string; raw: string | null; value: Marks } | null = null;

function readMarks(key: string): Marks {
  const raw = localStorage.getItem(key);
  if (markCache?.key === key && markCache.raw === raw) return markCache.value;
  let value = EMPTY_MARKS;
  try {
    value = raw ? { ...EMPTY_MARKS, ...(JSON.parse(raw) as Partial<Marks>) } : EMPTY_MARKS;
  } catch {
    // corrupted value: start fresh
  }
  markCache = { key, raw, value };
  return value;
}

function subscribeMarks(cb: () => void): () => void {
  markListeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    markListeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}

export function useInsightMarks() {
  const user = useUser();
  const key = `hlv-insight-marks:${user.id}`;
  const marks = useSyncExternalStore(subscribeMarks, () => readMarks(key), () => EMPTY_MARKS);
  const update = useCallback(
    (fn: (m: Marks) => Marks) => {
      localStorage.setItem(key, JSON.stringify(fn(readMarks(key))));
      for (const l of markListeners) l();
    },
    [key],
  );
  return {
    marks,
    markSeen: (id: string) => update((m) => ({ ...m, seen: { ...m.seen, [id]: true } })),
    saveNote: (id: string, note: string) => update((m) => ({ ...m, notes: { ...m.notes, [id]: note } })),
  };
}

// ───────────── Badges & chips ─────────────
const SEVERITY_TONE: Record<Severity, Tone> = { critical: "danger", warning: "warning", info: "info" };
const SEVERITY_BORDER: Record<Severity, string> = { critical: "border-s-rose-500", warning: "border-s-amber-500", info: "border-s-sky-500" };
const SEVERITY_ICON: Record<Severity, ReactNode> = {
  critical: <AlertOctagon className="size-4 text-rose-600" />,
  warning: <AlertTriangle className="size-4 text-amber-600" />,
  info: <Info className="size-4 text-sky-600" />,
};
const CONFIDENCE_TONE: Record<Confidence, Tone> = { high: "success", medium: "warning", low: "danger" };

export function ConfidenceBadge({ value }: { value: Confidence }) {
  const t = useTranslations("assistant.confidence");
  return (
    <Badge tone={CONFIDENCE_TONE[value]} dot>
      {t(value)}
    </Badge>
  );
}

/** Tappable source chips; sources the user may not open are not rendered. */
export function SourceChips({ refs, className }: { refs: SourceRef[]; className?: string }) {
  const user = useUser();
  const flags = useFlags();
  const text = useRefText();
  const visible = refs.filter((r) => canAccess(user, r.href, flags));
  if (!visible.length) return null;
  return (
    <div className={cn("flex flex-wrap gap-1.5", className)}>
      {visible.map((r) => (
        <Link
          key={r.href}
          href={r.href}
          className="inline-flex min-h-8 items-center gap-1 rounded-full bg-brand-50 px-3 py-1 text-xs font-medium text-brand-700 ring-1 ring-inset ring-brand-200 transition hover:bg-brand-100"
        >
          {text(r.label)}
          <ArrowUpRight className="size-3 rtl:-scale-x-100" />
        </Link>
      ))}
    </div>
  );
}

// ───────────── Insight card ─────────────
export function InsightCard({ insight, compact, className }: { insight: Insight; compact?: boolean; className?: string }) {
  const t = useTranslations("assistant");
  const text = useRefText();
  const user = useUser();
  const flags = useFlags();
  const { marks, markSeen, saveNote } = useInsightMarks();
  const [noteOpen, setNoteOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const seen = !!marks.seen[insight.id];
  const note = marks.notes[insight.id];
  const open = insight.sourceRefs.find((r) => canAccess(user, r.href, flags));

  return (
    <article className={cn("animate-fade-in rounded-2xl border-s-4 bg-white p-4 shadow-card ring-1 ring-ink-100", SEVERITY_BORDER[insight.severity], seen && "opacity-70", className)}>
      <div className="flex items-start gap-2.5">
        <span className="mt-0.5 shrink-0">{SEVERITY_ICON[insight.severity]}</span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone={SEVERITY_TONE[insight.severity]}>{t(`domain.${insight.domain}`)}</Badge>
            {!compact && <ConfidenceBadge value={insight.confidence} />}
            {seen && (
              <Badge tone="neutral">
                <Check className="size-3" />
                {t("actions.seen")}
              </Badge>
            )}
          </div>
          <h3 className="mt-1.5 font-semibold leading-snug text-ink-900" dir="auto">
            {text(insight.title)}
          </h3>
          <p className="mt-1 text-sm text-ink-600">{text(insight.body)}</p>
          {note && <p className="mt-2 rounded-lg bg-sand-100 px-3 py-2 text-sm text-ink-700" dir="auto">{note}</p>}
          <SourceChips refs={insight.sourceRefs} className="mt-3" />
          {!compact && (
            <div className="mt-3 flex flex-wrap gap-2 border-t border-ink-100 pt-3">
              {open && (
                <Button asChild size="sm" variant="soft">
                  <Link href={open.href}>{t("actions.open")}</Link>
                </Button>
              )}
              {!seen && (
                <Button size="sm" variant="ghost" onClick={() => markSeen(insight.id)}>
                  <Check />
                  {t("actions.markSeen")}
                </Button>
              )}
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setDraft(note ?? "");
                  setNoteOpen(true);
                }}
              >
                <NotebookPen />
                {t("actions.note")}
              </Button>
            </div>
          )}
        </div>
      </div>
      <Sheet
        open={noteOpen}
        onOpenChange={setNoteOpen}
        title={t("actions.noteTitle")}
        description={t("actions.noteHint")}
        size="sm"
        footer={
          <Button
            onClick={() => {
              saveNote(insight.id, draft.trim());
              setNoteOpen(false);
              toast.success(t("actions.noteSaved"));
            }}
          >
            {t("actions.saveNote")}
          </Button>
        }
      >
        <p className="mb-2 text-sm font-medium text-ink-800">{text(insight.title)}</p>
        <Textarea dir="auto" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={t("actions.notePlaceholder")} rows={4} autoFocus />
      </Sheet>
    </article>
  );
}

// ───────────── Monthly synthesis card (executive + site dashboards) ─────────────
export function SynthesisCard({ ctx, className }: { ctx: InsightContext | null; className?: string }) {
  const t = useTranslations("assistant");
  const text = useRefText();
  const user = useUser();
  const flags = useFlags();
  const synthesis = useMemo(() => (ctx ? insightProvider.synthesis(ctx) : null), [ctx]);
  if (!synthesis) return null;
  return (
    <Card className={cn("overflow-hidden", className)}>
      <CardHeader className="bg-linear-to-br from-violet-50 to-brand-50 pb-4">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-white text-violet-600 shadow-soft">
            <Sparkles className="size-5" />
          </span>
          <div className="min-w-0">
            <CardTitle>{t("synthesis.title")}</CardTitle>
            <CardDescription>{t("synthesis.subtitle")}</CardDescription>
          </div>
        </div>
        <ConfidenceBadge value={synthesis.confidence} />
      </CardHeader>
      <CardContent>
        <ul className="flex flex-col gap-2.5">
          {synthesis.bullets.map((b, i) => {
            const body = (
              <span className="flex items-start gap-2.5 text-sm text-ink-700">
                <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", b.severity === "critical" ? "bg-rose-500" : b.severity === "warning" ? "bg-amber-500" : b.severity === "info" ? "bg-sky-500" : "bg-brand-500")} />
                <span className="min-w-0 flex-1">{text(b.ref)}</span>
                {b.href && <ArrowUpRight className="mt-0.5 size-4 shrink-0 text-ink-300 rtl:-scale-x-100" />}
              </span>
            );
            return (
              <li key={i}>
                {b.href && canAccess(user, b.href, flags) ? (
                  <Link href={b.href} className="-mx-2 block rounded-xl px-2 py-1 transition hover:bg-ink-50">
                    {body}
                  </Link>
                ) : (
                  <div className="py-1">{body}</div>
                )}
              </li>
            );
          })}
        </ul>
        {canAccess(user, "/assistant/", flags) && (
          <Button asChild variant="secondary" size="sm" className="mt-4">
            <Link href="/assistant/">
              <Sparkles />
              {t("synthesis.openAssistant")}
            </Link>
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
