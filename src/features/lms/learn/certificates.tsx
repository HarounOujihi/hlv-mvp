"use client";

import { Award, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "use-intl";
import { EmptyState, PageHeader } from "@/components/common/page";
import { StatusBadge } from "@/components/common/status";
import { useDB } from "@/data/store";
import { useFmt, useL } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { useMyCertificates } from "../hooks";

export function LearnCertificatesPage() {
  const t = useTranslations("lms.learn.certificates");
  const certs = useMyCertificates();
  const db = useDB();
  const l = useL();
  const f = useFmt();
  return (
    <div className="animate-fade-in">
      <PageHeader title={t("title")} subtitle={t("subtitle", { n: certs.length })} />
      {certs.length === 0 ? (
        <EmptyState icon={<Award />} title={t("empty")} body={t("emptyBody")} />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {certs.map((c, i) => {
            const enrollment = db.enrollments[c.enrollmentId];
            const session = enrollment ? db.sessions[enrollment.sessionId] : undefined;
            const course = session ? db.courses[session.courseId] : undefined;
            return (
              <li key={c.id} className="animate-slide-up" style={{ animationDelay: `${i * 50}ms` }}>
                <Link
                  href={`/learn/certificate/?id=${c.id}`}
                  className={cn(
                    "group relative flex h-full flex-col gap-3 overflow-hidden rounded-3xl p-5 ring-1 transition hover:-translate-y-0.5 hover:shadow-float",
                    c.status === "issued" ? "bg-gradient-to-br from-amber-50 via-white to-brand-50 ring-amber-200" : "bg-white opacity-70 ring-ink-200",
                  )}
                >
                  <span className="absolute -end-8 -top-8 size-28 rounded-full bg-amber-100/60" />
                  <span className="relative flex size-12 items-center justify-center rounded-2xl bg-amber-400 text-white shadow-sm">
                    <Award className="size-6" />
                  </span>
                  <div className="relative">
                    <div className="font-semibold text-ink-900">{course ? l(course.title) : "—"}</div>
                    <div className="mt-0.5 text-xs text-ink-500" dir="ltr">
                      {c.number}
                    </div>
                  </div>
                  <div className="relative mt-auto flex items-center justify-between">
                    <span className="text-xs text-ink-500">{t("issued", { date: f.date(c.issuedAt) })}</span>
                    <span className="flex items-center gap-1">
                      <StatusBadge group="certificateStatus" value={c.status} />
                      <ChevronRight className="size-4 text-ink-400 rtl:-scale-x-100" />
                    </span>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
