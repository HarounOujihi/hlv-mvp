"use client";

import { AlertOctagon, BellOff, CalendarClock, CheckCheck, ChevronRight, FlaskConical, Hourglass, Info, Megaphone, TriangleAlert, type LucideIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useTranslations } from "use-intl";
import { FilterChips } from "@/components/common/controls";
import { EmptyState, PageHeader } from "@/components/common/page";
import { Button } from "@/components/ui/button";
import { useUser } from "@/data/auth";
import { mutateDB, useCollection } from "@/data/store";
import type { Id, Notification } from "@/domain/types";
import { today } from "@/lib/clock";
import { addDays, localParts } from "@/lib/dates";
import { useFmt, useMessageRef } from "@/lib/i18n";
import { cn, groupBy } from "@/lib/utils";

type Filter = "all" | "unread";

const SEVERITY = {
  info: { icon: Info, tile: "bg-sky-50 text-sky-600", bar: "bg-sky-500" },
  warning: { icon: TriangleAlert, tile: "bg-amber-50 text-amber-700", bar: "bg-amber-500" },
  critical: { icon: AlertOctagon, tile: "bg-rose-50 text-rose-600", bar: "bg-rose-500" },
} as const;

/** Type-specific icons; other types use the severity icon. */
const TYPE_ICONS: Partial<Record<string, LucideIcon>> = {
  announcement: Megaphone,
  "slot.reminder": CalendarClock,
  "leave.stale": Hourglass,
  demo: FlaskConical,
};

/** Read flags are per-user UI state, not business actions: they are not audited. */
function markRead(ids: Id[]): void {
  if (ids.length === 0) return;
  mutateDB((d) => {
    for (const id of ids) {
      const n = d.notifications[id];
      if (n) n.read = true;
    }
  });
}

export function NotificationsPage() {
  const t = useTranslations("org.notifications");
  const tc = useTranslations("common");
  const f = useFmt();
  const msg = useMessageRef();
  const router = useRouter();
  const user = useUser();
  const all = useCollection("notifications");
  const [filter, setFilter] = useState<Filter>("all");

  const mine = useMemo(() => Object.values(all).filter((n) => n.userId === user.id).sort((a, b) => b.at.localeCompare(a.at)), [all, user.id]);
  const unread = mine.filter((n) => !n.read);
  const shown = filter === "unread" ? unread : mine;
  const days = useMemo(() => groupBy(shown, (n) => localParts(Date.parse(n.at)).date), [shown]);
  const d0 = today();
  const dayLabel = (d: string) => (d === d0 ? tc("labels.today") : d === addDays(d0, -1) ? tc("labels.yesterday") : f.dateLong(d));

  const open = (n: Notification) => {
    markRead([n.id]);
    if (n.link) router.push(n.link);
  };

  return (
    <div className="mx-auto max-w-3xl animate-fade-in">
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle", { n: unread.length })}
        actions={
          unread.length > 0 && (
            <Button variant="secondary" onClick={() => markRead(unread.map((n) => n.id))}>
              <CheckCheck /> {tc("actions.markAllRead")}
            </Button>
          )
        }
      />
      <FilterChips<Filter>
        className="mb-4"
        value={filter}
        onChange={setFilter}
        options={[
          { value: "all", label: tc("labels.all"), count: mine.length },
          { value: "unread", label: t("unread"), count: unread.length },
        ]}
      />
      {shown.length === 0 ? (
        <EmptyState icon={<BellOff />} title={filter === "unread" ? t("allRead") : t("empty")} body={t("emptyHint")} />
      ) : (
        <div className="flex flex-col gap-6">
          {[...days.entries()].map(([day, list]) => (
            <section key={day}>
              <h2 className="sticky top-14 z-10 -mx-4 mb-2 bg-sand-100/90 px-4 py-1.5 text-xs font-semibold uppercase tracking-wide text-ink-500 backdrop-blur lg:top-0">{dayLabel(day)}</h2>
              <ul className="flex flex-col gap-2">
                {list.map((n) => {
                  const sev = SEVERITY[n.severity];
                  const Icon = TYPE_ICONS[n.type] ?? sev.icon;
                  return (
                    <li key={n.id} className="animate-fade-in">
                      <button
                        type="button"
                        onClick={() => open(n)}
                        className={cn(
                          "relative flex w-full items-start gap-3 overflow-hidden rounded-2xl p-4 text-start ring-1 transition active:scale-[0.99]",
                          n.read ? "bg-white/70 ring-ink-100" : "bg-white shadow-card ring-brand-100",
                        )}
                      >
                        {!n.read && <span className={cn("absolute inset-y-0 start-0 w-1", sev.bar)} />}
                        <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-xl", sev.tile)}>
                          <Icon className="size-5" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-start justify-between gap-2">
                            <span className={cn("text-sm", n.read ? "font-medium text-ink-700" : "font-semibold text-ink-900")}>{msg(n.title)}</span>
                            <span className="shrink-0 text-xs tabular text-ink-400">{f.time(n.at)}</span>
                          </span>
                          <span className="mt-0.5 line-clamp-2 block text-sm text-ink-500">{msg(n.body)}</span>
                        </span>
                        {n.link && <ChevronRight className="mt-2.5 size-4 shrink-0 text-ink-300 rtl:-scale-x-100" />}
                        {!n.read && <span className="sr-only">{t("unread")}</span>}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
