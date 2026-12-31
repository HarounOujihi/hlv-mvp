"use client";

import { Printer, ShieldCheck } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { useLocale, useTranslations } from "use-intl";
import { ForbiddenState, NotFoundState, PageHeader } from "@/components/common/page";
import { StatusBadge } from "@/components/common/status";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/primitives";
import { useUser } from "@/data/auth";
import { useDB } from "@/data/store";
import { can, hasRole } from "@/domain/permissions";
import type { Certificate, DB, Locale, LocalizedText } from "@/domain/types";
import { TZ } from "@/lib/dates";
import { intlLocaleOf } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { useOwnershipAudit } from "../hooks";
import { fillTemplate } from "../logic";

type DocLang = Locale | "bi";

export function LearnCertificatePage() {
  const params = useSearchParams();
  const id = params.get("id");
  const db = useDB();
  const user = useUser();
  const cert = id ? db.certificates[id] : undefined;
  const enrollment = cert ? db.enrollments[cert.enrollmentId] : undefined;
  const learner = enrollment ? db.learners[enrollment.learnerId] : undefined;
  const owner = !!enrollment && user.learnerId === enrollment.learnerId && can(user, "lms.learn", enrollment.siteId);
  const manager = !!enrollment && can(user, "certificate.issue", enrollment.siteId);
  const client = !!learner?.companyId && hasRole(user, "company_contact") && user.companyId === learner.companyId;
  const allowed = owner || manager || client;
  useOwnershipAudit(!!cert && !allowed, "certificates", id, enrollment?.siteId);

  if (!cert || !enrollment || !learner) return <NotFoundState />;
  if (!allowed) return <ForbiddenState />;
  const backHref = owner ? "/learn/certificates/" : client ? "/client/learners/" : `/training/learner/?id=${learner.id}`;
  return <CertificateView cert={cert} backHref={backHref} />;
}

function CertificateView({ cert, backHref }: { cert: Certificate; backHref: string }) {
  const t = useTranslations("lms.learn.certificate");
  const locale = useLocale();
  const [lang, setLang] = useState<DocLang>(locale);
  return (
    <div className="animate-fade-in">
      <PageHeader
        className="print:hidden"
        backHref={backHref}
        eyebrow={<span dir="ltr">{cert.number}</span>}
        title={t("title")}
        actions={
          <Button onClick={() => window.print()}>
            <Printer />
            {t("print")}
          </Button>
        }
      >
        <div className="flex flex-wrap items-center gap-3">
          <StatusBadge group="certificateStatus" value={cert.status} size="md" />
          <span className="text-sm text-ink-500">{t("language")}</span>
          <Segmented
            size="sm"
            value={lang}
            onChange={setLang}
            options={[
              { value: "fr", label: "FR" },
              { value: "en", label: "EN" },
              { value: "ar", label: "ع" },
              { value: "bi", label: t("bilingual") },
            ]}
          />
        </div>
      </PageHeader>
      {cert.status === "revoked" && <p className="mb-4 rounded-2xl print:hidden bg-rose-50 px-4 py-3 text-sm text-rose-800 ring-1 ring-rose-100">{t("revokedNote", { reason: cert.revokeReason ?? "—" })}</p>}
      <div className="mx-auto w-full max-w-[210mm] overflow-hidden rounded-xl bg-white shadow-float ring-1 ring-ink-200 print-area print:max-w-none print:rounded-none print:ring-0">
        <CertificateDocument cert={cert} lang={lang} />
      </div>
    </div>
  );
}

function pick(text: LocalizedText | undefined, lang: Locale): string {
  return text ? (text[lang] ?? text.fr) : "";
}

interface DocData {
  learner: string;
  course: LocalizedText;
  hours: number;
  from: string;
  to: string;
  site?: LocalizedText;
  city?: LocalizedText;
  templateName?: LocalizedText;
  body?: LocalizedText;
  signatory: string;
  signatoryTitle?: LocalizedText;
}

function docData(db: DB, cert: Certificate): DocData | null {
  const enrollment = db.enrollments[cert.enrollmentId];
  const session = enrollment ? db.sessions[enrollment.sessionId] : undefined;
  const course = session ? db.courses[session.courseId] : undefined;
  const learner = enrollment ? db.learners[enrollment.learnerId] : undefined;
  if (!session || !course || !learner) return null;
  const template = db.certificateTemplates[cert.templateId];
  const site = db.sites[session.siteId];
  return {
    learner: `${learner.firstName} ${learner.lastName}`,
    course: course.title,
    hours: course.durationHours,
    from: session.startDate,
    to: session.endDate,
    site: site?.name,
    city: site?.city,
    templateName: template?.name,
    body: template?.body,
    signatory: template?.signatoryName ?? "—",
    signatoryTitle: template?.signatoryTitle,
  };
}

function CertificateDocument({ cert, lang }: { cert: Certificate; lang: DocLang }) {
  const db = useDB();
  const data = docData(db, cert);
  if (!data) return <NotFoundState />;
  return (
    <div className="@container relative aspect-[210/297] w-full bg-white text-ink-900">
      {/* Frame */}
      <div className="absolute inset-[3cqw] rounded-[1.5cqw] border-[0.5cqw] border-double border-brand-700" />
      <div className="absolute inset-[4.2cqw] rounded-[1cqw] border-[0.15cqw] border-accent-300" />
      <div className="absolute -end-[10cqw] -top-[10cqw] size-[35cqw] rounded-full bg-brand-50" />
      <div className="absolute -bottom-[12cqw] -start-[12cqw] size-[38cqw] rounded-full bg-accent-50" />
      {cert.status === "revoked" && (
        <div className="absolute inset-0 z-20 flex items-center justify-center">
          <span className="-rotate-[30deg] rounded-[1cqw] border-[0.6cqw] border-rose-500/70 px-[3cqw] text-[9cqw] font-black uppercase tracking-widest text-rose-500/60">
            {lang === "bi" ? "REVOKED" : <Labels lang={lang} k="revoked" />}
          </span>
        </div>
      )}
      <div className="relative z-10 flex h-full flex-col px-[9cqw] py-[9cqw]">
        {lang === "bi" ? (
          <>
            <Header lang="fr" data={data} compact />
            <div className="mt-[3cqw] grid flex-1 grid-cols-2 gap-[4cqw]">
              <Body lang="fr" data={data} cert={cert} compact />
              <Body lang="ar" data={data} cert={cert} compact />
            </div>
            <Footer lang="fr" data={data} cert={cert} bilingual />
          </>
        ) : (
          <>
            <Header lang={lang} data={data} />
            <div className="flex flex-1 flex-col justify-center">
              <Body lang={lang} data={data} cert={cert} />
            </div>
            <Footer lang={lang} data={data} cert={cert} />
          </>
        )}
      </div>
    </div>
  );
}

/** Label in a fixed document language, independent of the UI language. */
function Labels({ lang, k }: { lang: Locale; k: "revoked" | "orgTagline" }) {
  const t = useTranslations(`lms.certDoc.${lang}`);
  return <>{t(k)}</>;
}

function Header({ lang, data, compact }: { lang: Locale; data: DocData; compact?: boolean }) {
  return (
    <div className="flex flex-col items-center text-center" dir={lang === "ar" ? "rtl" : "ltr"} lang={lang}>
      <div className="flex items-center gap-[1.5cqw]">
        <span className="flex size-[7cqw] items-center justify-center rounded-[1.6cqw] bg-accent-500 text-[3.6cqw] font-black text-white">H</span>
        <span className="text-[4cqw] font-bold tracking-wide text-brand-800" dir="ltr">
          HLV
        </span>
      </div>
      <div className="mt-[1cqw] text-[1.8cqw] uppercase tracking-[0.25em] text-ink-500">
        <Labels lang={lang} k="orgTagline" />
      </div>
      <div className={cn("mt-[4cqw] font-serif font-bold text-brand-900", compact ? "text-[4.2cqw]" : "text-[5.6cqw]")}>{pick(data.templateName, lang)}</div>
      <div className="mt-[1.5cqw] h-[0.4cqw] w-[16cqw] rounded-full bg-accent-400" />
    </div>
  );
}

function Body({ lang, data, cert, compact }: { lang: Locale; data: DocData; cert: Certificate; compact?: boolean }) {
  const tDoc = useTranslations(`lms.certDoc.${lang}`);
  const df = new Intl.DateTimeFormat(intlLocaleOf(lang), { day: "numeric", month: "long", year: "numeric", timeZone: TZ });
  const d = (iso: string) => df.format(new Date(`${iso.slice(0, 10)}T12:00:00+01:00`));
  const values = {
    learner: data.learner,
    course: pick(data.course, lang),
    hours: String(data.hours),
    dates: tDoc("dates", { from: d(data.from), to: d(data.to) }),
    site: pick(data.site, lang),
  };
  const body = data.body ? fillTemplate(pick(data.body, lang), values) : "";
  return (
    <div className="flex flex-col items-center gap-[2.5cqw] text-center" dir={lang === "ar" ? "rtl" : "ltr"} lang={lang}>
      <div className={cn("text-ink-500", compact ? "text-[1.8cqw]" : "text-[2.2cqw]")}>{tDoc("certifies")}</div>
      <div className={cn("font-serif font-bold text-ink-900", compact ? "text-[3.6cqw]" : "text-[5cqw]")}>{data.learner}</div>
      <p className={cn("leading-relaxed text-ink-700", compact ? "text-[1.9cqw]" : "text-[2.5cqw]")}>{body}</p>
      <div className={cn("rounded-full bg-brand-50 px-[2.5cqw] py-[0.8cqw] font-semibold text-brand-800", compact ? "text-[1.8cqw]" : "text-[2.2cqw]")}>
        {pick(data.course, lang)} · {tDoc("hours", { n: data.hours })}
      </div>
      <div className={cn("text-ink-500", compact ? "text-[1.6cqw]" : "text-[1.9cqw]")}>{tDoc("issued", { city: pick(data.city, lang), date: d(cert.issuedAt) })}</div>
    </div>
  );
}

function Footer({ lang, data, cert, bilingual }: { lang: Locale; data: DocData; cert: Certificate; bilingual?: boolean }) {
  const tDoc = useTranslations(`lms.certDoc.${lang}`);
  const tAr = useTranslations("lms.certDoc.ar");
  return (
    <div className="mt-[4cqw] flex items-end justify-between gap-[4cqw] text-[1.7cqw]" dir={lang === "ar" ? "rtl" : "ltr"} lang={lang}>
      <div className="flex flex-col gap-[0.6cqw]">
        <div>
          <span className="text-ink-500">{tDoc("number")}{bilingual && ` / ${tAr("number")}`} </span>
          <span className="font-mono font-semibold" dir="ltr">
            {cert.number}
          </span>
        </div>
        <div>
          <span className="text-ink-500">{tDoc("verification")}{bilingual && ` / ${tAr("verification")}`} </span>
          <span className="font-mono font-semibold tracking-wider" dir="ltr">
            {cert.verificationCode}
          </span>
        </div>
        <div className="flex items-center gap-[0.8cqw] text-ink-400">
          <ShieldCheck className="size-[2cqw]" />
          {tDoc("verifyHint")}
        </div>
        <div className="mt-[1cqw] self-start rounded-[0.6cqw] border-[0.15cqw] border-dashed border-amber-400 px-[1cqw] py-[0.3cqw] text-[1.5cqw] font-semibold uppercase text-amber-700">
          {tDoc("draft")}
          {bilingual && ` · ${tAr("draft")}`}
        </div>
      </div>
      <div className="flex min-w-[28cqw] flex-col items-center text-center">
        <div className="text-ink-500">
          {tDoc("signature")}
          {bilingual && ` / ${tAr("signature")}`}
        </div>
        <div className="my-[1cqw] font-serif text-[3cqw] italic text-brand-800" dir="ltr">
          {data.signatory}
        </div>
        <div className="h-[0.15cqw] w-full bg-ink-300" />
        <div className="mt-[0.6cqw] font-semibold">{pick(data.signatoryTitle, lang)}</div>
        {bilingual && <div className="font-semibold" dir="rtl" lang="ar">{pick(data.signatoryTitle, "ar")}</div>}
      </div>
    </div>
  );
}
