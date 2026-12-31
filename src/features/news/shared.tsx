"use client";

import { CalendarDays, CalendarPlus, CheckCircle2, Clock, GraduationCap, Globe2, Hand, Heart, Info, MapPin, PartyPopper, Siren, Sparkles, ThumbsUp, Users } from "lucide-react";
import Markdown, { type Components } from "react-markdown";
import { useTranslations } from "use-intl";
import { SiteChip } from "@/components/common/status";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/primitives";
import { mutateDB } from "@/data/store";
import { primaryRole } from "@/domain/permissions";
import type { Announcement, AnnouncementCategory, Audience, Id, LocalizedText, Reaction, User } from "@/domain/types";
import { nowISO } from "@/lib/clock";
import { atLocal, addDays } from "@/lib/dates";
import { hasTranslation, useEnum, useFmt, useL, useLocale } from "@/lib/i18n";
import { saveAndShare } from "@/lib/platform";
import { cn } from "@/lib/utils";

// ───────────── Category look ─────────────
export const CATEGORIES: AnnouncementCategory[] = ["info", "event", "hr", "training", "urgent", "celebration"];

export const CATEGORY_STYLE: Record<AnnouncementCategory, { icon: typeof Info; chip: string; tile: string; bar: string; glow: string }> = {
  info: { icon: Info, chip: "bg-sky-50 text-sky-700 ring-sky-200", tile: "bg-sky-100 text-sky-700", bar: "bg-sky-500", glow: "from-sky-50" },
  event: { icon: CalendarDays, chip: "bg-violet-50 text-violet-700 ring-violet-200", tile: "bg-violet-100 text-violet-700", bar: "bg-violet-500", glow: "from-violet-50" },
  hr: { icon: Users, chip: "bg-brand-50 text-brand-700 ring-brand-200", tile: "bg-brand-100 text-brand-700", bar: "bg-brand-500", glow: "from-brand-50" },
  training: { icon: GraduationCap, chip: "bg-amber-50 text-amber-800 ring-amber-200", tile: "bg-amber-100 text-amber-800", bar: "bg-amber-500", glow: "from-amber-50" },
  urgent: { icon: Siren, chip: "bg-rose-50 text-rose-700 ring-rose-200", tile: "bg-rose-100 text-rose-700", bar: "bg-rose-500", glow: "from-rose-50" },
  celebration: { icon: PartyPopper, chip: "bg-accent-50 text-accent-700 ring-accent-200", tile: "bg-accent-100 text-accent-700", bar: "bg-accent-500", glow: "from-accent-50" },
};

export function CategoryChip({ category, className }: { category: AnnouncementCategory; className?: string }) {
  const t = useTranslations("news.category");
  const s = CATEGORY_STYLE[category];
  const Icon = s.icon;
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ring-inset", s.chip, className)}>
      <Icon className="size-3.5" />
      {t(category)}
    </span>
  );
}

// ───────────── Status (incl. derived "expired") ─────────────
export type DisplayStatus = Announcement["status"] | "expired";

export function displayStatus(ann: Announcement, nowMs: number): DisplayStatus {
  if (ann.status === "published" && ann.expiresAt && Date.parse(ann.expiresAt) <= nowMs) return "expired";
  return ann.status;
}

const STATUS_TONE = { draft: "neutral", scheduled: "info", published: "success", archived: "neutral", expired: "warning" } as const;

export function AnnStatusBadge({ status }: { status: DisplayStatus }) {
  const t = useTranslations("news.status");
  return (
    <Badge tone={STATUS_TONE[status]} dot>
      {t(status)}
    </Badge>
  );
}

/** Business time used to sort and group: publication, else schedule, else creation. */
export function annTime(ann: Announcement): string {
  return ann.publishedAt ?? ann.scheduledFor ?? ann.createdAt;
}

// ───────────── Content language ─────────────
/** Title/body in the UI language when translated, else French with a fallback badge. */
export function useAnnContent() {
  const locale = useLocale();
  const l = useL();
  return (text: LocalizedText) => {
    const translated = hasTranslation(text, locale);
    return { text: l(text), fallback: !translated, lang: translated ? locale : "fr", dir: translated ? undefined : ("ltr" as const) };
  };
}

export function FallbackBadge() {
  const t = useTranslations("common");
  return (
    <Badge tone="neutral" className="font-normal">
      <Globe2 className="size-3" />
      {t("contentFallback")}
    </Badge>
  );
}

// ───────────── Markdown ─────────────
const MD: Components = {
  p: ({ children }) => <p className="mb-3 last:mb-0">{children}</p>,
  strong: ({ children }) => <strong className="font-semibold text-ink-900">{children}</strong>,
  ul: ({ children }) => <ul className="mb-3 list-disc space-y-1 ps-5 last:mb-0">{children}</ul>,
  ol: ({ children }) => <ol className="mb-3 list-decimal space-y-1 ps-5 last:mb-0">{children}</ol>,
  a: ({ children, href }) => (
    <a href={href} className="font-medium text-brand-700 underline underline-offset-2" target={href?.startsWith("http") ? "_blank" : undefined} rel="noreferrer">
      {children}
    </a>
  ),
  h1: ({ children }) => <h3 className="mb-2 text-lg font-semibold text-ink-900">{children}</h3>,
  h2: ({ children }) => <h3 className="mb-2 text-base font-semibold text-ink-900">{children}</h3>,
  h3: ({ children }) => <h4 className="mb-2 font-semibold text-ink-900">{children}</h4>,
  blockquote: ({ children }) => <blockquote className="mb-3 border-s-4 border-brand-200 ps-3 italic text-ink-600">{children}</blockquote>,
  code: ({ children }) => <code className="rounded bg-ink-100 px-1 py-0.5 text-[0.85em]">{children}</code>,
};

const EXCERPT_ELEMENTS = ["p", "strong", "em", "code", "ul", "ol", "li", "br"];

export function MarkdownText({ text, excerpt, className, lang, dir }: { text: string; excerpt?: boolean; className?: string; lang?: string; dir?: "ltr" }) {
  return (
    <div lang={lang} dir={dir ?? "auto"} className={cn("text-sm leading-relaxed text-ink-700", excerpt && "line-clamp-3", className)}>
      <Markdown components={MD} allowedElements={excerpt ? EXCERPT_ELEMENTS : undefined} unwrapDisallowed={excerpt}>
        {text}
      </Markdown>
    </div>
  );
}

// ───────────── Author / audience ─────────────
export function AuthorLine({ author, at, className }: { author: User | undefined; at: string; className?: string }) {
  const te = useEnum();
  const f = useFmt();
  return (
    <div className={cn("flex min-w-0 items-center gap-2.5", className)}>
      <Avatar name={author?.fullName ?? "HLV"} color={author?.avatarColor} size="sm" />
      <div className="min-w-0 leading-tight">
        <div className="truncate text-sm font-semibold text-ink-900">{author?.fullName ?? "HLV"}</div>
        <div className="truncate text-xs text-ink-500">
          {author ? te("role", primaryRole(author)) : null} · <time dateTime={at}>{f.relative(at)}</time>
        </div>
      </div>
    </div>
  );
}

export function AudienceChips({ audience, compact }: { audience: Audience; compact?: boolean }) {
  const t = useTranslations("news.card");
  if (audience.sites === "all")
    return (
      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-2 py-0.5 text-xs font-medium text-ink-700 ring-1 ring-inset ring-ink-200">
        <Globe2 className="size-3.5 text-brand-600" />
        {t("allGroup")}
      </span>
    );
  return (
    <>
      {audience.sites.map((s) => (
        <SiteChip key={s} siteId={s} compact={compact || audience.sites.length > 1} />
      ))}
    </>
  );
}

// ───────────── Event block + .ics ─────────────
const icsEscape = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const icsUtc = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

export function buildIcs(ann: Announcement, title: string, location: string, description: string): string | null {
  const ev = ann.event;
  if (!ev) return null;
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//HLV//Plateforme//FR", "CALSCALE:GREGORIAN", "BEGIN:VEVENT", `UID:${ann.id}@hlv.tn`, `DTSTAMP:${icsUtc(nowISO())}`];
  if (ev.start) {
    const start = atLocal(ev.date, ev.start);
    const end = ev.end ? atLocal(ev.date, ev.end) : new Date(Date.parse(start) + 3_600_000).toISOString();
    lines.push(`DTSTART:${icsUtc(start)}`, `DTEND:${icsUtc(end)}`);
  } else {
    lines.push(`DTSTART;VALUE=DATE:${ev.date.replace(/-/g, "")}`, `DTEND;VALUE=DATE:${addDays(ev.date, 1).replace(/-/g, "")}`);
  }
  lines.push(`SUMMARY:${icsEscape(title)}`, `LOCATION:${icsEscape(location)}`, `DESCRIPTION:${icsEscape(description)}`, "END:VEVENT", "END:VCALENDAR");
  return lines.join("\r\n");
}

export function EventBlock({ ann, className }: { ann: Announcement; className?: string }) {
  const t = useTranslations("news.card");
  const f = useFmt();
  const l = useL();
  const ev = ann.event;
  if (!ev) return null;
  const download = () => {
    const ics = buildIcs(ann, l(ann.title), l(ev.location), l(ann.body));
    if (ics) void saveAndShare(`hlv-${ann.id}.ics`, new Blob([ics], { type: "text/calendar;charset=utf-8" }));
  };
  return (
    <div className={cn("relative z-10 flex flex-col gap-3 rounded-xl bg-violet-50/70 p-3 ring-1 ring-inset ring-violet-100 sm:flex-row sm:items-center", className)}>
      <div className="flex size-12 shrink-0 flex-col items-center justify-center rounded-xl bg-white text-violet-700 shadow-soft">
        <span className="text-[10px] font-semibold uppercase leading-none">{f.monthShort(ev.date)}</span>
        <span className="text-lg font-bold leading-tight tabular">{Number(ev.date.slice(8, 10))}</span>
      </div>
      <div className="min-w-0 flex-1 text-sm">
        <div className="font-semibold text-ink-900">{f.dateLong(ev.date)}</div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-ink-600">
          <span className="inline-flex items-center gap-1">
            <Clock className="size-3.5" />
            {ev.start ? (
              <bdi dir="ltr">
                {ev.start}
                {ev.end ? ` – ${ev.end}` : ""}
              </bdi>
            ) : (
              t("allDay")
            )}
          </span>
          {ev.location.fr && (
            <span className="inline-flex min-w-0 items-center gap-1">
              <MapPin className="size-3.5 shrink-0" />
              <span className="truncate">{l(ev.location)}</span>
            </span>
          )}
        </div>
      </div>
      <Button variant="secondary" size="sm" onClick={download} className="self-start sm:self-center">
        <CalendarPlus /> {t("addToCalendar")}
      </Button>
    </div>
  );
}

// ───────────── Personal interactions (not audited: per-user UI state) ─────────────
export function markRead(annId: Id, userId: Id): void {
  mutateDB((d) => {
    const a = d.announcements[annId];
    if (a && !a.reads[userId]) a.reads[userId] = nowISO();
  });
}

export function acknowledge(annId: Id, userId: Id): void {
  mutateDB((d) => {
    const a = d.announcements[annId];
    if (!a) return;
    const at = nowISO();
    if (!a.reads[userId]) a.reads[userId] = at;
    if (!a.acks[userId]) a.acks[userId] = at;
  });
}

export function toggleReaction(annId: Id, userId: Id, r: Reaction): void {
  mutateDB((d) => {
    const a = d.announcements[annId];
    if (!a) return;
    if (a.reactions[userId] === r) delete a.reactions[userId];
    else a.reactions[userId] = r;
  });
}

export const REACTIONS: { key: Reaction; icon: typeof ThumbsUp; active: string }[] = [
  { key: "like", icon: ThumbsUp, active: "bg-sky-50 text-sky-700 ring-sky-200" },
  { key: "celebrate", icon: Sparkles, active: "bg-amber-50 text-amber-800 ring-amber-200" },
  { key: "thanks", icon: Heart, active: "bg-rose-50 text-rose-700 ring-rose-200" },
];

export function reactionCounts(ann: Announcement): Record<Reaction, number> {
  const out: Record<Reaction, number> = { like: 0, celebrate: 0, thanks: 0 };
  for (const r of Object.values(ann.reactions)) out[r]++;
  return out;
}

export function ReactionsBar({ ann, userId, disabled }: { ann: Announcement; userId: Id; disabled?: boolean }) {
  const t = useTranslations("news.reaction");
  const tc = useTranslations("news.card");
  const counts = reactionCounts(ann);
  const mine = ann.reactions[userId];
  return (
    <div className="relative z-10 flex flex-wrap items-center gap-1.5" role="group" aria-label={tc("reactionsLabel")}>
      {REACTIONS.map(({ key, icon: Icon, active }) => {
        const on = mine === key;
        return (
          <button
            key={key}
            type="button"
            disabled={disabled}
            aria-pressed={on}
            onClick={() => toggleReaction(ann.id, userId, key)}
            className={cn(
              "inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-medium ring-1 ring-inset transition-all active:scale-95 disabled:opacity-50",
              on ? active : "bg-white text-ink-600 ring-ink-200 hover:bg-ink-50",
            )}
          >
            <Icon className={cn("size-4", on && "fill-current")} />
            <span className="hidden sm:inline">{t(key)}</span>
            {counts[key] > 0 && <span className="tabular">{counts[key]}</span>}
          </button>
        );
      })}
    </div>
  );
}

export function AckButton({ ann, userId, block }: { ann: Announcement; userId: Id; block?: boolean }) {
  const t = useTranslations("news.card");
  const f = useFmt();
  if (!ann.requireAck) return null;
  const at = ann.acks[userId];
  if (at)
    return (
      <span className="relative z-10 inline-flex h-9 items-center gap-1.5 rounded-full bg-emerald-50 px-3 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200">
        <CheckCircle2 className="size-4" />
        {t("acked")} · {f.dateShort(at)}
      </span>
    );
  return (
    <Button size="sm" variant="accent" block={block} className="relative z-10" onClick={() => acknowledge(ann.id, userId)}>
      <Hand /> {t("ack")}
    </Button>
  );
}
