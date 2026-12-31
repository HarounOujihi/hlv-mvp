"use client";

import { Award, Building2, CalendarCheck2, ClipboardList, GraduationCap, Presentation, UserCheck } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "use-intl";
import { KpiCard } from "@/components/common/kpi";
import { EmptyState, Section } from "@/components/common/page";
import { StatusBadge } from "@/components/common/status";
import { Button } from "@/components/ui/button";
import { useDB } from "@/data/store";
import { useFmt, useL } from "@/lib/i18n";
import { useClientData } from "./data";

const OPEN_REQUEST = { new: true, qualifying: true, proposal_sent: true, accepted: true, scheduled: true, in_delivery: true, delivered: false, closed: false, lost: false } as const;

export function ClientHomePage() {
  const t = useTranslations("lms.client.home");
  const l = useL();
  const f = useFmt();
  const db = useDB();
  const data = useClientData();
  if (!data.company) return <EmptyState icon={<Building2 />} title={t("noCompany")} />;
  const active = data.sessions.filter((s) => s.status === "ongoing" || s.status === "planned" || s.status === "open" || s.status === "full");
  const att = data.enrollments.map((e) => e.stats.attendancePct).filter((x): x is number => x != null);
  const avgAtt = att.length ? att.reduce((a, b) => a + b, 0) / att.length : null;
  const avgProgress = data.enrollments.length ? data.enrollments.reduce((a, e) => a + e.stats.progressPct, 0) / data.enrollments.length : null;

  return (
    <div className="animate-fade-in">
      <section className="relative -mx-4 -mt-5 mb-6 overflow-hidden bg-hero px-4 py-6 text-white sm:mx-0 sm:mt-0 sm:rounded-3xl sm:px-6">
        <div className="flex items-center gap-3">
          <span className="flex size-12 items-center justify-center rounded-2xl bg-white/15">
            <Building2 className="size-6" />
          </span>
          <div>
            <div className="text-xs uppercase tracking-wider text-brand-100">{t("eyebrow")}</div>
            <h1 className="text-2xl font-bold">{data.company.name}</h1>
            <div className="text-sm text-white/70">
              {l(data.company.sector)} · {data.company.city}
            </div>
          </div>
        </div>
      </section>

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label={t("kpiRequests")} value={data.requests.filter((r) => OPEN_REQUEST[r.status]).length} icon={<ClipboardList />} href="/client/requests/" />
        <KpiCard label={t("kpiSessions")} value={active.length} icon={<Presentation />} tone="violet" href="/client/sessions/" />
        <KpiCard label={t("kpiLearners")} value={data.learners.length} deltaLabel={t("kpiProgress", { pct: f.pct(avgProgress) })} icon={<GraduationCap />} tone="sky" href="/client/learners/" />
        <KpiCard label={t("kpiAttendance")} value={f.pct(avgAtt)} deltaLabel={t("kpiCerts", { n: data.certificates.filter((c) => c.status === "issued").length })} icon={<UserCheck />} tone="emerald" />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section
          title={t("sessions")}
          actions={
            <Button asChild variant="link" size="sm">
              <Link href="/client/sessions/">{t("seeAll")}</Link>
            </Button>
          }
        >
          {data.sessions.length === 0 ? (
            <EmptyState icon={<CalendarCheck2 />} title={t("noSessions")} />
          ) : (
            <ul className="flex flex-col gap-2">
              {data.sessions.slice(0, 4).map((s) => {
                const course = db.courses[s.courseId];
                return (
                  <li key={s.id} className="flex items-center gap-3 rounded-2xl bg-white p-3 ring-1 ring-ink-100">
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium text-ink-900">{course ? l(course.title) : s.code}</div>
                      <div className="text-xs text-ink-500">
                        {f.dateShort(s.startDate)} → {f.dateShort(s.endDate)}
                      </div>
                    </div>
                    <StatusBadge group="sessionStatus" value={s.status} />
                  </li>
                );
              })}
            </ul>
          )}
        </Section>
        <Section
          title={t("requests")}
          actions={
            <Button asChild variant="link" size="sm">
              <Link href="/client/requests/">{t("seeAll")}</Link>
            </Button>
          }
        >
          {data.requests.length === 0 ? (
            <EmptyState icon={<ClipboardList />} title={t("noRequests")} />
          ) : (
            <ul className="flex flex-col gap-2">
              {data.requests.slice(0, 4).map((r) => (
                <li key={r.id} className="flex items-center gap-3 rounded-2xl bg-white p-3 ring-1 ring-ink-100">
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium text-ink-900" dir="auto">
                      {r.need}
                    </div>
                    <div className="text-xs text-ink-500">{t("headcount", { n: r.headcount })}</div>
                  </div>
                  <StatusBadge group="b2bStatus" value={r.status} />
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
      {data.certificates.length > 0 && (
        <Link href="/client/learners/" className="mt-2 flex items-center gap-3 rounded-2xl bg-gradient-to-br from-amber-50 to-white p-4 ring-1 ring-amber-100">
          <Award className="size-7 text-amber-500" />
          <span className="font-medium text-ink-800">{t("certsCta", { n: data.certificates.length })}</span>
        </Link>
      )}
    </div>
  );
}
