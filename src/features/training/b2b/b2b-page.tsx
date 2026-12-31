"use client";

import { Briefcase, CalendarRange, Users } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Field, Select } from "@/components/ui/input";
import { Avatar } from "@/components/ui/primitives";
import { useIsDesktop } from "@/components/ui/sheet";
import { FilterChips, SearchInput, Toolbar } from "@/components/common/controls";
import { EmptyState, NoResults, PageHeader } from "@/components/common/page";
import { SiteChip, StatusBadge, statusTone } from "@/components/common/status";
import { toneDot } from "@/components/ui/badge";
import { useScopedList } from "@/data/scoped";
import { useDB } from "@/data/store";
import type { B2BRequest, B2BStatus } from "@/domain/types";
import { useEnum, useFmt, useTranslations } from "@/lib/i18n";
import { cn, matches, sum } from "@/lib/utils";
import { href } from "../shared/lib";

export const B2B_FLOW: B2BStatus[] = ["new", "qualifying", "proposal_sent", "accepted", "scheduled", "in_delivery", "delivered", "closed", "lost"];

export function B2bPage() {
  const t = useTranslations("training");
  const tc = useTranslations("common");
  const te = useEnum();
  const f = useFmt();
  const db = useDB();
  const desktop = useIsDesktop();
  const requests = useScopedList("b2bRequests", "b2b.read");
  const [q, setQ] = useState("");
  const [owner, setOwner] = useState("");
  const [company, setCompany] = useState("");
  const [status, setStatus] = useState<"all" | B2BStatus>("all");

  const filtered = requests
    .filter((r) => {
      const c = db.companies[r.companyId];
      if (q && !matches(q, c?.name, r.need)) return false;
      if (owner && r.ownerUserId !== owner) return false;
      if (company && r.companyId !== company) return false;
      return true;
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const owners = [...new Set(requests.map((r) => r.ownerUserId))].map((id) => db.users[id]).filter((u) => !!u);
  const companies = [...new Set(requests.map((r) => r.companyId))].map((id) => db.companies[id]).filter((c) => !!c);
  const open = filtered.filter((r) => r.status !== "closed" && r.status !== "lost" && r.status !== "delivered");
  const pipeline = sum(open.map((r) => r.estimatedAmountMillimes ?? 0));

  return (
    <>
      <PageHeader
        title={t("b2b.title")}
        subtitle={t("b2b.subtitle", { n: open.length, amount: f.tnd(pipeline) })}
      />
      <Toolbar>
        <SearchInput value={q} onChange={setQ} placeholder={t("b2b.search")} className="sm:max-w-xs sm:flex-1" />
        <div className="grid grid-cols-2 gap-2 sm:flex">
          <Field label={t("b2b.owner")} className="sm:w-48">
            <Select value={owner} onChange={(e) => setOwner(e.target.value)}>
              <option value="">{tc("labels.all")}</option>
              {owners.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.fullName}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t("b2b.company")} className="sm:w-56">
            <Select value={company} onChange={(e) => setCompany(e.target.value)}>
              <option value="">{tc("labels.all")}</option>
              {companies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </Toolbar>

      {requests.length === 0 ? (
        <EmptyState icon={<Briefcase />} title={t("b2b.empty")} />
      ) : filtered.length === 0 ? (
        <NoResults />
      ) : desktop ? (
        <div className="-mx-2 flex gap-3 overflow-x-auto px-2 pb-4">
          {B2B_FLOW.map((s) => {
            const col = filtered.filter((r) => r.status === s);
            return (
              <section key={s} className="flex w-72 shrink-0 flex-col rounded-2xl bg-ink-50/80 p-2 ring-1 ring-ink-100">
                <header className="mb-2 flex items-center justify-between px-2 pt-1">
                  <span className="flex items-center gap-2 text-sm font-semibold text-ink-800">
                    <span className={cn("size-2 rounded-full", toneDot(statusTone("b2bStatus", s)))} />
                    {te("b2bStatus", s)}
                  </span>
                  <span className="rounded-full bg-white px-2 text-xs font-semibold text-ink-500 tabular">{col.length}</span>
                </header>
                <div className="flex flex-col gap-2">
                  {col.map((r) => (
                    <RequestCard key={r.id} request={r} />
                  ))}
                  {col.length === 0 && <p className="px-2 py-6 text-center text-xs text-ink-400">{t("b2b.columnEmpty")}</p>}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        <>
          <FilterChips
            className="mb-4"
            value={status}
            onChange={setStatus}
            options={[{ value: "all" as const, label: tc("labels.all"), count: filtered.length }, ...B2B_FLOW.map((s) => ({ value: s, label: te("b2bStatus", s), count: filtered.filter((r) => r.status === s).length }))]}
          />
          {B2B_FLOW.filter((s) => status === "all" || s === status).map((s) => {
            const list = filtered.filter((r) => r.status === s);
            if (list.length === 0) return null;
            return (
              <section key={s} className="mb-5">
                <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-ink-700">
                  <span className={cn("size-2 rounded-full", toneDot(statusTone("b2bStatus", s)))} />
                  {te("b2bStatus", s)} <span className="text-ink-400 tabular">{list.length}</span>
                </h2>
                <div className="flex flex-col gap-2">
                  {list.map((r) => (
                    <RequestCard key={r.id} request={r} />
                  ))}
                </div>
              </section>
            );
          })}
        </>
      )}
    </>
  );
}

function RequestCard({ request }: { request: B2BRequest }) {
  const t = useTranslations("training");
  const db = useDB();
  const f = useFmt();
  const company = db.companies[request.companyId];
  const owner = db.users[request.ownerUserId];
  return (
    <Link href={href.request(request.id)} className="block rounded-2xl bg-white p-3.5 shadow-card ring-1 ring-ink-100 transition hover:-translate-y-0.5 hover:shadow-float active:scale-[0.99]">
      <div className="flex items-start justify-between gap-2">
        <p className="font-semibold text-ink-900">{company?.name}</p>
        <StatusBadge group="b2bStatus" value={request.status} className="lg:hidden" />
      </div>
      <p className="mt-1 line-clamp-2 text-sm text-ink-600" dir="auto">
        {request.need}
      </p>
      <div className="mt-2 flex flex-wrap gap-1">
        {request.courseIds.map((id) => (
          <span key={id} className="rounded-md bg-ink-50 px-1.5 py-0.5 font-mono text-[11px] text-ink-600" dir="ltr">
            {db.courses[id]?.code}
          </span>
        ))}
      </div>
      <div className="mt-3 flex items-center justify-between gap-2 text-xs text-ink-500">
        <span className="inline-flex items-center gap-2">
          <span className="inline-flex items-center gap-1">
            <Users className="size-3.5" />
            {request.headcount}
          </span>
          <span className="inline-flex items-center gap-1">
            <CalendarRange className="size-3.5" />
            {f.dateShort(request.preferredFrom)}
          </span>
          <SiteChip siteId={request.siteId} compact />
        </span>
        <span className="flex items-center gap-1.5">
          {request.estimatedAmountMillimes != null && <span className="font-semibold text-ink-800 tabular">{f.tnd(request.estimatedAmountMillimes)}</span>}
          {owner && <Avatar name={owner.fullName} color={owner.avatarColor} size="xs" />}
        </span>
      </div>
      {request.status === "lost" && request.lostReason && <p className="mt-2 rounded-lg bg-rose-50 px-2 py-1 text-xs text-rose-700">{t("b2b.lostReason", { reason: request.lostReason })}</p>}
    </Link>
  );
}
