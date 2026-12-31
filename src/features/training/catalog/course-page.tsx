"use client";

import { Archive, CalendarPlus, Copy, Eye, Pencil, Rocket, Star, Target, Users } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/primitives";
import { Timeline } from "@/components/common/controls";
import { KpiCard } from "@/components/common/kpi";
import { EmptyState, ForbiddenState, InfoList, InfoRow, NotFoundState, PageHeader } from "@/components/common/page";
import { SiteChip, StatusBadge } from "@/components/common/status";
import { useUser } from "@/data/auth";
import { useScopedList, useScopedRecord } from "@/data/scoped";
import { useDB, values } from "@/data/store";
import { can } from "@/domain/permissions";
import { SEAT_STATUSES, seatsTaken } from "@/domain/rules/training";
import type { Course } from "@/domain/types";
import { today } from "@/lib/clock";
import { useEnum, useFmt, useL, useTranslations } from "@/lib/i18n";
import { LESSON_ICONS } from "../sessions/content-tabs";
import { useAuditLabel } from "../shared/audit";
import { effectiveStatus, evaluationSite, href, attendanceSite } from "../shared/lib";
import { CourseCover, CoveragePills, SessionCard } from "../shared/ui";
import { duplicateCourse, setCourseStatus } from "./actions";
import { LearnerPreview } from "./learner-preview";
import { bundleOf, languageCoverage, publishIssues, totalMinutes } from "./model";

export function CoursePage() {
  const params = useSearchParams();
  const res = useScopedRecord("courses", params.get("id"), "catalog.read");
  if (res.status === "missing") return <NotFoundState backHref="/training/catalog/" />;
  if (res.status === "forbidden") return <ForbiddenState />;
  return <CourseView course={res.record} />;
}

function CourseView({ course }: { course: Course }) {
  const t = useTranslations("training");
  const tc = useTranslations("common");
  const te = useEnum();
  const l = useL();
  const f = useFmt();
  const db = useDB();
  const user = useUser();
  const router = useRouter();
  const [preview, setPreview] = useState(false);
  const bundle = useMemo(() => bundleOf(db, course), [db, course]);
  const coverage = useMemo(() => languageCoverage(bundle), [bundle]);
  const issues = publishIssues(bundle);
  const manage = can(user, "catalog.manage");
  const category = db.categories[course.categoryId];

  const publish = () => {
    if (issues.length) {
      toast.error(t("editor.cannotPublish"), { description: issues.map((i) => t(`editor.issue.${i}`)).join(" · ") });
      return;
    }
    if (setCourseStatus(user, course, "published").ok) toast.success(t("course.published"));
  };
  const duplicate = () => {
    const id = duplicateCourse(user, course);
    if (id) {
      toast.success(t("course.duplicated"));
      router.push(href.courseEdit(id));
    }
  };

  return (
    <>
      <div className="-mx-4 -mt-4 mb-5 sm:mx-0 sm:mt-0">
        <CourseCover course={course} category={category} className="h-36 sm:h-44 sm:rounded-2xl" />
      </div>
      <PageHeader
        backHref="/training/catalog/"
        eyebrow={l(category?.name)}
        title={l(course.title)}
        actions={
          <>
            <Button size="sm" variant="secondary" onClick={() => setPreview(true)}>
              <Eye />
              {t("preview.action")}
            </Button>
            {manage && (
              <>
                <Button size="sm" variant="secondary" asChild>
                  <Link href={href.courseEdit(course.id)}>
                    <Pencil />
                    {tc("actions.edit")}
                  </Link>
                </Button>
                <Button size="sm" variant="ghost" onClick={duplicate}>
                  <Copy />
                  {t("course.duplicate")}
                </Button>
                {course.status === "draft" && (
                  <Button size="sm" onClick={publish}>
                    <Rocket />
                    {t("course.publish")}
                  </Button>
                )}
                {course.status === "published" && (
                  <Button size="sm" variant="ghost" onClick={() => setCourseStatus(user, course, "archived").ok && toast.success(t("course.archived"))}>
                    <Archive />
                    {t("course.archive")}
                  </Button>
                )}
                {course.status === "archived" && (
                  <Button size="sm" variant="secondary" onClick={() => setCourseStatus(user, course, "published").ok && toast.success(t("course.published"))}>
                    {t("course.restore")}
                  </Button>
                )}
              </>
            )}
            {course.status === "published" && can(user, "session.manage") && (
              <Button size="sm" asChild>
                <Link href={href.newSession({ course: course.id })}>
                  <CalendarPlus />
                  {t("sessions.new")}
                </Link>
              </Button>
            )}
          </>
        }
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-sm font-semibold text-ink-600" dir="ltr">
            {course.code}
          </span>
          <StatusBadge group="courseStatus" value={course.status} />
          <StatusBadge group="modality" value={course.modality} />
          <Badge>{te("level", course.level)}</Badge>
          <Badge>{f.hours(course.durationHours)}</Badge>
          <CoveragePills coverage={coverage} />
        </div>
      </PageHeader>

      <Tabs defaultValue="presentation">
        <TabsList>
          <TabsTrigger value="presentation">{t("course.tabs.presentation")}</TabsTrigger>
          <TabsTrigger value="program">{t("course.tabs.program")}</TabsTrigger>
          <TabsTrigger value="sessions">{t("course.tabs.sessions")}</TabsTrigger>
          <TabsTrigger value="stats">{t("course.tabs.stats")}</TabsTrigger>
          <TabsTrigger value="history">{t("course.tabs.history")}</TabsTrigger>
        </TabsList>
        <TabsContent value="presentation">
          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardContent className="flex flex-col gap-5">
                <p className="whitespace-pre-line text-ink-700">{l(course.description)}</p>
                <div>
                  <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-ink-900">
                    <Target className="size-4 text-brand-600" />
                    {t("course.objectives")}
                  </h3>
                  <ul className="flex flex-col gap-1.5">
                    {course.objectives.map((o, i) => (
                      <li key={i} className="flex gap-2 text-sm text-ink-700">
                        <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-brand-500" />
                        {l(o)}
                      </li>
                    ))}
                  </ul>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-2">
                <InfoList>
                  <InfoRow label={t("course.audience")}>{l(course.targetAudience)}</InfoRow>
                  <InfoRow label={t("course.prerequisites")}>{l(course.prerequisites) || tc("labels.none")}</InfoRow>
                  <InfoRow label={t("catalog.activity")}>{te("courseActivity", course.activity)}</InfoRow>
                  {course.priceMillimes != null && <InfoRow label={t("course.price")}>{f.tnd(course.priceMillimes)}</InfoRow>}
                  <InfoRow label={t("course.minAttendance")}>{course.minAttendancePct} %</InfoRow>
                  <InfoRow label={t("course.passingScore")}>{course.passingScore ?? "—"}</InfoRow>
                  <InfoRow label={t("course.template")}>{l(db.certificateTemplates[course.certificateTemplateId ?? ""]?.name) || "—"}</InfoRow>
                  <InfoRow label={tc("labels.sites")}>
                    <span className="flex flex-wrap justify-end gap-1">
                      {course.siteIds.map((s) => (
                        <SiteChip key={s} siteId={s} compact />
                      ))}
                    </span>
                  </InfoRow>
                </InfoList>
              </CardContent>
            </Card>
          </div>
        </TabsContent>
        <TabsContent value="program">
          <ProgramTree course={course} />
        </TabsContent>
        <TabsContent value="sessions">
          <CourseSessions course={course} />
        </TabsContent>
        <TabsContent value="stats">
          <CourseStats course={course} />
        </TabsContent>
        <TabsContent value="history">
          <CourseHistory course={course} />
        </TabsContent>
      </Tabs>
      {preview && <LearnerPreview bundle={bundle} open onOpenChange={setPreview} />}
    </>
  );
}

function ProgramTree({ course }: { course: Course }) {
  const t = useTranslations("training");
  const te = useEnum();
  const db = useDB();
  const l = useL();
  const f = useFmt();
  const b = useMemo(() => bundleOf(db, course), [db, course]);
  if (b.modules.length === 0) return <EmptyState title={t("course.noModules")} />;
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-ink-500">{t("course.programSummary", { modules: b.modules.length, lessons: b.lessons.length, duration: f.hours(totalMinutes(b.lessons) / 60) })}</p>
      {b.modules.map((m, i) => {
        const lessons = b.lessons.filter((x) => x.moduleId === m.id);
        return (
          <Card key={m.id}>
            <CardHeader>
              <div>
                <CardTitle>
                  <span className="me-2 text-brand-600 tabular">{i + 1}.</span>
                  {l(m.title)}
                </CardTitle>
                {m.description && <p className="mt-0.5 text-sm text-ink-500">{l(m.description)}</p>}
              </div>
              <Badge>{t("course.minutes", { n: totalMinutes(lessons) })}</Badge>
            </CardHeader>
            <CardContent className="pt-2">
              <ul className="flex flex-col">
                {lessons.map((lesson) => {
                  const Icon = LESSON_ICONS[lesson.type];
                  return (
                    <li key={lesson.id} className="flex items-center gap-3 border-s-2 border-ink-100 py-2 ps-3">
                      <Icon className="size-4 shrink-0 text-ink-500" />
                      <span className="min-w-0 flex-1 truncate text-sm text-ink-800">{l(lesson.title)}</span>
                      <span className="hidden text-xs text-ink-400 sm:inline">{te("lessonType", lesson.type)}</span>
                      {!lesson.required && <Badge>{t("course.optional")}</Badge>}
                      <span className="w-14 text-end text-xs text-ink-500 tabular">{t("course.minutes", { n: lesson.durationMin })}</span>
                    </li>
                  );
                })}
              </ul>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}

function CourseSessions({ course }: { course: Course }) {
  const t = useTranslations("training");
  const sessions = useScopedList("sessions", "session.read");
  const enrollments = useScopedList("enrollments", "session.read");
  const day = today();
  const mine = sessions.filter((s) => s.courseId === course.id).sort((a, b) => b.startDate.localeCompare(a.startDate));
  if (mine.length === 0) return <EmptyState title={t("course.noSessions")} />;
  const upcoming = mine.filter((s) => s.endDate >= day).reverse();
  const past = mine.filter((s) => s.endDate < day);
  return (
    <div className="flex flex-col gap-6">
      {(
        [
          { key: "upcoming", list: upcoming },
          { key: "past", list: past },
        ] as const
      ).map(({ key, list }) =>
        list.length ? (
          <section key={key}>
            <h3 className="mb-2 text-sm font-semibold text-ink-700">{t(`course.sessions.${key}`)}</h3>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {list.map((s) => (
                <SessionCard key={s.id} session={s} status={effectiveStatus(s, day)} taken={seatsTaken(enrollments, s.id)} />
              ))}
            </div>
          </section>
        ) : null,
      )}
    </div>
  );
}

function CourseStats({ course }: { course: Course }) {
  const t = useTranslations("training");
  const f = useFmt();
  const sessions = useScopedList("sessions", "session.read");
  const enrollments = useScopedList("enrollments", "session.read");
  const attendance = useScopedList("attendance", "session.read", attendanceSite);
  const evaluations = useScopedList("evaluations", "session.read", evaluationSite);
  const db = useDB();
  const stats = useMemo(() => {
    const ids = new Set(sessions.filter((s) => s.courseId === course.id).map((s) => s.id));
    const delivered = sessions.filter((s) => ids.has(s.id) && (s.status === "closed" || s.status === "completed")).length;
    const enr = enrollments.filter((e) => ids.has(e.sessionId) && SEAT_STATUSES[e.status]);
    const doneSlots = new Set(values(db.slots).filter((s) => ids.has(s.sessionId) && s.status === "done").map((s) => s.id));
    const att = attendance.filter((a) => doneSlots.has(a.slotId));
    const present = att.filter((a) => a.status === "present" || a.status === "late").length;
    const scores = enr.map((e) => e.finalScore).filter((s): s is number => s != null);
    const ev = evaluations.filter((e) => ids.has(e.sessionId));
    const completed = enr.filter((e) => e.status === "completed").length;
    const failed = enr.filter((e) => e.status === "failed").length;
    return {
      delivered,
      learners: new Set(enr.map((e) => e.learnerId)).size,
      attendance: att.length ? present / att.length : null,
      score: scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null,
      satisfaction: ev.length ? ev.reduce((a, e) => a + e.ratings.overall, 0) / ev.length : null,
      completion: completed + failed ? completed / (completed + failed) : null,
    };
  }, [sessions, enrollments, attendance, evaluations, db.slots, course.id]);
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
      <KpiCard label={t("stats.sessionsDelivered")} value={stats.delivered} icon={<Rocket />} />
      <KpiCard label={t("stats.learners")} value={stats.learners} icon={<Users />} tone="violet" />
      <KpiCard label={t("kpi.attendanceRate")} value={f.pct(stats.attendance)} tone="emerald" />
      <KpiCard label={t("kpi.completionRate")} value={f.pct(stats.completion)} tone="sky" />
      <KpiCard label={t("report.avgScore")} value={stats.score != null ? f.number(stats.score, 1) : "—"} tone="amber" />
      <KpiCard label={t("kpi.satisfaction")} value={stats.satisfaction != null ? `${f.number(stats.satisfaction, 1)}/5` : "—"} icon={<Star />} tone="accent" />
    </div>
  );
}

function CourseHistory({ course }: { course: Course }) {
  const t = useTranslations("training");
  const db = useDB();
  const f = useFmt();
  const label = useAuditLabel();
  const entries = values(db.audit)
    .filter((a) => a.entityType === "course" && a.entityId === course.id)
    .sort((a, b) => b.at.localeCompare(a.at));
  if (entries.length === 0) return <EmptyState title={t("history.empty")} />;
  return (
    <Card>
      <CardContent>
        <Timeline items={entries.map((a) => ({ id: a.id, title: label(a.action), meta: `${f.dateTime(a.at)} · ${a.actorId ? (db.users[a.actorId]?.fullName ?? "—") : t("history.system")}`, body: a.reason, tone: "brand" }))} />
      </CardContent>
    </Card>
  );
}
