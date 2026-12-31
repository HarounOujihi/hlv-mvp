"use client";

import { CalendarDays, Clock, GraduationCap, LibraryBig, Send, Target, Users } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { useTranslations } from "use-intl";
import { ConfirmSheet, FilterChips, SearchInput } from "@/components/common/controls";
import { EmptyState, NoResults, PageHeader } from "@/components/common/page";
import { SiteChip, StatusBadge } from "@/components/common/status";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useUser } from "@/data/auth";
import { useScopedList } from "@/data/scoped";
import { useCollection } from "@/data/store";
import { seatsTaken } from "@/domain/rules/training";
import type { Course, Session } from "@/domain/types";
import { useEnum, useFmt, useL } from "@/lib/i18n";
import { matches } from "@/lib/utils";
import { requestEnrollment } from "../actions";
import { useMyEnrollments, useMyLearner } from "../hooks";
import { CourseCover } from "../ui";

export function LearnCatalogPage() {
  const t = useTranslations("lms.learn.catalog");
  const l = useL();
  const learner = useMyLearner();
  const sessions = useScopedList("sessions", "lms.learn");
  const courses = useCollection("courses");
  const categories = useCollection("categories");
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("all");

  const offers = useMemo(() => {
    if (!learner) return [];
    const open = sessions.filter((s) => s.status === "open" && s.enrollmentOpen && s.siteId === learner.siteId && !s.companyId);
    const byCourse = new Map<string, Session[]>();
    for (const s of open) byCourse.set(s.courseId, [...(byCourse.get(s.courseId) ?? []), s]);
    return [...byCourse.entries()]
      .map(([courseId, list]) => ({ course: courses[courseId], sessions: list.sort((a, b) => a.startDate.localeCompare(b.startDate)) }))
      .filter((o): o is { course: Course; sessions: Session[] } => !!o.course && o.course.status === "published");
  }, [sessions, courses, learner]);

  const shown = offers.filter((o) => (cat === "all" || o.course.categoryId === cat) && matches(q, o.course.code, l(o.course.title), l(o.course.description)));
  const catOptions = [...new Set(offers.map((o) => o.course.categoryId))].map((id) => ({ value: id, label: l(categories[id]?.name), count: offers.filter((o) => o.course.categoryId === id).length }));

  if (!learner) return <EmptyState icon={<LibraryBig />} title={t("noProfile")} />;

  return (
    <div className="animate-fade-in">
      <PageHeader title={t("title")} subtitle={t("subtitle")}>
        <div className="flex flex-col gap-3">
          <SearchInput value={q} onChange={setQ} placeholder={t("search")} />
          {catOptions.length > 1 && <FilterChips value={cat} onChange={setCat} options={[{ value: "all", label: t("allCategories"), count: offers.length }, ...catOptions]} />}
        </div>
      </PageHeader>
      {offers.length === 0 ? (
        <EmptyState icon={<LibraryBig />} title={t("empty")} body={t("emptyBody")} />
      ) : shown.length === 0 ? (
        <NoResults />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {shown.map((o, i) => (
            <OfferCard key={o.course.id} course={o.course} sessions={o.sessions} delay={i} />
          ))}
        </div>
      )}
    </div>
  );
}

function OfferCard({ course, sessions, delay }: { course: Course; sessions: Session[]; delay: number }) {
  const t = useTranslations("lms.learn.catalog");
  const l = useL();
  const f = useFmt();
  const te = useEnum();
  const user = useUser();
  const learner = useMyLearner();
  const mine = useMyEnrollments();
  const enrollments = useScopedList("enrollments", "lms.learn");
  const [asking, setAsking] = useState<Session | null>(null);

  const request = (s: Session) => {
    if (!learner) return;
    const r = requestEnrollment(user, learner, s);
    if (!r.ok) return toast.error(t("forbidden"));
    toast.success(t("requested"));
  };

  return (
    <article className="flex flex-col overflow-hidden rounded-3xl bg-white shadow-card ring-1 ring-ink-100 animate-slide-up" style={{ animationDelay: `${delay * 50}ms` }}>
      <CourseCover course={course} className="h-32 rounded-none" />
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex flex-wrap gap-1.5">
          <Badge tone="brand">{te("modality", course.modality)}</Badge>
          <Badge>{te("level", course.level)}</Badge>
          <Badge>
            <Clock className="size-3" />
            {f.hours(course.durationHours)}
          </Badge>
        </div>
        <h3 className="text-lg font-semibold leading-snug text-ink-900">{l(course.title)}</h3>
        <p className="line-clamp-3 text-sm text-ink-600">{l(course.description)}</p>
        {course.objectives.length > 0 && (
          <ul className="flex flex-col gap-1 text-sm text-ink-600">
            {course.objectives.slice(0, 3).map((o, i) => (
              <li key={i} className="flex gap-2">
                <Target className="mt-0.5 size-3.5 shrink-0 text-accent-500" />
                <span className="line-clamp-1">{l(o)}</span>
              </li>
            ))}
          </ul>
        )}
        <div className="flex items-center gap-1.5 text-xs text-ink-500">
          <GraduationCap className="size-3.5" />
          {l(course.targetAudience)}
        </div>
        <div className="mt-auto flex flex-col gap-2 border-t border-ink-100 pt-3">
          {sessions.map((s) => {
            const left = Math.max(0, s.capacity - seatsTaken(enrollments, s.id));
            const own = mine.find((e) => e.sessionId === s.id && e.status !== "cancelled");
            return (
              <div key={s.id} className="flex items-center gap-3 rounded-2xl bg-sand-50 p-3">
                <CalendarDays className="size-5 shrink-0 text-brand-600" />
                <div className="min-w-0 flex-1 text-sm">
                  <div className="font-medium text-ink-900">
                    {f.dateShort(s.startDate)} → {f.dateShort(s.endDate)}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 text-xs text-ink-500">
                    <SiteChip siteId={s.siteId} compact />
                    <span className="inline-flex items-center gap-1">
                      <Users className="size-3" />
                      {t("seatsLeft", { n: left })}
                    </span>
                    {s.priceMillimes != null && <span>{f.tnd(s.priceMillimes)}</span>}
                  </div>
                </div>
                {own ? (
                  <StatusBadge group="enrollmentStatus" value={own.status} />
                ) : (
                  <Button size="sm" onClick={() => setAsking(s)} disabled={left === 0}>
                    {t("request")}
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      </div>
      <ConfirmSheet
        open={asking !== null}
        onOpenChange={(o) => !o && setAsking(null)}
        title={t("confirmTitle")}
        description={t("confirmBody", { course: l(course.title) })}
        confirmLabel={
          <>
            <Send className="size-4" />
            {t("request")}
          </>
        }
        onConfirm={() => {
          if (asking) request(asking);
        }}
      />
    </article>
  );
}
