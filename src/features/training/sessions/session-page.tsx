"use client";

import { AlertTriangle, Ban, CalendarClock, CheckCircle2, ClipboardCheck, Lock, MapPin, Users } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Avatar, ProgressRing, Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/primitives";
import { ConfirmSheet, Timeline } from "@/components/common/controls";
import { EmptyState, ForbiddenState, InfoList, InfoRow, NotFoundState, PageHeader } from "@/components/common/page";
import { SiteChip, StatusBadge } from "@/components/common/status";
import { useUser } from "@/data/auth";
import { useScopedRecord } from "@/data/scoped";
import { useDB, values } from "@/data/store";
import { can } from "@/domain/permissions";
import type { Session, SessionStatus } from "@/domain/types";
import { useEnum, useFmt, useL, useTranslations } from "@/lib/i18n";
import { useConflicts } from "../shared/conflicts";
import { href, LOW_ATTENDANCE, personName, SESSION_TRANSITIONS } from "../shared/lib";
import { useAuditLabel } from "../shared/audit";
import { CourseCover, FillGauge } from "../shared/ui";
import { AttendanceTab } from "./attendance-tab";
import { CloseSessionSheet } from "./close-sheet";
import { ContentTab, EvaluationsTab } from "./content-tabs";
import { ParticipantsTab } from "./participants-tab";
import { ReportTab } from "./report-tab";
import { cancelSession, transitionSession, useSessionData, type SessionData } from "./session-data";
import { SlotsTab } from "./slots-tab";

const TABS = ["overview", "slots", "participants", "attendance", "content", "evaluations", "report", "history"] as const;
type Tab = (typeof TABS)[number];

export function SessionPage() {
  const params = useSearchParams();
  const res = useScopedRecord("sessions", params.get("id"), "session.read");
  if (res.status === "missing") return <NotFoundState backHref="/training/sessions/" />;
  if (res.status === "forbidden") return <ForbiddenState />;
  return <SessionView session={res.record} initialTab={params.get("tab")} />;
}

function SessionView({ session, initialTab }: { session: Session; initialTab: string | null }) {
  const t = useTranslations("training");
  const te = useEnum();
  const user = useUser();
  const db = useDB();
  const l = useL();
  const data = useSessionData(session);
  const [tab, setTab] = useState<Tab>(() => (TABS as readonly string[]).includes(initialTab ?? "") ? (initialTab as Tab) : "overview");
  const [closing, setClosing] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const course = data.course;
  const manage = can(user, "session.manage", session.siteId);
  const terminal = session.status === "closed" || session.status === "cancelled";
  const canClose = can(user, "session.close", session.siteId) && !terminal && (data.status === "completed" || data.status === "ongoing") && data.doneSlots.length > 0;
  const transitions = manage && data.status === session.status ? SESSION_TRANSITIONS[session.status] : [];

  const go = (to: SessionStatus) => {
    const r = transitionSession(user, session, to);
    if (r.ok) toast.success(t("session.statusChanged", { status: te("sessionStatus", to) }));
  };

  return (
    <>
      <PageHeader
        backHref="/training/sessions/"
        eyebrow={<bdi className="font-mono normal-case tracking-normal">{session.code}</bdi>}
        title={l(course?.title)}
        actions={
          <>
            {transitions.map((to) => (
              <Button key={to} size="sm" variant={to === "open" ? "primary" : "secondary"} onClick={() => go(to)}>
                {t(`session.transition.${to}`)}
              </Button>
            ))}
            {canClose && (
              <Button size="sm" onClick={() => setClosing(true)}>
                <Lock />
                {t("session.close")}
              </Button>
            )}
            {manage && !terminal && data.status !== "completed" && (
              <Button size="sm" variant="danger-soft" onClick={() => setCancelling(true)}>
                <Ban />
                {t("session.cancel")}
              </Button>
            )}
          </>
        }
      >
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge group="sessionStatus" value={data.status} size="md" />
          <SiteChip siteId={session.siteId} />
          <Badge tone={session.modality === "presentiel" ? "brand" : "violet"}>{te("modality", session.modality)}</Badge>
          {session.companyId && <Badge tone="accent">{db.companies[session.companyId]?.name}</Badge>}
          {session.enrollmentOpen && <Badge tone="success">{t("session.enrollmentOpen")}</Badge>}
        </div>
      </PageHeader>

      <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)}>
        <TabsList>
          {TABS.map((k) => (
            <TabsTrigger key={k} value={k}>
              {t(`session.tabs.${k}`)}
              {k === "participants" && <span className="rounded-full bg-ink-100 px-1.5 text-xs tabular">{data.seated.length}</span>}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="overview">
          <OverviewTab session={session} data={data} onTab={setTab} />
        </TabsContent>
        <TabsContent value="slots">
          <SlotsTab session={session} data={data} />
        </TabsContent>
        <TabsContent value="participants">
          <ParticipantsTab session={session} data={data} />
        </TabsContent>
        <TabsContent value="attendance">
          <AttendanceTab session={session} data={data} />
        </TabsContent>
        <TabsContent value="content">
          <ContentTab session={session} data={data} />
        </TabsContent>
        <TabsContent value="evaluations">
          <EvaluationsTab session={session} data={data} />
        </TabsContent>
        <TabsContent value="report">
          <ReportTab session={session} data={data} />
        </TabsContent>
        <TabsContent value="history">
          <HistoryTab session={session} data={data} />
        </TabsContent>
      </Tabs>

      {closing && <CloseSessionSheet session={session} data={data} open onOpenChange={setClosing} onClosed={() => setTab("report")} />}
      <ConfirmSheet
        open={cancelling}
        onOpenChange={setCancelling}
        title={t("session.cancelTitle")}
        description={t("session.cancelBody", { n: data.seated.length + data.waitlist.length })}
        tone="danger"
        requireReason
        confirmLabel={t("session.cancel")}
        onConfirm={(reason) => {
          const r = cancelSession(user, session, reason);
          if (r.ok) toast.success(t("session.cancelled"));
        }}
      />
    </>
  );
}

function OverviewTab({ session, data, onTab }: { session: Session; data: SessionData; onTab: (t: Tab) => void }) {
  const t = useTranslations("training");
  const tc = useTranslations("common");
  const db = useDB();
  const l = useL();
  const f = useFmt();
  const { bySlot } = useConflicts();
  const course = data.course;
  const conflictCount = data.activeSlots.filter((s) => (bySlot.get(s.id) ?? []).length > 0).length;
  const atRisk = data.participants.filter((p) => p.stats.attendancePct != null && p.stats.attendancePct < LOW_ATTENDANCE && p.enrollment.status !== "cancelled");
  const room = session.defaultRoomId ? db.rooms[session.defaultRoomId] : undefined;
  const trainers = [session.leadTrainerId, ...session.coTrainerIds].map((id) => db.trainers[id]).filter((x) => !!x);
  const next = data.nextSlot;
  const alerts = [
    conflictCount > 0 && { key: "conflicts", text: t("session.alert.conflicts", { n: conflictCount }), tab: "slots" as Tab },
    (data.status === "open" || data.status === "planned") && data.seated.length < session.minParticipants && { key: "min", text: t("session.alert.belowMin", { n: data.seated.length, min: session.minParticipants }), tab: "participants" as Tab },
    atRisk.length > 0 && { key: "att", text: t("session.alert.lowAttendance", { n: atRisk.length }), tab: "attendance" as Tab },
    data.pending.length > 0 && { key: "pending", text: t("session.alert.pending", { n: data.pending.length }), tab: "participants" as Tab },
  ].filter((a): a is { key: string; text: string; tab: Tab } => !!a);

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="flex flex-col gap-4 lg:col-span-2">
        <Card className="overflow-hidden">
          {course && <CourseCover course={course} category={db.categories[course.categoryId]} className="h-24 rounded-none" />}
          <CardContent className="grid gap-5 sm:grid-cols-3">
            <div className="sm:col-span-1">
              <FillGauge taken={data.seated.length} capacity={session.capacity} min={session.minParticipants} />
              <p className="mt-2 text-xs text-ink-500">{t("session.waitlistCount", { n: data.waitlist.length })}</p>
            </div>
            <div className="flex items-center gap-3">
              <ProgressRing value={data.attendanceRate ?? 0} color={data.attendanceRate != null && data.attendanceRate < LOW_ATTENDANCE ? "var(--color-accent-500)" : undefined}>
                {f.pct(data.attendanceRate)}
              </ProgressRing>
              <span className="text-sm font-medium text-ink-600">{t("kpi.attendanceRate")}</span>
            </div>
            <div className="flex items-center gap-3">
              <ProgressRing value={data.avgProgress ?? 0} color="var(--color-violet-500, #7c3aed)">
                {f.pct(data.avgProgress)}
              </ProgressRing>
              <span className="text-sm font-medium text-ink-600">{t("kpi.avgProgress")}</span>
            </div>
          </CardContent>
        </Card>
        {alerts.length > 0 && (
          <div className="flex flex-col gap-2">
            {alerts.map((a) => (
              <button key={a.key} type="button" onClick={() => onTab(a.tab)} className="flex min-h-12 items-center gap-3 rounded-2xl bg-amber-50 px-4 py-2 text-start text-sm font-medium text-amber-900 ring-1 ring-amber-200 hover:bg-amber-100">
                <AlertTriangle className="size-4 shrink-0" />
                {a.text}
              </button>
            ))}
          </div>
        )}
        <Card>
          <CardHeader>
            <CardTitle>{t("session.nextSlot")}</CardTitle>
          </CardHeader>
          <CardContent>
            {next ? (
              <div className="flex items-center gap-4">
                <div className="flex size-16 shrink-0 flex-col items-center justify-center rounded-2xl bg-brand-600 text-white">
                  <span className="text-xs uppercase opacity-80">{f.weekdayShort(next.date)}</span>
                  <span className="text-xl font-bold tabular">{next.date.slice(8, 10)}</span>
                </div>
                <div className="min-w-0">
                  <p className="font-semibold text-ink-900">{l(next.topic)}</p>
                  <p className="text-sm text-ink-500">
                    <bdi>
                      {f.dateLong(next.date)} · {next.start}–{next.end}
                    </bdi>
                  </p>
                  <p className="mt-1 inline-flex items-center gap-1 text-xs text-ink-500">
                    <MapPin className="size-3" />
                    {next.roomId ? l(db.rooms[next.roomId]?.name) : "—"} · {personName(db.trainers[next.trainerId])}
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-sm text-ink-500">{t("session.noNextSlot")}</p>
            )}
          </CardContent>
        </Card>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>{t("session.facts")}</CardTitle>
        </CardHeader>
        <CardContent className="pt-1">
          <InfoList>
            <InfoRow label={t("session.course")}>
              {course ? (
                <Link className="text-brand-700 hover:underline" href={href.course(course.id)}>
                  {course.code}
                </Link>
              ) : (
                "—"
              )}
            </InfoRow>
            <InfoRow label={tc("labels.period")}>
              <span className="inline-flex items-center gap-1">
                <CalendarClock className="size-3.5 text-ink-400" />
                <bdi>
                  {f.date(session.startDate)} → {f.date(session.endDate)}
                </bdi>
              </span>
            </InfoRow>
            <InfoRow label={t("new.room")}>{room ? l(room.name) : "—"}</InfoRow>
            {session.onlineUrl && (
              <InfoRow label={t("new.onlineUrl")}>
                <a href={session.onlineUrl} target="_blank" rel="noreferrer" className="text-brand-700 hover:underline" dir="ltr">
                  {t("session.join")}
                </a>
              </InfoRow>
            )}
            <InfoRow label={t("new.capacity")}>
              <span className="inline-flex items-center gap-1">
                <Users className="size-3.5 text-ink-400" />
                {session.capacity} ({t("new.minShort", { n: session.minParticipants })})
              </span>
            </InfoRow>
            <InfoRow label={t("new.slotsLabel")}>
              {data.doneSlots.length}/{data.activeSlots.length} · {f.hours(data.hoursPlanned)}
            </InfoRow>
            {session.priceMillimes != null && <InfoRow label={t("course.price")}>{f.tnd(session.priceMillimes)}</InfoRow>}
            {session.closedAt && (
              <InfoRow label={t("session.closedAt")}>
                <span className="inline-flex items-center gap-1 text-emerald-700">
                  <CheckCircle2 className="size-3.5" />
                  {f.dateTime(session.closedAt)}
                </span>
              </InfoRow>
            )}
            {session.cancellationReason && <InfoRow label={tc("labels.reason")}>{session.cancellationReason}</InfoRow>}
          </InfoList>
          <p className="mb-2 mt-4 text-xs font-semibold uppercase tracking-wide text-ink-400">{t("session.trainers")}</p>
          <ul className="flex flex-col gap-2">
            {trainers.map((tr, i) => (
              <li key={tr.id}>
                <Link href={href.trainer(tr.id)} className="flex items-center gap-3 rounded-xl p-1.5 hover:bg-ink-50">
                  <Avatar name={personName(tr)} color={tr.avatarColor} size="sm" />
                  <span className="text-sm font-medium text-ink-800">{personName(tr)}</span>
                  <Badge tone={i === 0 ? "brand" : "neutral"} className="ms-auto">
                    {i === 0 ? t("new.lead") : t("new.coTrainer")}
                  </Badge>
                </Link>
              </li>
            ))}
          </ul>
          {data.status !== "closed" && data.doneSlots.length > 0 && (
            <Button variant="soft" block className="mt-4" onClick={() => onTab("attendance")}>
              <ClipboardCheck />
              {t("session.tabs.attendance")}
            </Button>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function HistoryTab({ session, data }: { session: Session; data: SessionData }) {
  const t = useTranslations("training");
  const db = useDB();
  const f = useFmt();
  const label = useAuditLabel();
  const ids = new Set<string>([session.id, ...data.slots.map((s) => s.id), ...data.enrollments.map((e) => e.id), ...data.attendance.map((a) => a.id)]);
  const entries = values(db.audit)
    .filter((a) => a.entityId && ids.has(a.entityId))
    .sort((a, b) => b.at.localeCompare(a.at));
  if (entries.length === 0) return <EmptyState title={t("history.empty")} />;
  return (
    <Card>
      <CardContent>
        <Timeline
          items={entries.map((a) => ({
            id: a.id,
            title: label(a.action),
            meta: (
              <>
                {f.dateTime(a.at)} · {a.actorId ? (db.users[a.actorId]?.fullName ?? "—") : t("history.system")}
              </>
            ),
            body: a.reason,
            tone: a.action.includes("cancel") || a.action === "access.denied" ? "danger" : a.action.includes("override") || a.action.includes("correct") ? "warning" : a.action.includes("close") || a.action.includes("certificate") ? "success" : "brand",
          }))}
        />
      </CardContent>
    </Card>
  );
}
