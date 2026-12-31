"use client";

import { CalendarDays, ChevronLeft, ChevronRight, Clock } from "lucide-react";
import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { useTranslations } from "use-intl";
import { EmptyState } from "@/components/common/page";
import { StatusBadge } from "@/components/common/status";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/primitives";
import type { HHmm, ISODate, SlotStatus } from "@/domain/types";
import { today } from "@/lib/clock";
import { addDays, eachDay, startOfWeek } from "@/lib/dates";
import { useFmt } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export interface AgendaItem {
  id: string;
  date: ISODate;
  start: HHmm;
  end: HHmm;
  title: string;
  subtitle?: ReactNode;
  status: SlotStatus;
  color: string;
  href?: string;
}

/** Personal agenda: day strip + day list, or a week grid (plans/06 §C1 mobile pattern). */
export function Agenda({ items }: { items: AgendaItem[] }) {
  const t = useTranslations("lms.agenda");
  const f = useFmt();
  const [date, setDate] = useState<ISODate>(today);
  const [view, setView] = useState<"day" | "week">("day");
  const weekStart = startOfWeek(date);
  const days = eachDay(weekStart, addDays(weekStart, 6));
  const byDate = useMemo(() => {
    const m = new Map<ISODate, AgendaItem[]>();
    for (const it of [...items].sort((a, b) => a.start.localeCompare(b.start))) m.set(it.date, [...(m.get(it.date) ?? []), it]);
    return m;
  }, [items]);
  const now = today();

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" aria-label={t("prevWeek")} onClick={() => setDate(addDays(date, -7))}>
            <ChevronLeft className="rtl:-scale-x-100" />
          </Button>
          <span className="min-w-32 text-center text-sm font-semibold text-ink-800">{f.monthYear(date)}</span>
          <Button variant="ghost" size="icon" aria-label={t("nextWeek")} onClick={() => setDate(addDays(date, 7))}>
            <ChevronRight className="rtl:-scale-x-100" />
          </Button>
          {date !== now && (
            <Button variant="soft" size="sm" onClick={() => setDate(now)}>
              {t("today")}
            </Button>
          )}
        </div>
        <Segmented
          size="sm"
          value={view}
          onChange={setView}
          options={[
            { value: "day", label: t("day") },
            { value: "week", label: t("week") },
          ]}
        />
      </div>

      <div className="grid grid-cols-7 gap-1.5">
        {days.map((d) => {
          const count = byDate.get(d)?.length ?? 0;
          const active = d === date;
          return (
            <button
              key={d}
              type="button"
              onClick={() => {
                setDate(d);
                setView("day");
              }}
              className={cn(
                "flex min-h-16 flex-col items-center justify-center gap-0.5 rounded-2xl text-xs transition",
                active ? "bg-brand-600 text-white shadow-glow" : "bg-white text-ink-600 ring-1 ring-ink-100 hover:bg-ink-50",
                !active && d === now && "ring-2 ring-accent-300",
              )}
            >
              <span className={cn("font-medium", active ? "text-white/80" : "text-ink-400")}>{f.weekdayShort(d)}</span>
              <span className="text-lg font-bold tabular">{d.slice(8)}</span>
              <span className={cn("h-1.5 w-1.5 rounded-full", count ? (active ? "bg-white" : "bg-accent-500") : "bg-transparent")} />
            </button>
          );
        })}
      </div>

      {view === "day" ? (
        <DayList date={date} items={byDate.get(date) ?? []} />
      ) : (
        <div className="grid gap-3 md:grid-cols-7 md:gap-2">
          {days.map((d) => (
            <div key={d} className={cn("rounded-2xl p-2 md:min-h-48 md:bg-white/60 md:ring-1 md:ring-ink-100", d === now && "md:ring-accent-200")}>
              <div className={cn("mb-2 px-1 text-xs font-semibold", d === now ? "text-accent-600" : "text-ink-500")}>{f.dateShort(d)}</div>
              <div className="flex flex-col gap-1.5">
                {(byDate.get(d) ?? []).map((it) => (
                  <MiniItem key={it.id} item={it} />
                ))}
                {!byDate.get(d)?.length && <span className="hidden px-1 text-xs text-ink-300 md:block">—</span>}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function DayList({ date, items }: { date: ISODate; items: AgendaItem[] }) {
  const t = useTranslations("lms.agenda");
  const f = useFmt();
  if (items.length === 0) return <EmptyState icon={<CalendarDays />} title={t("empty")} body={f.dateLong(date)} />;
  return (
    <ol className="flex flex-col gap-2.5">
      {items.map((it) => {
        const body = (
          <div className={cn("flex gap-3 rounded-2xl bg-white p-3.5 shadow-card ring-1 ring-ink-100 transition animate-fade-in", it.status === "cancelled" && "opacity-60", it.href && "active:scale-[0.99] hover:shadow-float")}>
            <span className="w-1.5 shrink-0 rounded-full" style={{ background: it.color }} />
            <div className="flex w-14 shrink-0 flex-col text-sm tabular" dir="ltr">
              <span className="font-bold text-ink-900">{it.start}</span>
              <span className="text-ink-400">{it.end}</span>
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate font-semibold text-ink-900">{it.title}</div>
              {it.subtitle && <div className="mt-0.5 truncate text-sm text-ink-500">{it.subtitle}</div>}
            </div>
            <StatusBadge group="slotStatus" value={it.status} className="self-start" />
          </div>
        );
        return <li key={it.id}>{it.href ? <Link href={it.href}>{body}</Link> : body}</li>;
      })}
    </ol>
  );
}

function MiniItem({ item }: { item: AgendaItem }) {
  const body = (
    <div className={cn("rounded-xl bg-white px-2.5 py-2 text-xs shadow-soft ring-1 ring-ink-100", item.status === "cancelled" && "line-through opacity-60")} style={{ borderInlineStart: `3px solid ${item.color}` }}>
      <div className="flex items-center gap-1 font-semibold text-ink-500" dir="ltr">
        <Clock className="size-3" />
        {item.start}–{item.end}
      </div>
      <div className="mt-0.5 line-clamp-2 font-medium text-ink-900">{item.title}</div>
    </div>
  );
  return item.href ? <Link href={item.href}>{body}</Link> : body;
}
