"use client";

import { Award, GraduationCap } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useTranslations } from "use-intl";
import { SearchInput } from "@/components/common/controls";
import { EmptyState, NoResults, PageHeader } from "@/components/common/page";
import { StatusBadge } from "@/components/common/status";
import { Badge } from "@/components/ui/badge";
import { Avatar, ProgressBar } from "@/components/ui/primitives";
import { useDB } from "@/data/store";
import { useFmt, useL } from "@/lib/i18n";
import { matches } from "@/lib/utils";
import { useClientData } from "./data";

export function ClientLearnersPage() {
  const t = useTranslations("lms.client.learners");
  const db = useDB();
  const l = useL();
  const f = useFmt();
  const { learners, enrollments, certificates } = useClientData();
  const [q, setQ] = useState("");
  const shown = learners.filter((x) => matches(q, x.firstName, x.lastName, x.email));

  return (
    <div className="animate-fade-in">
      <PageHeader title={t("title")} subtitle={t("subtitle", { n: learners.length })}>
        {learners.length > 0 && <SearchInput value={q} onChange={setQ} placeholder={t("search")} className="sm:max-w-sm" />}
      </PageHeader>
      {learners.length === 0 ? (
        <EmptyState icon={<GraduationCap />} title={t("empty")} />
      ) : shown.length === 0 ? (
        <NoResults />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {shown.map((lr) => {
            const name = `${lr.firstName} ${lr.lastName}`;
            const mine = enrollments.filter((e) => e.learnerId === lr.id);
            return (
              <li key={lr.id} className="flex flex-col gap-3 rounded-2xl bg-white p-4 shadow-card ring-1 ring-ink-100">
                <div className="flex items-center gap-3">
                  <Avatar name={name} />
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-ink-900">{name}</div>
                    <div className="truncate text-xs text-ink-500" dir="ltr">
                      {lr.email}
                    </div>
                  </div>
                </div>
                {mine.length === 0 ? (
                  <p className="text-sm text-ink-400">{t("noEnrollment")}</p>
                ) : (
                  <ul className="flex flex-col gap-2.5">
                    {mine.map((e) => {
                      const session = db.sessions[e.sessionId];
                      const course = session ? db.courses[session.courseId] : undefined;
                      const cert = certificates.find((c) => c.enrollmentId === e.id && c.status === "issued");
                      return (
                        <li key={e.id} className="rounded-xl bg-sand-50 p-3">
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-sm font-medium text-ink-900">{course ? l(course.title) : "—"}</span>
                            <StatusBadge group="enrollmentStatus" value={e.status} />
                          </div>
                          <div className="mt-2 flex items-center gap-2">
                            <ProgressBar value={e.stats.progressPct} className="flex-1" tone={e.stats.progressPct >= 1 ? "success" : "brand"} />
                            <span className="w-10 text-end text-xs font-semibold tabular">{f.pct(e.stats.progressPct)}</span>
                          </div>
                          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
                            <Badge>{t("attendance", { pct: f.pct(e.stats.attendancePct) })}</Badge>
                            {e.stats.bestScore != null && <Badge tone="violet">{t("score", { n: e.stats.bestScore })}</Badge>}
                            {cert && (
                              <Link href={`/learn/certificate/?id=${cert.id}`} className="ms-auto inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 font-semibold text-amber-800 hover:bg-amber-200">
                                <Award className="size-3.5" />
                                {t("certificate")}
                              </Link>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
