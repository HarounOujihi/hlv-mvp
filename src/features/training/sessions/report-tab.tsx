"use client";

import { Download, Printer } from "lucide-react";
import { useLocale } from "use-intl";
import { Button } from "@/components/ui/button";
import { recordAudit } from "@/data/actions";
import { useUser } from "@/data/auth";
import { useDB, values } from "@/data/store";
import { can } from "@/domain/permissions";
import type { Session } from "@/domain/types";
import { nowISO } from "@/lib/clock";
import { downloadCsv } from "@/lib/csv";
import { useEnum, useFmt, useL, useTranslations } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { Logo } from "@/components/layout/logo";
import { personName } from "../shared/lib";
import type { SessionData } from "./session-data";

/** Printable session report + CSV (plans/06 §F, FORM-05). */
export function ReportTab({ session, data }: { session: Session; data: SessionData }) {
  const t = useTranslations("training");
  const tc = useTranslations("common");
  const te = useEnum();
  const db = useDB();
  const user = useUser();
  const l = useL();
  const f = useFmt();
  const locale = useLocale();
  const course = data.course;
  const site = db.sites[session.siteId];
  const evals = values(db.evaluations).filter((e) => e.sessionId === session.id);
  const satisfaction = evals.length ? evals.reduce((s, e) => s + e.ratings.overall, 0) / evals.length : null;
  const requested = data.enrollments.length;
  const validated = data.enrollments.filter((e) => e.validatedAt || ["validated", "in_progress", "completed", "failed", "no_show"].includes(e.status)).length;
  const completed = data.enrollments.filter((e) => e.status === "completed").length;
  const failed = data.enrollments.filter((e) => e.status === "failed").length;
  const certificates = data.participants.filter((p) => p.certificate?.status === "issued");
  const scores = data.participants.map((p) => p.stats.bestScore).filter((s): s is number => s != null);
  const passing = course?.passingScore;
  const incidents = data.slots.filter((s) => s.notes || s.status === "cancelled");
  const trainers = [session.leadTrainerId, ...session.coTrainerIds].map((id) => db.trainers[id]).filter((x) => !!x);
  const seated = data.participants.filter((p) => p.eligibility);

  const exportCsv = () => {
    const headers = [t("participants.learner"), tc("labels.email"), tc("labels.status"), t("kpi.attendance"), t("kpi.progress"), t("kpi.score"), t("participants.certificate")];
    const rows = data.participants.map((p) => [
      personName(p.learner),
      p.learner?.email,
      te("enrollmentStatus", p.enrollment.status),
      p.stats.attendancePct == null ? null : Math.round(p.stats.attendancePct * 1000) / 10,
      Math.round(p.stats.progressPct * 1000) / 10,
      p.stats.bestScore,
      p.certificate?.number ?? "",
    ]);
    void downloadCsv(`${session.code}-rapport.csv`, headers, rows, locale !== "en");
    recordAudit(user, { action: "export.csv", entityType: "session", entityId: session.id, siteId: session.siteId, meta: { rows: rows.length, sites: [session.siteId], report: "session" } });
  };

  const kpi = (label: string, value: string, hint?: string) => (
    <div className="rounded-xl bg-ink-50 px-3 py-2.5 print:border print:border-ink-200 print:bg-white">
      <p className="text-[11px] font-medium uppercase tracking-wide text-ink-500">{label}</p>
      <p className="text-lg font-bold text-ink-900 tabular">{value}</p>
      {hint && <p className="text-[11px] text-ink-500">{hint}</p>}
    </div>
  );

  return (
    <>
      <div className="no-print mb-4 flex flex-wrap justify-end gap-2">
        {can(user, "export.csv", session.siteId) && (
          <Button variant="secondary" onClick={exportCsv}>
            <Download />
            {tc("actions.exportCsv")}
          </Button>
        )}
        <Button onClick={() => window.print()}>
          <Printer />
          {tc("actions.print")}
        </Button>
      </div>
      <article className="print-area mx-auto max-w-4xl rounded-2xl bg-white p-5 shadow-card ring-1 ring-ink-100 sm:p-8">
        <header className="mb-6 flex items-start justify-between gap-4 border-b border-ink-100 pb-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-brand-700">{t("report.title")}</p>
            <h2 className="mt-1 text-xl font-bold text-ink-900">{l(course?.title)}</h2>
            <p className="mt-1 font-mono text-sm text-ink-500" dir="ltr">
              {session.code}
            </p>
          </div>
          <Logo />
        </header>

        <section className="mb-6 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
          <Fact label={tc("labels.site")} value={l(site?.name)} />
          <Fact label={tc("labels.period")} value={`${f.date(session.startDate)} → ${f.date(session.endDate)}`} />
          <Fact label={tc("labels.status")} value={te("sessionStatus", data.status)} />
          <Fact label={t("session.trainers")} value={trainers.map(personName).join(", ")} />
          <Fact label={t("sessions.filter.modality")} value={te("modality", session.modality)} />
          {session.companyId && <Fact label={t("b2b.company")} value={db.companies[session.companyId]?.name ?? "—"} />}
          {session.closedAt && <Fact label={t("session.closedAt")} value={f.dateTime(session.closedAt)} />}
        </section>

        <section className="mb-6 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {kpi(t("report.slotsDelivered"), `${data.doneSlots.length} / ${data.activeSlots.length}`)}
          {kpi(t("report.hoursDelivered"), f.hours(data.hoursDone), t("report.ofPlanned", { h: f.hours(data.hoursPlanned) }))}
          {kpi(t("kpi.fillRate"), f.pct(session.capacity ? data.seated.length / session.capacity : null), `${data.seated.length}/${session.capacity}`)}
          {kpi(t("kpi.attendanceRate"), f.pct(data.attendanceRate))}
          {kpi(t("kpi.avgProgress"), f.pct(data.avgProgress))}
          {kpi(t("report.avgScore"), scores.length ? f.number(scores.reduce((a, b) => a + b, 0) / scores.length, 1) : "—", passing != null ? t("report.passing", { n: passing }) : undefined)}
          {kpi(t("kpi.satisfaction"), satisfaction != null ? `${f.number(satisfaction, 1)}/5` : "—", t("report.responses", { n: evals.length }))}
          {kpi(t("report.certificates"), String(certificates.length))}
        </section>

        <h3 className="mb-2 text-sm font-semibold text-ink-900">{t("report.funnel")}</h3>
        <section className="mb-6 flex items-stretch gap-1.5">
          {[
            { label: t("report.requested"), n: requested },
            { label: t("report.validated"), n: validated },
            { label: t("report.completed"), n: completed },
            { label: t("report.failed"), n: failed },
          ].map((step, i) => (
            <div key={step.label} className="flex-1 rounded-xl px-2 py-2 text-center text-white" style={{ background: `color-mix(in oklab, var(--color-brand-600) ${100 - i * 18}%, var(--color-accent-500))` }}>
              <p className="text-lg font-bold tabular">{step.n}</p>
              <p className="text-[11px] leading-tight opacity-90">{step.label}</p>
            </div>
          ))}
        </section>

        <h3 className="mb-2 text-sm font-semibold text-ink-900">{t("report.perSlot")}</h3>
        <div className="mb-6 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-xs text-ink-500">
              <tr className="border-b border-ink-100">
                <th className="py-1.5 text-start font-semibold">{tc("labels.date")}</th>
                <th className="py-1.5 text-start font-semibold">{t("slot.trainer")}</th>
                <th className="py-1.5 text-start font-semibold">{tc("labels.status")}</th>
                <th className="py-1.5 text-end font-semibold">{t("kpi.attendance")}</th>
              </tr>
            </thead>
            <tbody>
              {data.slots.map((s) => {
                const recs = data.attendance.filter((a) => a.slotId === s.id);
                const present = recs.filter((a) => a.status === "present" || a.status === "late").length;
                return (
                  <tr key={s.id} className="border-b border-ink-50">
                    <td className="py-1.5 tabular">
                      <bdi>
                        {f.date(s.date)} {s.start}–{s.end}
                      </bdi>
                    </td>
                    <td className="py-1.5">{personName(db.trainers[s.trainerId])}</td>
                    <td className="py-1.5">{te("slotStatus", s.status)}</td>
                    <td className="py-1.5 text-end tabular">{recs.length ? `${present}/${recs.length} · ${f.pct(present / recs.length)}` : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <h3 className="mb-2 text-sm font-semibold text-ink-900">{t("report.perLearner")}</h3>
        <div className="mb-6 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-xs text-ink-500">
              <tr className="border-b border-ink-100">
                <th className="py-1.5 text-start font-semibold">{t("participants.learner")}</th>
                <th className="py-1.5 text-start font-semibold">{tc("labels.status")}</th>
                <th className="py-1.5 text-end font-semibold">{t("kpi.attendance")}</th>
                <th className="py-1.5 text-end font-semibold">{t("kpi.progress")}</th>
                <th className="py-1.5 text-end font-semibold">{t("kpi.score")}</th>
                <th className="py-1.5 text-end font-semibold">{t("participants.certificate")}</th>
              </tr>
            </thead>
            <tbody>
              {seated.map((p) => (
                <tr key={p.enrollment.id} className="border-b border-ink-50">
                  <td className="py-1.5">{personName(p.learner)}</td>
                  <td className="py-1.5">{te("enrollmentStatus", p.enrollment.status)}</td>
                  <td className={cn("py-1.5 text-end tabular", p.stats.attendancePct != null && p.stats.attendancePct < 0.8 && "font-semibold text-rose-600")}>{f.pct(p.stats.attendancePct)}</td>
                  <td className="py-1.5 text-end tabular">{f.pct(p.stats.progressPct)}</td>
                  <td className="py-1.5 text-end tabular">{p.stats.bestScore ?? "—"}</td>
                  <td className="py-1.5 text-end font-mono text-xs" dir="ltr">
                    {p.certificate?.number ?? "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <h3 className="mb-2 text-sm font-semibold text-ink-900">{t("report.incidents")}</h3>
        {incidents.length === 0 ? (
          <p className="mb-6 text-sm text-ink-500">{t("report.noIncidents")}</p>
        ) : (
          <ul className="mb-6 flex flex-col gap-1.5 text-sm">
            {incidents.map((s) => (
              <li key={s.id} className="rounded-lg bg-ink-50 px-3 py-1.5">
                <span className="font-medium tabular">{f.date(s.date)}</span> — <span dir="auto">{s.cancelReason ?? s.notes}</span>
              </li>
            ))}
          </ul>
        )}

        <footer className="border-t border-ink-100 pt-3 text-[11px] text-ink-400">
          {t("report.footer", { date: f.dateTime(nowISO()), user: user.fullName, lang: locale.toUpperCase(), site: site?.code ?? "" })}
        </footer>
      </article>
    </>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3 border-b border-ink-50 py-1.5">
      <span className="text-ink-500">{label}</span>
      <span className="text-end font-medium text-ink-900">
        <bdi>{value}</bdi>
      </span>
    </div>
  );
}
