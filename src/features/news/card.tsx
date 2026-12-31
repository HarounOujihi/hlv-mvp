"use client";

import { ChevronRight, Pin, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "use-intl";
import { useCollection } from "@/data/store";
import type { Announcement, Id } from "@/domain/types";
import { useFmt } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { AckButton, AnnStatusBadge, AudienceChips, AuthorLine, CATEGORY_STYLE, CategoryChip, displayStatus, EventBlock, FallbackBadge, MarkdownText, ReactionsBar, annTime, useAnnContent } from "./shared";

export const viewHref = (id: Id) => `/news/view/?id=${id}`;

/** Timeline card: the title link stretches over the card; inner controls sit above it (z-10). */
export function AnnouncementCard({ ann, userId, nowMs, showStatus }: { ann: Announcement; userId: Id; nowMs: number; showStatus?: boolean }) {
  const t = useTranslations("news.card");
  const f = useFmt();
  const users = useCollection("users");
  const content = useAnnContent();
  const title = content(ann.title);
  const body = content(ann.body);
  const unread = ann.status === "published" && !ann.reads[userId] && ann.authorId !== userId;
  const status = displayStatus(ann, nowMs);
  const live = status === "published";
  const style = CATEGORY_STYLE[ann.category];

  return (
    <article
      className={cn(
        "group relative overflow-hidden rounded-2xl bg-white shadow-card ring-1 transition-shadow hover:shadow-lg animate-fade-in",
        unread ? "ring-brand-200" : "ring-ink-100",
        ann.category === "urgent" && live && "ring-rose-200",
      )}
    >
      <span className={cn("absolute inset-y-0 start-0 w-1", style.bar)} aria-hidden />
      <div className="flex flex-col gap-3 p-4 ps-5 sm:p-5 sm:ps-6">
        <div className="flex items-start justify-between gap-3">
          <AuthorLine author={users[ann.authorId]} at={annTime(ann)} />
          <div className="flex shrink-0 items-center gap-1.5">
            {ann.pinned && <Pin className="size-4 rotate-45 text-accent-600" aria-label={t("pinned")} />}
            {unread && (
              <span className="flex items-center gap-1 text-xs font-semibold text-brand-700">
                <span className="size-2.5 animate-pulse rounded-full bg-brand-500" />
                <span className="sr-only sm:not-sr-only">{t("unread")}</span>
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <CategoryChip category={ann.category} />
          <AudienceChips audience={ann.audience} />
          {ann.priority === "important" && ann.category !== "urgent" && (
            <span className="rounded-full bg-accent-500 px-2 py-0.5 text-xs font-semibold text-white">{t("important")}</span>
          )}
          {showStatus && status !== "published" && <AnnStatusBadge status={status} />}
          {title.fallback && <FallbackBadge />}
        </div>

        <div>
          <h3 lang={title.lang} dir={title.dir ?? "auto"} className={cn("text-base font-semibold leading-snug text-ink-900 sm:text-lg", unread && "font-bold")}>
            <Link href={viewHref(ann.id)} className="outline-none after:absolute after:inset-0 after:content-[''] focus-visible:underline">
              {title.text}
            </Link>
          </h3>
          <MarkdownText text={body.text} excerpt lang={body.lang} dir={body.dir} className="mt-1.5" />
        </div>

        {ann.event && <EventBlock ann={ann} />}

        {status === "scheduled" && ann.scheduledFor && <p className="text-xs font-medium text-sky-700">{t("scheduledFor", { date: f.dateTime(ann.scheduledFor) })}</p>}
        {ann.expiresAt && live && <p className="text-xs text-ink-500">{t("expiresAt", { date: f.dateTime(ann.expiresAt) })}</p>}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ink-100 pt-3">
          <ReactionsBar ann={ann} userId={userId} disabled={!live} />
          <div className="flex items-center gap-2">
            {live && <AckButton ann={ann} userId={userId} />}
            <span className="hidden items-center gap-0.5 text-xs font-medium text-brand-700 group-hover:flex">
              {t("readMore")}
              <ChevronRight className="size-3.5 rtl:-scale-x-100" />
            </span>
          </div>
        </div>
        {ann.requireAck && live && !ann.acks[userId] && (
          <p className="-mt-1 flex items-center gap-1 text-xs text-accent-700">
            <ShieldCheck className="size-3.5" />
            {t("ackRequired")}
          </p>
        )}
      </div>
    </article>
  );
}

/** Compact highlight card (pinned / urgent strip and side panel). */
export function HighlightCard({ ann, userId, className }: { ann: Announcement; userId: Id; className?: string }) {
  const content = useAnnContent();
  const f = useFmt();
  const title = content(ann.title);
  const style = CATEGORY_STYLE[ann.category];
  const Icon = style.icon;
  const unread = !ann.reads[userId] && ann.authorId !== userId;
  return (
    <Link
      href={viewHref(ann.id)}
      className={cn(
        "relative flex items-start gap-3 overflow-hidden rounded-2xl bg-gradient-to-br to-white p-3.5 ring-1 ring-inset transition-transform active:scale-[0.98]",
        style.glow,
        ann.category === "urgent" ? "ring-rose-200" : "ring-ink-100",
        className,
      )}
    >
      <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-xl", style.tile, ann.category === "urgent" && "animate-pulse")}>
        <Icon className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span lang={title.lang} dir={title.dir ?? "auto"} className="line-clamp-2 text-sm font-semibold leading-snug text-ink-900">
          {title.text}
        </span>
        <span className="mt-1 flex items-center gap-1.5 text-xs text-ink-500">
          {ann.pinned && <Pin className="size-3 rotate-45 text-accent-600" />}
          {f.relative(annTime(ann))}
        </span>
      </span>
      {unread && <span className="absolute end-3 top-3 size-2.5 rounded-full bg-brand-500" />}
    </Link>
  );
}
