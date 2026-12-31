"use client";

import { BookOpen, CalendarClock } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useTranslations } from "use-intl";
import { FilterChips } from "@/components/common/controls";
import { EmptyState, PageHeader } from "@/components/common/page";
import { SiteChip, StatusBadge } from "@/components/common/status";
import { ProgressBar } from "@/components/ui/primitives";
import { useEnum, useFmt, useL } from "@/lib/i18n";
import { CourseCover } from "../ui";
import { bucketOf, useMyViews, type Bucket, type EnrollmentView } from "./data";

const BUCKETS: Bucket[] = ["progress", "upcoming", "pending", "done"];

export function LearnCoursesPage() {
  const t = useTranslations("lms.learn.courses");
  const views = useMyViews();
  const [bucket, setBucket] = useState<Bucket | "all">("all");
  const list = bucket === "all" ? views : views.filter((v) => bucketOf(v) === bucket);
  return (
    <div className="animate-fade-in">
      <PageHeader title={t("title")} subtitle={t("subtitle", { n: views.length })} />
      <FilterChips
        className="mb-4"
        value={bucket}
        onChange={setBucket}
        options={[
          { value: "all" as const, label: t("all"), count: views.length },
          ...BUCKETS.map((b) => ({ value: b, label: t(`bucket.${b}`), count: views.filter((v) => bucketOf(v) === b).length })),
        ]}
      />
      {list.length === 0 ? (
        <EmptyState icon={<BookOpen />} title={t("empty")} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((v, i) => (
            <CourseCard key={v.enrollment.id} v={v} delay={i} />
          ))}
        </div>
      )}
    </div>
  );
}

function CourseCard({ v, delay }: { v: EnrollmentView; delay: number }) {
  const t = useTranslations("lms.learn.courses");
  const l = useL();
  const f = useFmt();
  const te = useEnum();
  const clickable = v.enrollment.status !== "pending" && v.enrollment.status !== "waitlisted";
  const body = (
    <div className="flex h-full flex-col overflow-hidden rounded-3xl bg-white shadow-card ring-1 ring-ink-100 transition hover:-translate-y-0.5 hover:shadow-float animate-slide-up" style={{ animationDelay: `${delay * 50}ms` }}>
      <CourseCover course={v.course} className="rounded-none" />
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex flex-wrap items-center gap-1.5">
          <StatusBadge group="enrollmentStatus" value={v.enrollment.status} />
          <SiteChip siteId={v.session.siteId} compact />
          <span className="text-xs text-ink-400">{te("modality", v.course.modality)}</span>
        </div>
        <h3 className="line-clamp-2 font-semibold text-ink-900">{l(v.course.title)}</h3>
        <div className="mt-auto flex flex-col gap-2">
          <div className="flex items-center justify-between text-xs text-ink-500">
            <span>{t("progress")}</span>
            <span className="font-semibold text-ink-800 tabular">{f.pct(v.stats.progressPct)}</span>
          </div>
          <ProgressBar value={v.stats.progressPct} tone={v.stats.progressPct >= 1 ? "success" : "brand"} />
          <div className="flex items-center justify-between text-xs text-ink-500">
            <span>{t("attendance")}</span>
            <span className="font-semibold text-ink-800 tabular">{f.pct(v.stats.attendancePct)}</span>
          </div>
          {v.nextSlot && (
            <div className="mt-1 flex items-center gap-1.5 rounded-xl bg-brand-50 px-2.5 py-1.5 text-xs font-medium text-brand-800">
              <CalendarClock className="size-3.5" />
              {t("next", { date: f.dateShort(v.nextSlot.date) })} · <bdi dir="ltr">{v.nextSlot.start}</bdi>
            </div>
          )}
        </div>
      </div>
    </div>
  );
  return clickable ? (
    <Link href={`/learn/course/?enrollment=${v.enrollment.id}`} className="block h-full">
      {body}
    </Link>
  ) : (
    body
  );
}
