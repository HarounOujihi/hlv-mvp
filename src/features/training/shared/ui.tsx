"use client";

import { BookOpen, CalendarClock, MapPin, Users } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Avatar } from "@/components/ui/primitives";
import { StatusBadge, SiteChip } from "@/components/common/status";
import { useCollection } from "@/data/store";
import type { Category, Course, Session, SessionSlot, SessionStatus } from "@/domain/types";
import { useFmt, useL, useTranslations } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { CATEGORY_ICONS, categoryColor, coverStyle, href, personName } from "./lib";

/** Generated cover: gradient in the category colour + category icon + course code. */
export function CourseCover({ course, category, className, compact }: { course: Pick<Course, "id" | "code">; category: Category | undefined; className?: string; compact?: boolean }) {
  const Icon = CATEGORY_ICONS[category?.icon ?? ""] ?? BookOpen;
  return (
    <div className={cn("relative overflow-hidden text-white", compact ? "rounded-xl" : "rounded-t-2xl", className)} style={coverStyle(categoryColor(category), course.id)} aria-hidden>
      <Icon className={cn("absolute opacity-20", compact ? "-bottom-1 -end-1 size-10" : "-bottom-4 -end-3 size-28")} strokeWidth={1.25} />
      <div className={cn("relative flex h-full flex-col justify-between", compact ? "p-2" : "p-4")}>
        <span className={cn("inline-flex items-center justify-center rounded-xl bg-white/20 backdrop-blur-sm", compact ? "size-7" : "size-10")}>
          <Icon className={compact ? "size-4" : "size-5"} />
        </span>
        {!compact && (
          <span dir="ltr" className="self-start rounded-md bg-black/25 px-1.5 py-0.5 font-mono text-xs font-semibold tracking-wide">
            {course.code}
          </span>
        )}
      </div>
    </div>
  );
}

/** Validated seats vs capacity. */
export function FillGauge({ taken, capacity, min, className }: { taken: number; capacity: number; min?: number; className?: string }) {
  const t = useTranslations("training");
  const ratio = capacity > 0 ? Math.min(1, taken / capacity) : 0;
  const tone = taken >= capacity ? "bg-violet-500" : min != null && taken < min ? "bg-amber-500" : "bg-brand-500";
  return (
    <div className={cn("min-w-0", className)}>
      <div className="mb-1 flex items-center justify-between gap-2 text-xs">
        <span className="inline-flex items-center gap-1 text-ink-500">
          <Users className="size-3.5" />
          {t("fill.label")}
        </span>
        <span className="font-semibold text-ink-800 tabular">{t("fill.value", { taken, capacity })}</span>
      </div>
      <div className="relative h-2 overflow-hidden rounded-full bg-ink-100">
        <div className={cn("h-full rounded-full transition-[width] duration-500", tone)} style={{ width: `${ratio * 100}%` }} />
        {min != null && capacity > 0 && min < capacity && <span className="absolute inset-y-0 w-0.5 bg-ink-400/70" style={{ insetInlineStart: `${(min / capacity) * 100}%` }} />}
      </div>
    </div>
  );
}

/** Session summary card (list, course tab, dashboards). */
export function SessionCard({
  session, status, taken, nextSlot, alert, className,
}: {
  session: Session;
  status: SessionStatus;
  taken: number;
  nextSlot?: SessionSlot;
  alert?: ReactNode;
  className?: string;
}) {
  const courses = useCollection("courses");
  const categories = useCollection("categories");
  const trainers = useCollection("trainers");
  const l = useL();
  const f = useFmt();
  const t = useTranslations("training");
  const course = courses[session.courseId];
  const trainer = trainers[session.leadTrainerId];
  return (
    <Link
      href={href.session(session.id)}
      className={cn("group flex flex-col gap-3 rounded-2xl bg-white p-4 shadow-card ring-1 ring-ink-100 transition hover:-translate-y-0.5 hover:shadow-float active:scale-[0.99]", className)}
    >
      <div className="flex items-start gap-3">
        {course && <CourseCover course={course} category={categories[course.categoryId]} compact className="size-12 shrink-0" />}
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className="line-clamp-2 font-semibold leading-snug text-ink-900 group-hover:text-brand-700">{l(course?.title)}</p>
            <StatusBadge group="sessionStatus" value={status} className="shrink-0" />
          </div>
          <p className="mt-0.5 font-mono text-xs text-ink-500" dir="ltr">
            {session.code}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-ink-600">
        <SiteChip siteId={session.siteId} compact />
        <span className="inline-flex items-center gap-1">
          <CalendarClock className="size-3.5 text-ink-400" />
          <bdi>
            {f.dateShort(session.startDate)} → {f.dateShort(session.endDate)}
          </bdi>
        </span>
        {trainer && (
          <span className="inline-flex items-center gap-1.5">
            <Avatar name={personName(trainer)} color={trainer.avatarColor} size="xs" />
            {personName(trainer)}
          </span>
        )}
      </div>
      <FillGauge taken={taken} capacity={session.capacity} min={session.minParticipants} />
      {(nextSlot || alert) && (
        <div className="flex flex-wrap items-center gap-2">
          {nextSlot && (
            <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-800">
              <MapPin className="size-3" />
              {t("sessions.nextSlot")} · <bdi>{f.dateShort(nextSlot.date)} {nextSlot.start}</bdi>
            </span>
          )}
          {alert}
        </div>
      )}
    </Link>
  );
}

/** Coloured language coverage pill: "FR ✓ · EN ✓ · AR 60%". */
export function CoveragePills({ coverage }: { coverage: { fr: number; en: number; ar: number } }) {
  const f = useFmt();
  return (
    <span className="inline-flex items-center gap-1" dir="ltr">
      {(["fr", "en", "ar"] as const).map((lc) => {
        const v = coverage[lc];
        return (
          <span
            key={lc}
            className={cn(
              "rounded-full px-1.5 py-0.5 text-[11px] font-semibold uppercase ring-1 ring-inset",
              v >= 1 ? "bg-emerald-50 text-emerald-700 ring-emerald-200" : v > 0 ? "bg-amber-50 text-amber-800 ring-amber-200" : "bg-ink-50 text-ink-400 ring-ink-200",
            )}
          >
            {lc} {v >= 1 ? "✓" : f.pct(v)}
          </span>
        );
      })}
    </span>
  );
}
