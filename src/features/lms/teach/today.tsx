"use client";

import { ArrowRight, CalendarCheck2, CalendarClock, CheckCircle2, ClipboardList, Clock, DoorOpen, Lock, Play, QrCode, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo } from "react";
import { toast } from "sonner";
import { useTranslations } from "use-intl";
import { Stat } from "@/components/common/kpi";
import { EmptyState, PageHeader, Section } from "@/components/common/page";
import { SiteChip, StatusBadge } from "@/components/common/status";
import { Button } from "@/components/ui/button";
import { ProgressBar } from "@/components/ui/primitives";
import { useUser } from "@/data/auth";
import { useScopedList } from "@/data/scoped";
import { useDB } from "@/data/store";
import { slotMinutes } from "@/domain/rules/training";
import type { Attendance, Enrollment, SessionSlot } from "@/domain/types";
import { useNow } from "@/lib/clock";
import { localParts, monthOf, startOfWeek, addDays } from "@/lib/dates";
import { useFmt, useL } from "@/lib/i18n";
import { cn, sum } from "@/lib/utils";
import { startSlot } from "../actions";
import { attendanceSite, useMySlots, useMyTrainer } from "../hooks";
import { rosterOf, slotContext } from "../logic";
import { CourseCover } from "../ui";

export function TeachTodayPage() {
  const t = useTranslations("lms.teach.today");
  const user = useUser();
  const f = useFmt();
  const trainer = useMyTrainer();
  const slots = useMySlots();
  const enrollments = useScopedList("enrollments", "slot.teach");
  const attendance = useScopedList("attendance", "slot.teach", attendanceSite);
  const nowMs = useNow(30_000);
  const { date } = localParts(nowMs);

  const todays = slots.filter((s) => s.date === date && s.status !== "cancelled");
  const upcoming = slots.filter((s) => s.date > date && s.status === "scheduled").slice(0, 4);
  const weekStart = startOfWeek(date);
  const weekCount = slots.filter((s) => s.date >= weekStart && s.date <= addDays(weekStart, 6) && s.status !== "cancelled").length;
  const monthHours = sum(slots.filter((s) => s.status === "done" && monthOf(s.date) === monthOf(date)).map(slotMinutes)) / 60;

  if (!trainer) return <EmptyState icon={<CalendarClock />} title={t("noProfile")} />;

  return (
    <div className="animate-fade-in">
      <PageHeader eyebrow={f.dateLong(date)} title={t("greeting", { name: user.fullName.split(" ")[0] ?? user.fullName })} subtitle={t("subtitle", { n: todays.length })} />

      <div className="mb-6 grid grid-cols-3 gap-2 sm:gap-3">
        <Stat label={t("statToday")} value={todays.length} />
        <Stat label={t("statWeek")} value={weekCount} />
        <Stat label={t("statHours")} value={f.hours(monthHours)} />
      </div>

      {todays.length === 0 ? (
        <EmptyState icon={<CalendarCheck2 />} title={t("emptyTitle")} body={t("emptyBody")} className="mb-6" />
      ) : (
        <div className="mb-8 grid gap-4 lg:grid-cols-2">
          {todays.map((s, i) => (
            <SlotCard key={s.id} slot={s} enrollments={enrollments} attendance={attendance} delay={i} />
          ))}
        </div>
      )}

      <Section
        title={t("upcoming")}
        actions={
          <Button asChild variant="link" size="sm">
            <Link href="/teach/planning/">{t("seePlanning")}</Link>
          </Button>
        }
      >
        {upcoming.length === 0 ? (
          <p className="rounded-2xl bg-white/60 px-4 py-6 text-center text-sm text-ink-400 ring-1 ring-ink-100">{t("noUpcoming")}</p>
        ) : (
          <ul className="grid gap-2.5 sm:grid-cols-2">
            {upcoming.map((s) => (
              <UpcomingRow key={s.id} slot={s} />
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}

function UpcomingRow({ slot }: { slot: SessionSlot }) {
  const db = useDB();
  const l = useL();
  const f = useFmt();
  const { course, session } = slotContext(db, slot);
  return (
    <li>
      <Link href={`/teach/slot/?id=${slot.id}`} className="flex items-center gap-3 rounded-2xl bg-white p-3 shadow-card ring-1 ring-ink-100 transition hover:shadow-float active:scale-[0.99]">
        <div className="flex w-14 shrink-0 flex-col items-center rounded-xl bg-brand-50 py-1.5 text-brand-700">
          <span className="text-[11px] font-semibold uppercase">{f.weekdayShort(slot.date)}</span>
          <span className="text-lg font-bold tabular">{slot.date.slice(8)}</span>
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold text-ink-900">{course ? l(course.title) : "—"}</div>
          <div className="flex items-center gap-2 text-sm text-ink-500">
            <bdi dir="ltr" className="tabular">
              {slot.start}–{slot.end}
            </bdi>
            {session && <span className="truncate">· {session.code}</span>}
          </div>
        </div>
        <ArrowRight className="size-4 shrink-0 text-ink-300 rtl:-scale-x-100" />
      </Link>
    </li>
  );
}

function SlotCard({ slot, enrollments, attendance, delay }: { slot: SessionSlot; enrollments: Enrollment[]; attendance: Attendance[]; delay: number }) {
  const t = useTranslations("lms.teach");
  const db = useDB();
  const user = useUser();
  const l = useL();
  const router = useRouter();
  const { course, session, room } = slotContext(db, slot);
  const roster = useMemo(() => rosterOf(enrollments, slot.sessionId), [enrollments, slot.sessionId]);
  const marks = attendance.filter((a) => a.slotId === slot.id);
  const present = marks.filter((a) => a.status === "present" || a.status === "late").length;
  const href = `/teach/slot/?id=${slot.id}`;

  const start = () => {
    const res = startSlot(user, slot);
    if (!res.ok) return toast.error(t("slot.forbidden"));
    toast.success(t("slot.started"));
    router.push(href);
  };

  let cta;
  if (slot.status === "scheduled")
    cta = (
      <Button size="lg" block onClick={start}>
        <Play />
        {t("cta.start")}
      </Button>
    );
  else if (slot.status === "in_progress" && marks.length < roster.length)
    cta = (
      <div className="flex gap-2">
        <Button asChild size="lg" variant="accent" className="flex-1">
          <Link href={href}>
            <ClipboardList />
            {t("cta.rollCall")}
          </Link>
        </Button>
        <Button asChild size="lg" variant="secondary" aria-label={t("slot.qrMode")}>
          <Link href={`${href}&qr=1`}>
            <QrCode />
          </Link>
        </Button>
      </div>
    );
  else if (slot.status === "in_progress")
    cta = (
      <Button asChild size="lg" block>
        <Link href={href}>
          <Lock />
          {t("cta.close")}
        </Link>
      </Button>
    );
  else
    cta = (
      <Button asChild size="lg" block variant="secondary">
        <Link href={href}>
          <CheckCircle2 />
          {t("cta.summary")}
        </Link>
      </Button>
    );

  return (
    <article
      className={cn("overflow-hidden rounded-3xl bg-white shadow-card ring-1 ring-ink-100 animate-slide-up", slot.status === "in_progress" && "ring-2 ring-accent-300")}
      style={{ animationDelay: `${delay * 60}ms` }}
    >
      <div className="flex gap-4 p-4 sm:p-5">
        <div className="flex flex-col items-center justify-center rounded-2xl bg-ink-900 px-3 py-2.5 text-white" dir="ltr">
          <Clock className="mb-1 size-4 text-brand-300" />
          <span className="text-xl font-bold leading-none tabular">{slot.start}</span>
          <span className="mt-1 text-xs text-white/60 tabular">{slot.end}</span>
        </div>
        <div className="min-w-0 flex-1">
          <div className="mb-1 flex flex-wrap items-center gap-1.5">
            <StatusBadge group="slotStatus" value={slot.status} />
            {slot.status === "in_progress" && <span className="size-2 rounded-full bg-accent-500 animate-pulse-ring" />}
          </div>
          <h3 className="line-clamp-2 text-lg font-bold leading-snug text-ink-900">{course ? l(course.title) : "—"}</h3>
          <p className="mt-0.5 truncate text-sm text-ink-500">{l(slot.topic)}</p>
        </div>
        {course && <CourseCover course={course} compact className="hidden sm:flex" />}
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 pb-3 text-sm text-ink-600 sm:px-5">
        {room && (
          <span className="inline-flex items-center gap-1.5">
            <DoorOpen className="size-4 text-ink-400" />
            {l(room.name)}
          </span>
        )}
        <SiteChip siteId={slot.siteId} />
        <span className="inline-flex items-center gap-1.5">
          <Users className="size-4 text-ink-400" />
          {t("today.learners", { n: roster.length })}
        </span>
        {session && <span className="text-xs text-ink-400">{session.code}</span>}
      </div>
      {slot.status !== "scheduled" && (
        <div className="px-4 pb-3 sm:px-5">
          <div className="mb-1 flex justify-between text-xs text-ink-500">
            <span>{t("today.checkedIn", { n: present, total: roster.length })}</span>
          </div>
          <ProgressBar value={roster.length ? present / roster.length : 0} tone={slot.status === "done" ? "success" : "accent"} />
        </div>
      )}
      <div className="border-t border-ink-100 bg-sand-50 p-3 sm:px-5">{cta}</div>
    </article>
  );
}
