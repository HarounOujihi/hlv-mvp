"use client";

import { ArrowRight, Award, BellRing, BookOpen, CalendarClock, CheckCircle2, DoorOpen, LibraryBig, MapPin, PlayCircle, ScanLine } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { useTranslations } from "use-intl";
import { EmptyState, Section } from "@/components/common/page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ProgressRing } from "@/components/ui/primitives";
import { useUser } from "@/data/auth";
import { useScopedList } from "@/data/scoped";
import { useCollection, useDB } from "@/data/store";
import type { Lesson, LessonProgress, SessionSlot } from "@/domain/types";
import { useNow } from "@/lib/clock";
import { localParts, minutesOf, toHHmm } from "@/lib/dates";
import { useFmt, useL, useMessageRef } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { attendanceSite, useMyCertificates, useMyLearner } from "../hooks";
import { LessonIcon } from "../ui";
import { bucketOf, futureSlots, useMyProgress, useMyViews, type EnrollmentView } from "./data";

/** Check-in opens 15 min before the start and closes at the end of the slot. */
const CHECKIN_LEAD_MIN = 15;

export function LearnHomePage() {
  const t = useTranslations("lms.learn.home");
  const user = useUser();
  const learner = useMyLearner();
  const views = useMyViews();
  const progress = useMyProgress();
  const certs = useMyCertificates();
  const l = useL();
  const nowMs = useNow(30_000);

  const active = useMemo(() => views.filter((v) => bucketOf(v) === "progress" || bucketOf(v) === "upcoming"), [views]);

  const resume = useMemo(() => resumePoint(active, progress), [active, progress]);

  const next = useMemo(() => {
    const all = active.flatMap((v) => futureSlots(v.slots, nowMs).map((s) => ({ s, v })));
    return all.sort((a, b) => a.s.date.localeCompare(b.s.date) || a.s.start.localeCompare(b.s.start))[0];
  }, [active, nowMs]);

  if (!learner) return <EmptyState icon={<BookOpen />} title={t("noProfile")} />;

  return (
    <div className="animate-fade-in">
      <section className="relative -mx-4 -mt-5 mb-6 overflow-hidden bg-hero px-4 pb-16 pt-6 text-white sm:mx-0 sm:mt-0 sm:rounded-3xl sm:px-6">
        <div className="text-sm text-brand-100">{t("hello")}</div>
        <h1 className="text-2xl font-bold">{user.fullName.split(" ")[0]}</h1>
        <div className="mt-4 flex gap-6 text-sm">
          <HeroStat value={active.length} label={t("statActive")} />
          <HeroStat value={views.filter((v) => v.enrollment.status === "completed").length} label={t("statDone")} />
          <HeroStat value={certs.filter((c) => c.status === "issued").length} label={t("statCerts")} />
        </div>
      </section>

      <div className="-mt-16 mb-6 grid gap-4 lg:grid-cols-2">
        {resume?.lesson ? (
          <Link
            href={`/learn/lesson/?enrollment=${resume.v.enrollment.id}&lesson=${resume.lesson.id}`}
            className="group relative flex items-center gap-4 overflow-hidden rounded-3xl bg-white p-4 shadow-float ring-1 ring-ink-100 transition active:scale-[0.99] animate-slide-up sm:p-5"
          >
            <span className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-accent-500 text-white shadow-sm">
              <PlayCircle className="size-7" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold uppercase tracking-wide text-accent-600">{t("continue")}</div>
              <div className="truncate font-semibold text-ink-900">{l(resume.lesson.title)}</div>
              <div className="flex items-center gap-1.5 truncate text-sm text-ink-500">
                <LessonIcon type={resume.lesson.type} className="size-3.5" />
                {l(resume.v.course.title)}
              </div>
            </div>
            <ProgressRing value={resume.v.stats.progressPct} size={52}>
              {Math.round(resume.v.stats.progressPct * 100)}%
            </ProgressRing>
          </Link>
        ) : (
          <div className="flex items-center gap-4 rounded-3xl bg-white p-5 shadow-float ring-1 ring-ink-100 animate-slide-up">
            <span className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
              <LibraryBig className="size-7" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="font-semibold text-ink-900">{t("nothingToResume")}</div>
              <Link href="/learn/catalog/" className="text-sm font-medium text-brand-700">
                {t("browseCatalog")}
              </Link>
            </div>
          </div>
        )}
        {next ? <NextSlotCard slot={next.s} view={next.v} nowMs={nowMs} /> : null}
      </div>

      <Section
        title={t("myCourses")}
        actions={
          <Button asChild variant="link" size="sm">
            <Link href="/learn/courses/">{t("seeAll")}</Link>
          </Button>
        }
      >
        {active.length === 0 ? (
          <EmptyState icon={<BookOpen />} title={t("noCourses")} action={<Button asChild variant="secondary"><Link href="/learn/catalog/">{t("browseCatalog")}</Link></Button>} />
        ) : (
          <div className="scrollbar-none -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:px-0 lg:grid-cols-3">
            {active.map((v) => (
              <Link
                key={v.enrollment.id}
                href={`/learn/course/?enrollment=${v.enrollment.id}`}
                className="flex w-64 shrink-0 snap-start items-center gap-3 rounded-2xl bg-white p-4 shadow-card ring-1 ring-ink-100 transition hover:shadow-float sm:w-auto"
              >
                <ProgressRing value={v.stats.progressPct} size={60} stroke={6} color={v.stats.progressPct >= 1 ? "var(--color-emerald-500)" : undefined}>
                  {Math.round(v.stats.progressPct * 100)}%
                </ProgressRing>
                <div className="min-w-0">
                  <div className="line-clamp-2 text-sm font-semibold text-ink-900">{l(v.course.title)}</div>
                  <div className="mt-0.5 text-xs text-ink-500" dir="ltr">
                    {v.course.code}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </Section>

      <NotificationsPreview />
      {certs.length > 0 && (
        <Link href="/learn/certificates/" className="mb-6 flex items-center gap-3 rounded-2xl bg-gradient-to-br from-amber-50 to-white p-4 ring-1 ring-amber-100">
          <Award className="size-8 text-amber-500" />
          <span className="flex-1 font-medium text-ink-800">{t("certsCta", { n: certs.length })}</span>
          <ArrowRight className="size-4 text-ink-400 rtl:-scale-x-100" />
        </Link>
      )}
    </div>
  );
}

/** "Continuer": latest started lesson, else the first self-paced lesson not completed. */
function resumePoint(active: EnrollmentView[], progress: Map<string, LessonProgress>): { v: EnrollmentView; lesson: Lesson } | null {
  const started = active.flatMap((v) =>
    v.lessons.flatMap((lesson) => {
      const p = progress.get(`${v.enrollment.id}|${lesson.id}`);
      return p?.status === "in_progress" && p.startedAt ? [{ v, lesson, at: p.startedAt }] : [];
    }),
  );
  const latest = started.sort((a, b) => b.at.localeCompare(a.at))[0];
  if (latest) return { v: latest.v, lesson: latest.lesson };
  for (const v of active) {
    const lesson = v.lessons.find((x) => progress.get(`${v.enrollment.id}|${x.id}`)?.status !== "completed" && x.type !== "in_person" && x.type !== "live");
    if (lesson) return { v, lesson };
  }
  return null;
}

function HeroStat({ value, label }: { value: number; label: string }) {
  return (
    <div>
      <div className="text-2xl font-bold tabular">{value}</div>
      <div className="text-xs text-white/70">{label}</div>
    </div>
  );
}

function NextSlotCard({ slot, view, nowMs }: { slot: SessionSlot; view: EnrollmentView; nowMs: number }) {
  const t = useTranslations("lms.learn.home");
  const f = useFmt();
  const l = useL();
  const db = useDB();
  const attendance = useScopedList("attendance", "lms.learn", attendanceSite);
  const { date, minutes } = localParts(nowMs);
  const isToday = slot.date === date;
  const open = isToday && minutes >= minutesOf(slot.start) - CHECKIN_LEAD_MIN && minutes < minutesOf(slot.end);
  const mark = attendance.find((a) => a.slotId === slot.id && a.enrollmentId === view.enrollment.id);
  const checked = mark && (mark.status === "present" || mark.status === "late");
  const room = slot.roomId ? db.rooms[slot.roomId] : undefined;

  return (
    <div className={cn("rounded-3xl p-4 shadow-card ring-1 animate-slide-up sm:p-5", isToday ? "bg-brand-700 text-white ring-brand-800" : "bg-white ring-ink-100")}>
      <div className="flex items-start gap-3">
        <span className={cn("flex size-12 shrink-0 items-center justify-center rounded-2xl", isToday ? "bg-white/15" : "bg-brand-50 text-brand-600")}>
          <CalendarClock className="size-6" />
        </span>
        <div className="min-w-0 flex-1">
          <div className={cn("text-xs font-semibold uppercase tracking-wide", isToday ? "text-brand-100" : "text-brand-700")}>{isToday ? t("todaySlot") : t("nextSlot")}</div>
          <div className="truncate font-semibold">{l(view.course.title)}</div>
          <div className={cn("mt-0.5 flex flex-wrap items-center gap-x-3 text-sm", isToday ? "text-white/80" : "text-ink-500")}>
            <span>
              {isToday ? "" : `${f.dateShort(slot.date)} · `}
              <bdi dir="ltr">
                {slot.start}–{slot.end}
              </bdi>
            </span>
            {room && (
              <span className="inline-flex items-center gap-1">
                <DoorOpen className="size-3.5" />
                {l(room.name)}
              </span>
            )}
            {db.sites[slot.siteId] && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="size-3.5" />
                {l(db.sites[slot.siteId]?.name)}
              </span>
            )}
          </div>
        </div>
      </div>
      {isToday && (
        <div className="mt-4">
          {checked ? (
            <Badge tone="success" size="md" className="w-full justify-center py-2.5">
              <CheckCircle2 className="size-4" />
              {t("checkedIn", { time: f.time(mark.markedAt) })}
            </Badge>
          ) : (
            <Button asChild size="lg" block variant="accent" className={cn(!open && "pointer-events-none opacity-60")}>
              <Link href={`/learn/checkin/?slot=${slot.id}`} aria-disabled={!open}>
                <ScanLine />
                {t("imHere")}
              </Link>
            </Button>
          )}
          {!checked && !open && <p className="mt-2 text-center text-xs text-white/70">{t("checkinOpensAt", { time: toHHmm(minutesOf(slot.start) - CHECKIN_LEAD_MIN) })}</p>}
        </div>
      )}
    </div>
  );
}

function NotificationsPreview() {
  const t = useTranslations("lms.learn.home");
  const user = useUser();
  const notifications = useCollection("notifications");
  const msg = useMessageRef();
  const f = useFmt();
  const mine = useMemo(
    () =>
      Object.values(notifications)
        .filter((n) => n.userId === user.id)
        .sort((a, b) => b.at.localeCompare(a.at))
        .slice(0, 3),
    [notifications, user.id],
  );
  if (mine.length === 0) return null;
  return (
    <Section
      title={t("notifications")}
      actions={
        <Button asChild variant="link" size="sm">
          <Link href="/notifications/">{t("seeAll")}</Link>
        </Button>
      }
    >
      <ul className="flex flex-col gap-2">
        {mine.map((n) => (
          <li key={n.id}>
            <Link href={n.link} className="flex items-start gap-3 rounded-2xl bg-white p-3 ring-1 ring-ink-100">
              <span className={cn("mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full", n.read ? "bg-ink-100 text-ink-400" : "bg-accent-50 text-accent-600")}>
                <BellRing className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <div className={cn("truncate text-sm", n.read ? "text-ink-600" : "font-semibold text-ink-900")}>{msg(n.title)}</div>
                <div className="truncate text-xs text-ink-500">{msg(n.body)}</div>
              </div>
              <span className="shrink-0 text-xs text-ink-400">{f.relative(n.at)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Section>
  );
}
