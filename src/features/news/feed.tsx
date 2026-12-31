"use client";

import { BellDot, CalendarDays, Megaphone, Newspaper, PenSquare, ShieldCheck, Sparkles } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useTranslations } from "use-intl";
import { FilterChips, SearchInput } from "@/components/common/controls";
import { EmptyState, NoResults, PageHeader } from "@/components/common/page";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ProgressRing, Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/primitives";
import { useUser } from "@/data/auth";
import { useDB, values } from "@/data/store";
import { can } from "@/domain/permissions";
import { canManage, canSee, isLive, recipients } from "@/domain/rules/audience";
import type { Announcement, AnnouncementCategory, Id } from "@/domain/types";
import { today, useNow } from "@/lib/clock";
import { addDays, localParts } from "@/lib/dates";
import { useFmt, useL } from "@/lib/i18n";
import { cn, groupBy, matches } from "@/lib/utils";
import { AnnouncementCard, HighlightCard, viewHref } from "./card";
import { annTime, CATEGORIES, CATEGORY_STYLE } from "./shared";

type Filter = "all" | "unread" | AnnouncementCategory;

const byTimeDesc = (a: Announcement, b: Announcement) => annTime(b).localeCompare(annTime(a));

export function NewsFeedPage() {
  const t = useTranslations("news");
  const tc = useTranslations("common.labels");
  const l = useL();
  const db = useDB();
  const user = useUser();
  const nowMs = useNow(15_000);
  const publisher = can(user, "announcement.publish");
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");

  const { feed, mine } = useMemo(() => {
    const visible = values(db.announcements).filter((a) => canSee(db, user, a, nowMs));
    return {
      feed: visible.filter((a) => isLive(a, nowMs)).sort(byTimeDesc),
      mine: publisher ? visible.filter((a) => canManage(user, a) && (a.authorId === user.id || !isLive(a, nowMs))).sort(byTimeDesc) : [],
    };
  }, [db, user, nowMs, publisher]);

  const isUnread = (a: Announcement) => !a.reads[user.id] && a.authorId !== user.id;
  const search = (list: Announcement[]) => (query ? list.filter((a) => matches(query, l(a.title), a.title.fr, a.body.fr, l(a.body), db.users[a.authorId]?.fullName)) : list);
  const shown = search(feed.filter((a) => (filter === "all" ? true : filter === "unread" ? isUnread(a) : a.category === filter)));
  const mineShown = search(mine);
  const highlights = feed.filter((a) => a.pinned || a.category === "urgent");
  const unreadCount = feed.filter(isUnread).length;

  const options = [
    { value: "all" as Filter, label: tc("all"), count: feed.length },
    { value: "unread" as Filter, label: <><BellDot className="size-4" />{t("feed.unread")}</>, count: unreadCount },
    ...CATEGORIES.map((c) => {
      const Icon = CATEGORY_STYLE[c].icon;
      return { value: c as Filter, label: <><Icon className="size-4" />{t(`category.${c}`)}</>, count: feed.filter((a) => a.category === c).length };
    }).filter((o) => o.count > 0),
  ];

  const timeline = (
    <>
      {highlights.length > 0 && filter === "all" && !query && (
        <section className="mb-5 lg:hidden">
          <h2 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-accent-700">
            <Sparkles className="size-3.5" />
            {t("feed.highlights")}
          </h2>
          <div className="scrollbar-none -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1">
            {highlights.map((a) => (
              <HighlightCard key={a.id} ann={a} userId={user.id} className="w-72 shrink-0 snap-start" />
            ))}
          </div>
        </section>
      )}
      <FilterChips<Filter> className="mb-4" value={filter} onChange={setFilter} options={options} />
      {feed.length === 0 ? (
        <EmptyState icon={<Newspaper />} title={t("feed.empty")} body={t("feed.emptyHint")} />
      ) : shown.length === 0 ? (
        filter === "unread" && !query ? <EmptyState icon={<ShieldCheck />} title={t("feed.allRead")} body={t("feed.allReadHint")} /> : <NoResults />
      ) : (
        <DayGroups list={shown} userId={user.id} nowMs={nowMs} />
      )}
    </>
  );

  return (
    <div className="mx-auto max-w-6xl animate-fade-in">
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
        actions={
          publisher && (
            <Button asChild className="hidden sm:inline-flex">
              <Link href="/news/new/">
                <PenSquare /> {t("feed.compose")}
              </Link>
            </Button>
          )
        }
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0">
          <SearchInput value={query} onChange={setQuery} placeholder={t("feed.searchPlaceholder")} className="mb-3" />
          {publisher ? (
            <Tabs defaultValue="feed">
              <TabsList>
                <TabsTrigger value="feed">{t("feed.tabFeed")}</TabsTrigger>
                <TabsTrigger value="mine">
                  {t("feed.tabMine")} <span className="ms-1 rounded-full bg-ink-100 px-1.5 text-xs tabular text-ink-500">{mine.length}</span>
                </TabsTrigger>
              </TabsList>
              <TabsContent value="feed">{timeline}</TabsContent>
              <TabsContent value="mine">
                {mine.length === 0 ? (
                  <EmptyState
                    icon={<Megaphone />}
                    title={t("feed.mineEmpty")}
                    body={t("feed.mineEmptyHint")}
                    action={
                      <Button asChild>
                        <Link href="/news/new/">
                          <PenSquare /> {t("feed.compose")}
                        </Link>
                      </Button>
                    }
                  />
                ) : mineShown.length === 0 ? (
                  <NoResults />
                ) : (
                  <div className="flex flex-col gap-3">
                    {mineShown.map((a) => (
                      <AnnouncementCard key={a.id} ann={a} userId={user.id} nowMs={nowMs} showStatus />
                    ))}
                  </div>
                )}
              </TabsContent>
            </Tabs>
          ) : (
            timeline
          )}
        </div>
        <SidePanel feed={feed} highlights={highlights} mine={mine} userId={user.id} />
      </div>

      {publisher && (
        <Link
          href="/news/new/"
          aria-label={t("feed.compose")}
          className="fixed bottom-24 end-4 z-30 flex size-14 items-center justify-center rounded-2xl bg-accent-500 text-white shadow-lg shadow-accent-500/30 transition-transform active:scale-95 sm:hidden"
        >
          <PenSquare className="size-6" />
        </Link>
      )}
    </div>
  );
}

function DayGroups({ list, userId, nowMs }: { list: Announcement[]; userId: Id; nowMs: number }) {
  const tc = useTranslations("common.labels");
  const f = useFmt();
  const days = groupBy(list, (a) => localParts(Date.parse(annTime(a))).date);
  const d0 = today();
  const label = (d: string) => (d === d0 ? tc("today") : d === addDays(d0, -1) ? tc("yesterday") : f.dateLong(d));
  return (
    <div className="flex flex-col gap-6">
      {[...days.entries()].map(([day, items]) => (
        <section key={day}>
          <h2 className="sticky top-14 z-20 -mx-4 mb-2 bg-sand-100/90 px-4 py-1.5 text-xs font-semibold uppercase tracking-wide text-ink-500 backdrop-blur lg:top-0 lg:mx-0 lg:px-0">
            {label(day)}
          </h2>
          <div className="flex flex-col gap-3">
            {items.map((a) => (
              <AnnouncementCard key={a.id} ann={a} userId={userId} nowMs={nowMs} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function SidePanel({ feed, highlights, mine, userId }: { feed: Announcement[]; highlights: Announcement[]; mine: Announcement[]; userId: Id }) {
  const t = useTranslations("news.feed");
  const f = useFmt();
  const l = useL();
  const db = useDB();
  const d0 = today();
  const upcoming = feed.filter((a) => a.event && a.event.date >= d0).sort((a, b) => (a.event?.date ?? "").localeCompare(b.event?.date ?? "")).slice(0, 4);
  const unread = feed.filter((a) => !a.reads[userId] && a.authorId !== userId).length;
  const toAck = feed.filter((a) => a.requireAck && !a.acks[userId] && a.authorId !== userId);
  const { published, readRate } = useMemo(() => {
    const own = mine.filter((a) => a.authorId === userId && a.status === "published");
    let reach = 0;
    let read = 0;
    for (const a of own) {
      const list = recipients(db, a.audience).filter((u) => u.id !== a.authorId);
      reach += list.length;
      read += list.filter((u) => a.reads[u.id]).length;
    }
    return { published: own, readRate: reach ? read / reach : null };
  }, [db, mine, userId]);

  return (
    <aside className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>{t("myStats")}</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-3 gap-2 text-center">
          <Stat value={unread} label={t("statUnread")} tone="text-brand-700" />
          <Stat value={toAck.length} label={t("statToAck")} tone="text-accent-700" />
          <Stat value={published.length} label={t("statPublished")} tone="text-ink-900" />
          {readRate != null && (
            <div className="col-span-3 mt-2 flex items-center gap-3 rounded-xl bg-sand-100 p-3 text-start">
              <ProgressRing value={readRate} size={48} stroke={5}>
                {f.pct(readRate)}
              </ProgressRing>
              <span className="text-sm text-ink-600">{t("statReadRate")}</span>
            </div>
          )}
        </CardContent>
      </Card>

      {toAck.length > 0 && (
        <Card className="ring-accent-200">
          <CardHeader>
            <CardTitle className="flex items-center gap-1.5 text-accent-700">
              <ShieldCheck className="size-4" />
              {t("toAck")}
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {toAck.slice(0, 4).map((a) => (
              <HighlightCard key={a.id} ann={a} userId={userId} />
            ))}
          </CardContent>
        </Card>
      )}

      {highlights.length > 0 && (
        <Card className="hidden lg:block">
          <CardHeader>
            <CardTitle className="flex items-center gap-1.5">
              <Sparkles className="size-4 text-accent-600" />
              {t("highlights")}
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {highlights.map((a) => (
              <HighlightCard key={a.id} ann={a} userId={userId} />
            ))}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-1.5">
            <CalendarDays className="size-4 text-violet-600" />
            {t("upcoming")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {upcoming.length === 0 ? (
            <p className="text-sm text-ink-500">{t("noUpcoming")}</p>
          ) : (
            <ul className="flex flex-col gap-1">
              {upcoming.map((a) =>
                a.event ? (
                  <li key={a.id}>
                    <Link href={viewHref(a.id)} className={cn("flex items-center gap-3 rounded-xl p-2 transition-colors hover:bg-ink-50")}>
                      <span className="flex size-11 shrink-0 flex-col items-center justify-center rounded-xl bg-violet-50 text-violet-700">
                        <span className="text-[10px] font-semibold uppercase leading-none">{f.monthShort(a.event.date)}</span>
                        <span className="text-base font-bold leading-tight tabular">{Number(a.event.date.slice(8, 10))}</span>
                      </span>
                      <span className="min-w-0">
                        <span className="line-clamp-1 text-sm font-medium text-ink-900">{l(a.title)}</span>
                        <span className="line-clamp-1 text-xs text-ink-500">
                          {a.event.start ? <bdi dir="ltr">{a.event.start}</bdi> : null}
                          {a.event.start && a.event.location.fr ? " · " : null}
                          {l(a.event.location)}
                        </span>
                      </span>
                    </Link>
                  </li>
                ) : null,
              )}
            </ul>
          )}
        </CardContent>
      </Card>
    </aside>
  );
}

function Stat({ value, label, tone }: { value: number; label: string; tone: string }) {
  return (
    <div className="rounded-xl bg-sand-100/70 px-1 py-2.5">
      <div className={cn("text-2xl font-bold tabular", tone)}>{value}</div>
      <div className="text-[11px] leading-tight text-ink-500">{label}</div>
    </div>
  );
}
