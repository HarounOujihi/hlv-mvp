"use client";

import {
  ArrowDownRight, ArrowUpRight, Building2, CalendarClock, CheckCheck, ChevronRight, ClipboardCheck, Minus, Presentation, Target, UserCheck,
} from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo, useState, type ReactNode } from "react";
import { EmptyState, ForbiddenState, NotFoundState, PageHeader, Section } from "@/components/common/page";
import { StatusBadge } from "@/components/common/status";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { ProgressBar, ProgressRing, Segmented } from "@/components/ui/primitives";
import { useScope, useUser } from "@/data/auth";
import { useScopedRecord, type SiteOf } from "@/data/scoped";
import { useCollection, useDB, useFlags } from "@/data/store";
import { can } from "@/domain/permissions";
import {
  KPI_META, computeKpi, delta, expectedMinutes, kpiSeries, kpiTarget, lastMonths, periodOf, previousPeriod, targetStatus, type KpiKey, type PeriodKind,
} from "@/domain/rules/kpi";
import { SEAT_STATUSES } from "@/domain/rules/training";
import type { Id, Session } from "@/domain/types";
import { canAccess } from "@/features/nav/routes";
import { localParts, monthOf } from "@/lib/dates";
import { useFmt, useL, useTranslations } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { lastUpdates, sitesInScope } from "./executive-dashboard";
import { SynthesisCard, useInsightContext } from "./insight-ui";
import { KpiTile, useKpiFormat, useKpiLabel } from "./kpi-ui";
import { ActivityFilter, activitiesOf, useDemoToday, usePeriodLabel, type ActivityFilterValue } from "./period";

const SITE_OF: SiteOf<"sites"> = (s) => s.id;

const TARGET_KPIS: KpiKey[] = ["trn.fill_rate", "trn.sessions_delivered", "trn.learners_trained", "trn.satisfaction", "trn.attendance_rate", "hr.absence_rate", "hr.presence_rate"];

export function SiteDashboard() {
  const params = useSearchParams();
  const t = useTranslations("dashboard");
  const sites = useCollection("sites");
  const scope = useScope("dashboard.site");
  const inScopeIds = useMemo(() => sitesInScope(sites, scope), [sites, scope]);
  const id = params.get("id") ?? inScopeIds.find((s) => sites[s]?.status === "active") ?? inScopeIds[0] ?? null;
  const rec = useScopedRecord("sites", id, "dashboard.site", SITE_OF);
  if (!id) return <EmptyState icon={<Building2 />} title={t("noScope")} />;
  if (rec.status === "missing") return <NotFoundState backHref="/home/" />;
  if (rec.status === "forbidden") return <ForbiddenState />;
  return <SiteBoard siteId={id} siblings={inScopeIds.filter((s) => sites[s]?.status === "active" || s === id)} />;
}

type Approvals = { leave: number; corrections: number; enrollments: number };

function SiteBoard({ siteId, siblings }: { siteId: Id; siblings: Id[] }) {
  const t = useTranslations("dashboard");
  const db = useDB();
  const user = useUser();
  const flags = useFlags();
  const l = useL();
  const f = useFmt();
  const fmt = useKpiFormat();
  const label = useKpiLabel();
  const periodLabel = usePeriodLabel();
  const { now, asOf } = useDemoToday();
  const [kind, setKind] = useState<PeriodKind>("month");
  const [activity, setActivity] = useState<ActivityFilterValue>("all");
  const period = useMemo(() => periodOf(kind, asOf), [kind, asOf]);
  const previous = useMemo(() => previousPeriod(period), [period]);
  const site = db.sites[siteId];
  const sites = useMemo(() => new Set([siteId]), [siteId]);

  const allowed = {
    training: can(user, "session.read", siteId),
    time: can(user, "time.read", siteId),
    trainerCost: can(user, "trainer.read", siteId) || can(user, "payroll.read", siteId),
    payroll: can(user, "payroll.read", siteId),
  };

  const today = useMemo(() => {
    const slots = allowed.training
      ? Object.values(db.slots)
          .filter((s) => s.siteId === siteId && s.date === asOf && (activity === "all" || db.sessions[s.sessionId]?.activity === activity))
          .sort((a, b) => a.start.localeCompare(b.start))
      : [];
    const slotIds = new Set(slots.map((s) => s.id));
    const sessionIds = new Set(slots.map((s) => s.sessionId));
    const records = new Map<Id, number>();
    const marked = new Set<Id>();
    for (const a of Object.values(db.attendance)) {
      if (!slotIds.has(a.slotId)) continue;
      marked.add(a.slotId);
      if (a.status === "present" || a.status === "late") records.set(a.slotId, (records.get(a.slotId) ?? 0) + 1);
    }
    const seats = new Map<Id, number>();
    for (const e of Object.values(db.enrollments)) if (sessionIds.has(e.sessionId) && SEAT_STATUSES[e.status]) seats.set(e.sessionId, (seats.get(e.sessionId) ?? 0) + 1);
    let expected = 0;
    let present = 0;
    if (allowed.time) {
      const clockedIn = new Set(Object.values(db.timeEntries).filter((te) => te.siteId === siteId && te.date === asOf && te.clockIn).map((te) => te.employeeId));
      for (const e of Object.values(db.employees)) {
        if (e.siteId !== siteId || e.status === "left" || expectedMinutes(db, e, asOf) === 0) continue;
        expected++;
        if (clockedIn.has(e.id)) present++;
      }
    }
    return { slots, records, marked, seats, expected, present };
  }, [db, siteId, asOf, activity, allowed.training, allowed.time]);

  const approvals = useMemo<Approvals>(
    () => ({
      leave:
        can(user, "leave.approve.site", siteId) || can(user, "leave.approve.hr", siteId)
          ? Object.values(db.leaveRequests).filter((r) => r.siteId === siteId && (r.status === "submitted" || r.status === "manager_approved")).length
          : 0,
      corrections: can(user, "time.correct.approve", siteId) || can(user, "time.correct.request", siteId)
        ? Object.values(db.timeEntries).filter((e) => e.siteId === siteId && e.corrections.some((c) => c.status === "pending")).length
        : 0,
      enrollments: can(user, "enrollment.manage", siteId) ? Object.values(db.enrollments).filter((e) => e.siteId === siteId && e.status === "pending").length : 0,
    }),
    [db, user, siteId],
  );
  const approvalsTotal = approvals.leave + approvals.corrections + approvals.enrollments;

  const sessions = useMemo(() => {
    if (!allowed.training) return { ongoing: [], upcoming: [] };
    const enrollments = Object.values(db.enrollments);
    const list = Object.values(db.sessions).filter((s) => s.siteId === siteId && (activity === "all" || s.activity === activity));
    const seats = (s: Session) => enrollments.filter((e) => e.sessionId === s.id && SEAT_STATUSES[e.status]).length;
    const ongoing = list
      .filter((s) => s.status === "ongoing")
      .map((s) => {
        const slots = Object.values(db.slots).filter((x) => x.sessionId === s.id && x.status !== "cancelled");
        const done = new Set(slots.filter((x) => x.status === "done").map((x) => x.id));
        const att = Object.values(db.attendance).filter((a) => a.sessionId === s.id && done.has(a.slotId));
        const ok = att.filter((a) => a.status === "present" || a.status === "late").length;
        return { s, progress: slots.length ? done.size / slots.length : 0, attendance: att.length ? ok / att.length : null, seats: seats(s) };
      });
    const upcoming = list
      .filter((s) => (s.status === "open" || s.status === "full" || s.status === "planned") && s.startDate >= asOf)
      .sort((a, b) => a.startDate.localeCompare(b.startDate))
      .map((s) => ({ s, seats: seats(s) }));
    return { ongoing, upcoming };
  }, [db, siteId, asOf, activity, allowed.training]);

  const kpis = useMemo(() => {
    const activities = activitiesOf(activity);
    const q = { ...period, asOf, sites, activities };
    const months = lastMonths(monthOf(period.to > asOf ? asOf : period.to), 6);
    const row = (key: KpiKey) => ({
      key,
      current: computeKpi(db, key, q),
      previous: computeKpi(db, key, { ...previous, asOf, sites, activities }),
      // Targets cover all activities: not comparable once training KPIs are filtered.
      target: activities && KPI_META[key].domain === "training" ? null : kpiTarget(db, key, sites, period),
      spark: kpiSeries(db, key, { asOf, sites, activities }, months).map((r) => r.value),
    });
    return {
      presence: allowed.time ? [row("hr.presence_rate"), row("hr.absence_rate"), row("hr.open_anomalies")] : [],
      costs: [...(allowed.trainerCost ? [row("trn.trainer_cost")] : []), ...(allowed.payroll ? [row("hr.payroll_cost_validated")] : [])],
      targets: TARGET_KPIS.filter((k) => (KPI_META[k].domain === "hr" ? allowed.time : allowed.training)).map(row),
      updates: lastUpdates(db, sites),
    };
  }, [db, period, previous, asOf, sites, activity, allowed.time, allowed.trainerCost, allowed.payroll, allowed.training]);

  const insightCtx = useInsightContext(period, asOf, siteId);
  const courses = db.courses;
  const trainers = db.trainers;
  const rooms = db.rooms;
  const link = (href: string) => canAccess(user, href, flags);
  const nowTime = localParts(now).time;

  if (!site) return <NotFoundState />;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow={<bdi>{site.code}</bdi>}
        title={l(site.name)}
        subtitle={`${l(site.city)} · ${t("dataAsOf", { date: f.dateTime(now) })}`}
        actions={<Segmented size="sm" value={kind} onChange={setKind} options={[{ value: "month", label: t("site.thisMonth") }, { value: "last_month", label: t("site.lastMonth") }]} />}
      >
        {siblings.length > 1 && (
          <div className="scrollbar-none -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
            {siblings.map((id) => (
              <Link
                key={id}
                href={`/dashboard/site/?id=${id}`}
                className={cn(
                  "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium transition",
                  id === siteId ? "bg-ink-900 text-white" : "bg-white text-ink-600 ring-1 ring-inset ring-ink-200 hover:bg-ink-50",
                )}
              >
                <span className="size-2 rounded-full" style={{ background: db.sites[id]?.color }} />
                {l(db.sites[id]?.name)}
              </Link>
            ))}
          </div>
        )}
        {site.status === "inactive" && <Badge tone="neutral" className="mt-2">{t("site.inactive")}</Badge>}
        {allowed.training && <ActivityFilter value={activity} onChange={setActivity} className="mt-3" />}
      </PageHeader>

      {/* Today strip */}
      <Section title={t("site.today", { date: f.dateLong(asOf) })}>
        <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-3">
          {allowed.training && (
            <TodayTile icon={<CalendarClock />} tone="bg-brand-50 text-brand-700" label={t("site.slotsToday")} value={f.number(today.slots.length)} hint={t("site.slotsMarked", { n: today.marked.size, total: today.slots.length })} />
          )}
          {allowed.time && (
            <div className="flex items-center gap-3 rounded-2xl bg-white p-4 shadow-card ring-1 ring-ink-100">
              <ProgressRing value={today.expected ? today.present / today.expected : 0} size={52}>
                {f.pct(today.expected ? today.present / today.expected : null)}
              </ProgressRing>
              <div className="min-w-0">
                <p className="text-sm font-medium text-ink-600">{t("site.presentToday")}</p>
                <p className="text-xl font-bold text-ink-900 tabular" dir="ltr">
                  {today.present} / {today.expected}
                </p>
              </div>
            </div>
          )}
          <TodayTile
            icon={<ClipboardCheck />}
            tone={approvalsTotal ? "bg-accent-50 text-accent-700" : "bg-emerald-50 text-emerald-700"}
            label={t("site.pendingApprovals")}
            value={f.number(approvalsTotal)}
            hint={t("site.approvalsDetail", approvals)}
            href="/validations/"
          />
        </div>
      </Section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="flex flex-col gap-6 lg:col-span-2">
          {allowed.training && (
            <Section title={t("site.slotsTitle")}>
              {today.slots.length === 0 ? (
                <EmptyState icon={<CalendarClock />} title={t("site.noSlots")} />
              ) : (
                <ul className="flex flex-col gap-2.5">
                  {today.slots.map((s) => {
                    const session = db.sessions[s.sessionId];
                    const course = session ? courses[session.courseId] : undefined;
                    const trainer = trainers[s.trainerId];
                    const room = s.roomId ? rooms[s.roomId] : undefined;
                    const started = s.start <= nowTime || s.status !== "scheduled";
                    const marked = today.marked.has(s.id);
                    const body = (
                      <div className="flex items-start gap-3">
                        <div className="flex w-14 shrink-0 flex-col items-center rounded-xl bg-ink-50 py-1.5 text-xs font-semibold text-ink-700 tabular" dir="ltr">
                          <span>{s.start}</span>
                          <span className="text-ink-400">{s.end}</span>
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold text-ink-900">{course ? l(course.title) : l(s.topic)}</p>
                          <p className="truncate text-xs text-ink-500">
                            <bdi>{session?.code}</bdi>
                            {trainer && ` · ${trainer.firstName} ${trainer.lastName}`}
                            {room && ` · ${l(room.name)}`}
                          </p>
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            <StatusBadge group="slotStatus" value={s.status} />
                            {s.status !== "cancelled" &&
                              (marked ? (
                                <Badge tone="success">{t("site.attendanceTaken", { n: today.records.get(s.id) ?? 0, total: today.seats.get(s.sessionId) ?? 0 })}</Badge>
                              ) : started ? (
                                <Badge tone="warning" dot>{t("site.attendanceMissing")}</Badge>
                              ) : (
                                <Badge tone="neutral">{t("site.attendanceLater")}</Badge>
                              ))}
                          </div>
                        </div>
                      </div>
                    );
                    return (
                      <li key={s.id} className="animate-fade-in">
                        <MaybeLink href={`/training/session/?id=${s.sessionId}`} className="block rounded-2xl bg-white p-3.5 shadow-card ring-1 ring-ink-100 transition hover:shadow-float">
                          {body}
                        </MaybeLink>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Section>
          )}

          {allowed.training && (
            <Section title={t("site.ongoingTitle")}>
              {sessions.ongoing.length === 0 ? (
                <EmptyState icon={<Presentation />} title={t("site.noOngoing")} />
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {sessions.ongoing.map(({ s, progress, attendance, seats }) => {
                    const course = courses[s.courseId];
                    return (
                      <MaybeLink key={s.id} href={`/training/session/?id=${s.id}`} className="flex flex-col gap-3 rounded-2xl bg-white p-4 shadow-card ring-1 ring-ink-100 transition hover:shadow-float">
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-ink-900">{course ? l(course.title) : s.code}</p>
                          <p className="text-xs text-ink-500">
                            <bdi>{s.code}</bdi> · {t("site.learners", { n: seats })}
                          </p>
                        </div>
                        <div>
                          <div className="mb-1 flex justify-between text-xs text-ink-500">
                            <span>{t("site.progress")}</span>
                            <span className="font-semibold text-ink-800 tabular">{f.pct(progress)}</span>
                          </div>
                          <ProgressBar value={progress} />
                        </div>
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-ink-500">{t("site.attendance")}</span>
                          <Badge tone={attendance == null ? "neutral" : attendance >= 0.8 ? "success" : attendance >= 0.7 ? "warning" : "danger"}>{f.pct(attendance)}</Badge>
                        </div>
                      </MaybeLink>
                    );
                  })}
                </div>
              )}
            </Section>
          )}

          {allowed.training && (
            <Section title={t("site.enrolTitle")} description={t("site.enrolHint")}>
              {sessions.upcoming.length === 0 ? (
                <EmptyState icon={<UserCheck />} title={t("site.noUpcoming")} />
              ) : (
                <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 xl:grid-cols-3">
                  {sessions.upcoming.map(({ s, seats }) => {
                    const fill = s.capacity ? seats / s.capacity : 0;
                    const under = seats < s.minParticipants;
                    return (
                      <MaybeLink
                        key={s.id}
                        href={`/training/session/?id=${s.id}`}
                        className={cn("flex items-center gap-3 rounded-2xl bg-white p-3.5 shadow-card ring-1 transition hover:shadow-float", under ? "ring-rose-200" : "ring-ink-100")}
                      >
                        <ProgressRing value={fill} size={56} color={under ? "var(--color-rose-500)" : fill >= 0.75 ? "var(--color-emerald-500)" : "var(--color-amber-500)"}>
                          {f.pct(fill)}
                        </ProgressRing>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-ink-900">{l(courses[s.courseId]?.title) || s.code}</p>
                          <p className="text-xs text-ink-500 tabular">
                            {t("site.seats", { n: seats, capacity: s.capacity })} · {f.dateShort(s.startDate)}
                          </p>
                          {under && <Badge tone="danger" className="mt-1">{t("site.underMin", { min: s.minParticipants })}</Badge>}
                        </div>
                      </MaybeLink>
                    );
                  })}
                </div>
              )}
            </Section>
          )}
        </div>

        <div className="flex flex-col gap-6">
          <SynthesisCard ctx={insightCtx} />
          {kpis.presence.length > 0 && (
            <Section title={t("site.presenceTitle", { period: periodLabel(period) })}>
              <div className="grid gap-3">
                {kpis.presence.map((k, i) => (
                  <KpiTile key={k.key} kpiKey={k.key} current={k.current} previous={k.previous} target={k.target} spark={k.spark} index={i} lastUpdate={kpis.updates.hr} activityUnaffected={activity !== "all"} />
                ))}
              </div>
            </Section>
          )}
          {kpis.costs.length > 0 && (
            <Section title={t("site.costsTitle")} description={t("site.costsHint")}>
              <div className="grid gap-3">
                {kpis.costs.map((k, i) => (
                  <KpiTile
                    key={k.key}
                    kpiKey={k.key}
                    current={k.current}
                    previous={k.previous}
                    target={k.target}
                    spark={k.spark}
                    index={i + 3}
                    activityUnaffected={activity !== "all" && KPI_META[k.key].domain === "hr"}
                  />
                ))}
              </div>
            </Section>
          )}
        </div>
      </div>

      {kpis.targets.length > 0 && (
        <Section title={t("site.targetsTitle")} description={t("site.targetsHint")}>
          <Card>
            <CardHeader className="pb-0">
              <div className="flex items-center gap-2 text-ink-500">
                <Target className="size-4" />
                <CardDescription className="mt-0">{periodLabel(period)}</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <ul className="divide-y divide-ink-100">
                {kpis.targets.map((k) => {
                  const st = targetStatus(k.key, k.current.value, k.target);
                  const d = delta(k.current.value, k.previous.value);
                  const good = d == null || d === 0 ? null : d > 0 === KPI_META[k.key].higherIsBetter;
                  return (
                    <li key={k.key} className="flex min-h-14 flex-wrap items-center gap-x-4 gap-y-1 py-2.5">
                      <span className="flex min-w-0 flex-1 items-center gap-2 text-sm font-medium text-ink-800">
                        <span className={cn("size-2.5 shrink-0 rounded-full", st === "ok" ? "bg-emerald-500" : st === "warn" ? "bg-amber-500" : st === "crit" ? "bg-rose-500" : "bg-ink-200")} />
                        {label(k.key)}
                      </span>
                      <span className="w-24 text-end text-sm font-semibold text-ink-900 tabular">{fmt(k.key, k.current.value)}</span>
                      <span className="w-28 text-end text-xs text-ink-500 tabular">{k.target != null ? t("card.target", { value: fmt(k.key, k.target) }) : t("site.noTarget")}</span>
                      <span className={cn("inline-flex w-20 items-center justify-end gap-0.5 text-xs font-semibold tabular", good == null ? "text-ink-400" : good ? "text-emerald-600" : "text-rose-600")}>
                        {d == null ? <Minus className="size-3.5" /> : d > 0 ? <ArrowUpRight className="size-3.5" /> : <ArrowDownRight className="size-3.5" />}
                        {d == null ? "—" : f.pct(Math.abs(d))}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </CardContent>
          </Card>
        </Section>
      )}

      {link("/validations/") && approvalsTotal > 0 && (
        <Link href="/validations/" className="flex items-center gap-3 rounded-2xl bg-accent-50 p-4 text-accent-800 ring-1 ring-accent-200 lg:hidden">
          <CheckCheck className="size-5" />
          <span className="flex-1 text-sm font-semibold">{t("site.openValidations", { n: approvalsTotal })}</span>
          <ChevronRight className="size-4 rtl:-scale-x-100" />
        </Link>
      )}
    </div>
  );
}

/** Link when the user may open the destination, plain block otherwise (no dead links). */
function MaybeLink({ href, className, children }: { href: string; className?: string; children: ReactNode }) {
  const user = useUser();
  const flags = useFlags();
  return canAccess(user, href, flags) ? (
    <Link href={href} className={className}>
      {children}
    </Link>
  ) : (
    <div className={className}>{children}</div>
  );
}

function TodayTile({ icon, tone, label, value, hint, href }: { icon: ReactNode; tone: string; label: string; value: string; hint?: string; href?: string }) {
  const body = (
    <>
      <span className={cn("flex size-11 shrink-0 items-center justify-center rounded-2xl [&_svg]:size-5", tone)}>{icon}</span>
      <div className="min-w-0">
        <p className="text-sm font-medium text-ink-600">{label}</p>
        <p className="text-xl font-bold text-ink-900 tabular">{value}</p>
        {hint && <p className="truncate text-xs text-ink-400">{hint}</p>}
      </div>
    </>
  );
  const cls = "flex h-full items-center gap-3 rounded-2xl bg-white p-4 shadow-card ring-1 ring-ink-100 transition hover:shadow-float";
  return href ? <MaybeLink href={href} className={cls}>{body}</MaybeLink> : <div className={cls}>{body}</div>;
}
