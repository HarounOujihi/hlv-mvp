"use client";

import { Award, BookCheck, Building2, ListChecks, Mail, Phone, UsersRound } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo } from "react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Avatar, ProgressRing, Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/primitives";
import { Timeline, type TimelineItem } from "@/components/common/controls";
import { EmptyState, ForbiddenState, InfoList, InfoRow, NotFoundState, PageHeader } from "@/components/common/page";
import { SiteChip, StatusBadge } from "@/components/common/status";
import { useScopedRecord } from "@/data/scoped";
import { useDB, values } from "@/data/store";
import { statsFor } from "@/domain/rules/training";
import type { Learner } from "@/domain/types";
import { useEnum, useFmt, useL, useTranslations } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { useAuditLabel } from "../shared/audit";
import { href, personName } from "../shared/lib";
import { findDuplicates } from "./quick-create";

export function LearnerPage() {
  const params = useSearchParams();
  const res = useScopedRecord("learners", params.get("id"), "learner.read");
  if (res.status === "missing") return <NotFoundState backHref="/training/learners/" />;
  if (res.status === "forbidden") return <ForbiddenState />;
  return <LearnerView learner={res.record} />;
}

function LearnerView({ learner }: { learner: Learner }) {
  const t = useTranslations("training");
  const tc = useTranslations("common");
  const te = useEnum();
  const l = useL();
  const f = useFmt();
  const db = useDB();
  const label = useAuditLabel();
  const duplicates = useMemo(() => findDuplicates(db, learner, learner.id), [db, learner]);

  const history = useMemo(
    () =>
      values(db.enrollments)
        .filter((e) => e.learnerId === learner.id)
        .sort((a, b) => b.requestedAt.localeCompare(a.requestedAt))
        .map((e) => {
          const session = db.sessions[e.sessionId];
          const course = session ? db.courses[session.courseId] : undefined;
          return { e, session, course, stats: statsFor(db, e), cert: e.certificateId ? db.certificates[e.certificateId] : undefined };
        }),
    [db, learner.id],
  );
  const timeline: TimelineItem[] = useMemo(() => {
    const enrollmentIds = new Set(history.map((h) => h.e.id));
    const items: (TimelineItem & { at: string })[] = [];
    for (const h of history) {
      const code = h.session?.code ?? "";
      items.push({ id: `${h.e.id}-req`, at: h.e.requestedAt, title: t("learner.event.requested", { code }), meta: `${f.dateTime(h.e.requestedAt)} · ${te("enrollmentSource", h.e.source)}`, tone: "neutral" });
      if (h.e.validatedAt) items.push({ id: `${h.e.id}-val`, at: h.e.validatedAt, title: t("learner.event.validated", { code }), meta: f.dateTime(h.e.validatedAt), tone: "brand" });
      if (h.cert) items.push({ id: h.cert.id, at: h.cert.issuedAt, title: t("learner.event.certificate", { number: h.cert.number }), meta: f.dateTime(h.cert.issuedAt), tone: h.cert.status === "issued" ? "success" : "danger" });
    }
    for (const a of values(db.audit)) {
      if (!a.entityId || (a.entityId !== learner.id && !enrollmentIds.has(a.entityId))) continue;
      if (a.action === "enrollment.validate" || a.action === "certificate.issue") continue;
      items.push({ id: a.id, at: a.at, title: label(a.action), meta: `${f.dateTime(a.at)} · ${a.actorId ? (db.users[a.actorId]?.fullName ?? "") : ""}`, body: a.reason, tone: a.action.includes("cancel") ? "danger" : a.action.includes("waitlist") ? "warning" : "neutral" });
    }
    return items.sort((a, b) => b.at.localeCompare(a.at));
  }, [history, db.audit, learner.id, t, te, f, label, db.users]);

  const activity = useMemo(() => {
    const enrollmentIds = new Set(history.map((h) => h.e.id));
    const progress = values(db.lessonProgress)
      .filter((p) => enrollmentIds.has(p.enrollmentId) && p.status === "completed" && p.completedAt)
      .sort((a, b) => (b.completedAt ?? "").localeCompare(a.completedAt ?? ""))
      .slice(0, 8);
    const attempts = values(db.quizAttempts)
      .filter((q) => enrollmentIds.has(q.enrollmentId))
      .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))
      .slice(0, 8);
    return { progress, attempts };
  }, [db.lessonProgress, db.quizAttempts, history]);

  const completed = history.filter((h) => h.e.status === "completed").length;
  const certs = history.filter((h) => h.cert?.status === "issued").length;
  const att = history.map((h) => h.stats.attendancePct).filter((x): x is number => x != null);

  return (
    <>
      <PageHeader backHref="/training/learners/" eyebrow={te("learnerKind", learner.kind)} title={personName(learner)}>
        <div className="flex flex-wrap items-center gap-3">
          <Avatar name={personName(learner)} size="lg" />
          <div className="flex flex-col gap-1 text-sm text-ink-600">
            {learner.email && (
              <a href={`mailto:${learner.email}`} className="inline-flex items-center gap-1.5 hover:text-brand-700" dir="ltr">
                <Mail className="size-3.5" />
                {learner.email}
              </a>
            )}
            {learner.phone && (
              <a href={`tel:${learner.phone}`} className="inline-flex items-center gap-1.5 hover:text-brand-700" dir="ltr">
                <Phone className="size-3.5" />
                {learner.phone}
              </a>
            )}
          </div>
          <SiteChip siteId={learner.siteId} />
          {learner.companyId && (
            <Link href={href.company(learner.companyId)}>
              <Badge tone="accent">
                <Building2 className="size-3" />
                {db.companies[learner.companyId]?.name}
              </Badge>
            </Link>
          )}
        </div>
      </PageHeader>

      {duplicates.length > 0 && (
        <div className="mb-4 rounded-2xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">
          <p className="flex items-center gap-2 font-semibold">
            <UsersRound className="size-4" />
            {t("learners.duplicatesFound", { n: duplicates.length })}
          </p>
          <ul className="mt-1 flex flex-wrap gap-2">
            {duplicates.map((d) => (
              <li key={d.id}>
                <Link href={href.learner(d.id)} className="underline underline-offset-2">
                  {personName(d)}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mb-5 grid grid-cols-3 gap-2.5">
        <div className="rounded-2xl bg-white p-3 text-center shadow-card ring-1 ring-ink-100">
          <p className="text-2xl font-bold text-ink-900 tabular">{history.length}</p>
          <p className="text-xs text-ink-500">{t("learner.enrollments")}</p>
        </div>
        <div className="rounded-2xl bg-white p-3 text-center shadow-card ring-1 ring-ink-100">
          <p className="text-2xl font-bold text-emerald-600 tabular">{completed}</p>
          <p className="text-xs text-ink-500">{t("learners.completed")}</p>
        </div>
        <div className="rounded-2xl bg-white p-3 text-center shadow-card ring-1 ring-ink-100">
          <p className="text-2xl font-bold text-brand-700 tabular">{certs}</p>
          <p className="text-xs text-ink-500">{t("report.certificates")}</p>
        </div>
      </div>

      <Tabs defaultValue="history">
        <TabsList>
          <TabsTrigger value="history">{t("learner.tabs.history")}</TabsTrigger>
          <TabsTrigger value="timeline">{t("learner.tabs.timeline")}</TabsTrigger>
          <TabsTrigger value="lms">{t("learner.tabs.lms")}</TabsTrigger>
          <TabsTrigger value="profile">{t("learner.tabs.profile")}</TabsTrigger>
        </TabsList>
        <TabsContent value="history">
          {history.length === 0 ? (
            <EmptyState title={t("learner.noEnrollments")} />
          ) : (
            <ul className="grid gap-3 lg:grid-cols-2">
              {history.map(({ e, session, course, stats, cert }) => (
                <li key={e.id}>
                  <Link href={session ? href.session(session.id, "participants") : "#"} className="flex gap-3 rounded-2xl bg-white p-4 shadow-card ring-1 ring-ink-100 transition hover:ring-brand-200">
                    <ProgressRing value={stats.progressPct} size={52} stroke={5}>
                      {f.pct(stats.progressPct)}
                    </ProgressRing>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="line-clamp-2 font-semibold text-ink-900">{l(course?.title)}</p>
                        <StatusBadge group="enrollmentStatus" value={e.status} className="shrink-0" />
                      </div>
                      <p className="font-mono text-xs text-ink-500" dir="ltr">
                        {session?.code}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-ink-600">
                        <span>
                          {t("kpi.attendance")} <b className={cn("tabular", stats.attendancePct != null && stats.attendancePct < 0.8 ? "text-rose-600" : "text-ink-900")}>{f.pct(stats.attendancePct)}</b>
                        </span>
                        <span>
                          {t("kpi.score")} <b className="text-ink-900 tabular">{stats.bestScore ?? "—"}</b>
                        </span>
                        {cert && (
                          <span className="inline-flex items-center gap-1 text-emerald-700">
                            <Award className="size-3.5" />
                            <bdi className="font-mono">{cert.number}</bdi>
                          </span>
                        )}
                      </div>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </TabsContent>
        <TabsContent value="timeline">
          {timeline.length === 0 ? (
            <EmptyState title={t("history.empty")} />
          ) : (
            <Card>
              <CardContent>
                <Timeline items={timeline} />
              </CardContent>
            </Card>
          )}
        </TabsContent>
        <TabsContent value="lms">
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <BookCheck className="size-4 text-brand-600" />
                  {t("learner.lastLessons")}
                </CardTitle>
              </CardHeader>
              <CardContent>
                {activity.progress.length === 0 ? (
                  <p className="text-sm text-ink-500">{t("learner.noLms")}</p>
                ) : (
                  <ul className="flex flex-col gap-2">
                    {activity.progress.map((p) => (
                      <li key={p.id} className="flex items-center justify-between gap-2 text-sm">
                        <span className="truncate text-ink-800">{l(db.lessons[p.lessonId]?.title)}</span>
                        <span className="shrink-0 text-xs text-ink-500">{p.completedAt ? f.relative(p.completedAt) : ""}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <ListChecks className="size-4 text-brand-600" />
                  {t("learner.quizAttempts")}
                </CardTitle>
              </CardHeader>
              <CardContent>
                {activity.attempts.length === 0 ? (
                  <p className="text-sm text-ink-500">{t("learner.noLms")}</p>
                ) : (
                  <ul className="flex flex-col gap-2">
                    {activity.attempts.map((a) => (
                      <li key={a.id} className="flex items-center justify-between gap-2 text-sm">
                        <span className="truncate text-ink-800">{l(db.quizzes[a.quizId]?.title)}</span>
                        <span className="flex shrink-0 items-center gap-2">
                          <Badge tone={a.passed ? "success" : "danger"}>{a.score}</Badge>
                          <span className="text-xs text-ink-500">{f.date(a.submittedAt)}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>
        <TabsContent value="profile">
          <Card className="max-w-xl">
            <CardContent className="pt-2">
              <InfoList>
                <InfoRow label={t("learners.kind")}>{te("learnerKind", learner.kind)}</InfoRow>
                <InfoRow label={t("learners.gender")}>{te("gender", learner.gender)}</InfoRow>
                {learner.birthDate && <InfoRow label={t("learner.birthDate")}>{f.date(learner.birthDate)}</InfoRow>}
                <InfoRow label={tc("labels.site")}>
                  <SiteChip siteId={learner.siteId} />
                </InfoRow>
                <InfoRow label={t("learners.createdAt")}>{f.date(learner.createdAt)}</InfoRow>
                <InfoRow label={t("learner.account")}>{learner.userId ? t("learner.hasAccount") : t("learner.noAccount")}</InfoRow>
                <InfoRow label={t("trainer.documents")}>
                  <span className="text-ink-400">{t("trainer.noDocuments")}</span>
                </InfoRow>
                <InfoRow label={t("kpi.attendanceRate")}>{f.pct(att.length ? att.reduce((a, b) => a + b, 0) / att.length : null)}</InfoRow>
              </InfoList>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </>
  );
}
