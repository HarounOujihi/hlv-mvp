"use client";

import { CalendarClock, Presentation, UserRound, Users } from "lucide-react";
import { useTranslations } from "use-intl";
import { EmptyState, PageHeader } from "@/components/common/page";
import { SiteChip, StatusBadge } from "@/components/common/status";
import { ProgressBar } from "@/components/ui/primitives";
import { useDB } from "@/data/store";
import { now } from "@/lib/clock";
import { useEnum, useFmt, useL } from "@/lib/i18n";
import { futureSlots } from "../learn/data";
import { CourseCover } from "../ui";
import { useClientData } from "./data";

export function ClientSessionsPage() {
  const t = useTranslations("lms.client.sessions");
  const db = useDB();
  const l = useL();
  const f = useFmt();
  const te = useEnum();
  const { sessions, enrollments } = useClientData();

  return (
    <div className="animate-fade-in">
      <PageHeader title={t("title")} subtitle={t("subtitle", { n: sessions.length })} />
      {sessions.length === 0 ? (
        <EmptyState icon={<Presentation />} title={t("empty")} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {sessions.map((s) => {
            const course = db.courses[s.courseId];
            const trainer = db.trainers[s.leadTrainerId];
            const mine = enrollments.filter((e) => e.sessionId === s.id);
            const att = mine.map((e) => e.stats.attendancePct).filter((x): x is number => x != null);
            const avgAtt = att.length ? att.reduce((a, b) => a + b, 0) / att.length : null;
            const avgProgress = mine.length ? mine.reduce((a, e) => a + e.stats.progressPct, 0) / mine.length : 0;
            const slots = Object.values(db.slots).filter((x) => x.sessionId === s.id).sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));
            const next = futureSlots(slots, now())[0];
            return (
              <article key={s.id} className="flex flex-col overflow-hidden rounded-3xl bg-white shadow-card ring-1 ring-ink-100">
                {course && <CourseCover course={course} className="h-24 rounded-none" />}
                <div className="flex flex-1 flex-col gap-3 p-4">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <StatusBadge group="sessionStatus" value={s.status} />
                    <SiteChip siteId={s.siteId} compact />
                    <span className="text-xs text-ink-400">{te("modality", s.modality)}</span>
                  </div>
                  <h3 className="font-semibold text-ink-900">{course ? l(course.title) : s.code}</h3>
                  <div className="flex flex-col gap-1 text-sm text-ink-600">
                    <span>
                      {f.dateShort(s.startDate)} → {f.dateShort(s.endDate)}
                    </span>
                    {trainer && (
                      <span className="inline-flex items-center gap-1.5">
                        <UserRound className="size-4 text-ink-400" />
                        {trainer.firstName} {trainer.lastName}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1.5">
                      <Users className="size-4 text-ink-400" />
                      {t("employees", { n: mine.length })}
                    </span>
                  </div>
                  <div className="mt-auto flex flex-col gap-2">
                    <div className="flex justify-between text-xs text-ink-500">
                      <span>{t("progress")}</span>
                      <span className="font-semibold text-ink-800">{f.pct(avgProgress)}</span>
                    </div>
                    <ProgressBar value={avgProgress} />
                    <div className="flex justify-between text-xs text-ink-500">
                      <span>{t("attendance")}</span>
                      <span className="font-semibold text-ink-800">{f.pct(avgAtt)}</span>
                    </div>
                    {next && (
                      <div className="flex items-center gap-1.5 rounded-xl bg-brand-50 px-2.5 py-1.5 text-xs font-medium text-brand-800">
                        <CalendarClock className="size-3.5" />
                        {t("next", { date: f.dateShort(next.date) })} · <bdi dir="ltr">{next.start}</bdi>
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
