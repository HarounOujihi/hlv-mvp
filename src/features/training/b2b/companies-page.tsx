"use client";

import { Briefcase, Building2, Mail, Phone, Users } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Avatar, ProgressRing, Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/primitives";
import { SearchInput, Toolbar } from "@/components/common/controls";
import { DataTable, type Column } from "@/components/common/data-table";
import { EmptyState, ForbiddenState, NotFoundState, PageHeader } from "@/components/common/page";
import { SiteChip, StatusBadge } from "@/components/common/status";
import { useScopedList, useScopedRecord } from "@/data/scoped";
import { seatsTaken } from "@/domain/rules/training";
import type { Company } from "@/domain/types";
import { today } from "@/lib/clock";
import { useEnum, useFmt, useL, useTranslations } from "@/lib/i18n";
import { matches } from "@/lib/utils";
import { effectiveStatus, href, personName } from "../shared/lib";
import { SessionCard } from "../shared/ui";

interface Row {
  company: Company;
  requests: number;
  sessions: number;
  learners: number;
  completion: number | null;
}

function useCompanyStats(): Map<string, Omit<Row, "company">> {
  const requests = useScopedList("b2bRequests", "b2b.read");
  const sessions = useScopedList("sessions", "b2b.read");
  const learners = useScopedList("learners", "b2b.read");
  const enrollments = useScopedList("enrollments", "b2b.read");
  return useMemo(() => {
    const out = new Map<string, Omit<Row, "company">>();
    const get = (id: string) => out.get(id) ?? { requests: 0, sessions: 0, learners: 0, completion: null };
    for (const r of requests) out.set(r.companyId, { ...get(r.companyId), requests: get(r.companyId).requests + 1 });
    for (const s of sessions) if (s.companyId) out.set(s.companyId, { ...get(s.companyId), sessions: get(s.companyId).sessions + 1 });
    const learnerCompany = new Map<string, string>();
    for (const l of learners) {
      if (!l.companyId) continue;
      learnerCompany.set(l.id, l.companyId);
      out.set(l.companyId, { ...get(l.companyId), learners: get(l.companyId).learners + 1 });
    }
    const done = new Map<string, { ok: number; ko: number }>();
    for (const e of enrollments) {
      const c = learnerCompany.get(e.learnerId);
      if (!c || (e.status !== "completed" && e.status !== "failed")) continue;
      const d = done.get(c) ?? { ok: 0, ko: 0 };
      if (e.status === "completed") d.ok++;
      else d.ko++;
      done.set(c, d);
    }
    for (const [c, d] of done) out.set(c, { ...get(c), completion: d.ok / (d.ok + d.ko) });
    return out;
  }, [requests, sessions, learners, enrollments]);
}

export function CompaniesPage() {
  const t = useTranslations("training");
  const tc = useTranslations("common");
  const l = useL();
  const f = useFmt();
  const companies = useScopedList("companies", "b2b.read");
  const stats = useCompanyStats();
  const [q, setQ] = useState("");
  const rows: Row[] = companies
    .filter((c) => matches(q, c.name, c.city, c.sector.fr, c.sector.en, c.sector.ar))
    .map((company) => ({ company, ...(stats.get(company.id) ?? { requests: 0, sessions: 0, learners: 0, completion: null }) }));

  const columns: Column<Row>[] = [
    {
      key: "name",
      header: t("b2b.company"),
      sortValue: (r) => r.company.name,
      cell: (r) => (
        <span className="flex items-center gap-3">
          <span className="flex size-9 items-center justify-center rounded-xl bg-accent-50 text-accent-600">
            <Building2 className="size-4" />
          </span>
          <span>
            <span className="block">{r.company.name}</span>
            <span className="block text-xs font-normal text-ink-500">{l(r.company.sector)}</span>
          </span>
        </span>
      ),
    },
    { key: "city", header: t("companies.city"), cell: (r) => r.company.city, sortValue: (r) => r.company.city },
    { key: "site", header: tc("labels.site"), cell: (r) => <SiteChip siteId={r.company.siteId} compact /> },
    { key: "requests", header: t("companies.requests"), align: "end", sortValue: (r) => r.requests, cell: (r) => <span className="tabular">{r.requests}</span> },
    { key: "sessions", header: t("companies.sessions"), align: "end", sortValue: (r) => r.sessions, cell: (r) => <span className="tabular">{r.sessions}</span> },
    { key: "learners", header: t("companies.learners"), align: "end", sortValue: (r) => r.learners, cell: (r) => <span className="tabular">{r.learners}</span> },
    { key: "completion", header: t("kpi.completionRate"), align: "end", sortValue: (r) => r.completion ?? -1, cell: (r) => <span className="tabular">{f.pct(r.completion)}</span> },
  ];

  return (
    <>
      <PageHeader title={t("companies.title")} subtitle={t("companies.subtitle", { n: companies.length })} />
      <Toolbar>
        <SearchInput value={q} onChange={setQ} className="sm:max-w-sm" />
      </Toolbar>
      {companies.length === 0 ? (
        <EmptyState icon={<Building2 />} title={t("companies.empty")} />
      ) : (
        <DataTable
          rows={rows}
          columns={columns}
          rowKey={(r) => r.company.id}
          rowHref={(r) => href.company(r.company.id)}
          initialSort={{ key: "name", dir: "asc" }}
          card={(r) => (
            <div className="flex items-center gap-3">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-accent-50 text-accent-600">
                <Building2 className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-ink-900">{r.company.name}</p>
                <p className="text-xs text-ink-500">
                  {l(r.company.sector)} · {r.company.city}
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  <Badge tone="accent">{t("companies.requestsN", { n: r.requests })}</Badge>
                  <Badge tone="brand">{t("companies.sessionsN", { n: r.sessions })}</Badge>
                  <Badge>{t("companies.learnersN", { n: r.learners })}</Badge>
                </div>
              </div>
              {r.completion != null && (
                <ProgressRing value={r.completion} size={44} stroke={4}>
                  {f.pct(r.completion)}
                </ProgressRing>
              )}
            </div>
          )}
        />
      )}
    </>
  );
}

export function CompanyPage() {
  const params = useSearchParams();
  const res = useScopedRecord("companies", params.get("id"), "b2b.read");
  if (res.status === "missing") return <NotFoundState backHref="/training/companies/" />;
  if (res.status === "forbidden") return <ForbiddenState />;
  return <CompanyView company={res.record} />;
}

function CompanyView({ company }: { company: Company }) {
  const t = useTranslations("training");
  const te = useEnum();
  const l = useL();
  const f = useFmt();
  const stats = useCompanyStats().get(company.id);
  const requests = useScopedList("b2bRequests", "b2b.read").filter((r) => r.companyId === company.id);
  const sessions = useScopedList("sessions", "b2b.read").filter((s) => s.companyId === company.id);
  const learners = useScopedList("learners", "b2b.read").filter((x) => x.companyId === company.id);
  const enrollments = useScopedList("enrollments", "b2b.read");
  const day = today();

  return (
    <>
      <PageHeader backHref="/training/companies/" eyebrow={l(company.sector)} title={company.name}>
        <div className="flex flex-wrap items-center gap-2 text-sm text-ink-600">
          <SiteChip siteId={company.siteId} />
          <span>{company.city}</span>
          {company.taxId && (
            <span className="font-mono text-xs text-ink-500" dir="ltr">
              {company.taxId}
            </span>
          )}
        </div>
      </PageHeader>
      <div className="mb-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {[
          { label: t("companies.requests"), value: stats?.requests ?? 0, icon: Briefcase },
          { label: t("companies.sessions"), value: stats?.sessions ?? 0, icon: Building2 },
          { label: t("companies.learners"), value: stats?.learners ?? 0, icon: Users },
          { label: t("kpi.completionRate"), value: f.pct(stats?.completion), icon: Users },
        ].map((s) => (
          <div key={s.label} className="rounded-2xl bg-white p-3 shadow-card ring-1 ring-ink-100">
            <p className="text-xs text-ink-500">{s.label}</p>
            <p className="text-2xl font-bold text-ink-900 tabular">{s.value}</p>
          </div>
        ))}
      </div>
      <Tabs defaultValue="contacts">
        <TabsList>
          <TabsTrigger value="contacts">{t("companies.tabs.contacts")}</TabsTrigger>
          <TabsTrigger value="requests">{t("companies.tabs.requests")}</TabsTrigger>
          <TabsTrigger value="sessions">{t("companies.tabs.sessions")}</TabsTrigger>
          <TabsTrigger value="learners">{t("companies.tabs.learners")}</TabsTrigger>
        </TabsList>
        <TabsContent value="contacts">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {company.contacts.map((c) => (
              <Card key={c.id}>
                <CardContent className="flex items-start gap-3">
                  <Avatar name={c.name} />
                  <div className="min-w-0">
                    <p className="font-semibold text-ink-900">{c.name}</p>
                    <p className="text-xs text-ink-500">{c.role}</p>
                    <a href={`mailto:${c.email}`} className="mt-1 flex items-center gap-1 text-xs text-brand-700" dir="ltr">
                      <Mail className="size-3" />
                      {c.email}
                    </a>
                    <a href={`tel:${c.phone}`} className="flex items-center gap-1 text-xs text-brand-700" dir="ltr">
                      <Phone className="size-3" />
                      {c.phone}
                    </a>
                    {c.userId && <Badge tone="info" className="mt-1.5">{t("companies.portalAccess")}</Badge>}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>
        <TabsContent value="requests">
          {requests.length === 0 ? (
            <EmptyState title={t("b2b.empty")} />
          ) : (
            <ul className="flex flex-col gap-2">
              {requests.map((r) => (
                <li key={r.id}>
                  <Link href={href.request(r.id)} className="flex items-center gap-3 rounded-2xl bg-white p-3 shadow-card ring-1 ring-ink-100 hover:ring-brand-200">
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-1 text-sm font-medium text-ink-900" dir="auto">
                        {r.need}
                      </p>
                      <p className="text-xs text-ink-500">
                        {f.date(r.createdAt)} · {t("b2b.headcountN", { n: r.headcount })}
                      </p>
                    </div>
                    <StatusBadge group="b2bStatus" value={r.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </TabsContent>
        <TabsContent value="sessions">
          {sessions.length === 0 ? (
            <EmptyState title={t("b2b.noSessions")} />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {sessions.map((s) => (
                <SessionCard key={s.id} session={s} status={effectiveStatus(s, day)} taken={seatsTaken(enrollments, s.id)} />
              ))}
            </div>
          )}
        </TabsContent>
        <TabsContent value="learners">
          {learners.length === 0 ? (
            <EmptyState title={t("learners.empty")} />
          ) : (
            <Card>
              <CardHeader>
                <CardTitle>{t("companies.learnersN", { n: learners.length })}</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="grid gap-2 sm:grid-cols-2">
                  {learners.map((x) => {
                    const mine = enrollments.filter((e) => e.learnerId === x.id);
                    return (
                      <li key={x.id}>
                        <Link href={href.learner(x.id)} className="flex items-center gap-3 rounded-xl p-2 hover:bg-ink-50">
                          <Avatar name={personName(x)} size="sm" />
                          <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink-800">{personName(x)}</span>
                          <span className="text-xs text-ink-500">{te("learnerKind", x.kind)}</span>
                          <Badge tone="success">{mine.filter((e) => e.status === "completed").length}</Badge>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>
    </>
  );
}
