"use client";

import { CalendarRange, ClipboardList, MapPin, Users } from "lucide-react";
import { useState } from "react";
import { useTranslations } from "use-intl";
import { Timeline } from "@/components/common/controls";
import { EmptyState, InfoList, InfoRow, PageHeader } from "@/components/common/page";
import { SiteChip, StatusBadge } from "@/components/common/status";
import { Sheet } from "@/components/ui/sheet";
import { useDB } from "@/data/store";
import type { B2BRequest } from "@/domain/types";
import { useEnum, useFmt, useL } from "@/lib/i18n";
import { useClientData } from "./data";

export function ClientRequestsPage() {
  const t = useTranslations("lms.client.requests");
  const f = useFmt();
  const te = useEnum();
  const { requests } = useClientData();
  const [open, setOpen] = useState<B2BRequest | null>(null);
  return (
    <div className="animate-fade-in">
      <PageHeader title={t("title")} subtitle={t("subtitle", { n: requests.length })} />
      {requests.length === 0 ? (
        <EmptyState icon={<ClipboardList />} title={t("empty")} />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {requests.map((r) => (
            <li key={r.id}>
              <button type="button" onClick={() => setOpen(r)} className="flex h-full w-full flex-col gap-3 rounded-2xl bg-white p-4 text-start shadow-card ring-1 ring-ink-100 transition hover:shadow-float active:scale-[0.99]">
                <div className="flex items-center justify-between gap-2">
                  <StatusBadge group="b2bStatus" value={r.status} />
                  <span className="text-xs text-ink-400">{f.date(r.createdAt)}</span>
                </div>
                <p className="line-clamp-3 font-medium text-ink-900" dir="auto">
                  {r.need}
                </p>
                <div className="mt-auto flex flex-wrap gap-x-3 gap-y-1 text-xs text-ink-500">
                  <span className="inline-flex items-center gap-1">
                    <Users className="size-3.5" />
                    {t("headcount", { n: r.headcount })}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <CalendarRange className="size-3.5" />
                    {f.dateShort(r.preferredFrom)} → {f.dateShort(r.preferredTo)}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="size-3.5" />
                    {te("b2bLocation", r.location)}
                  </span>
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}
      {open && <RequestSheet request={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

function RequestSheet({ request, onClose }: { request: B2BRequest; onClose: () => void }) {
  const t = useTranslations("lms.client.requests");
  const te = useEnum();
  const f = useFmt();
  const l = useL();
  const db = useDB();
  return (
    <Sheet open onOpenChange={(o) => !o && onClose()} title={t("detailTitle")} side="end">
      <div className="flex flex-col gap-5">
        <p className="rounded-2xl bg-sand-50 p-4 text-ink-800" dir="auto">
          {request.need}
        </p>
        <InfoList>
          <InfoRow label={t("status")}>
            <StatusBadge group="b2bStatus" value={request.status} />
          </InfoRow>
          <InfoRow label={t("courses")}>
            <div className="flex flex-col items-end gap-0.5">
              {request.courseIds.map((id) => (
                <span key={id}>{l(db.courses[id]?.title) || id}</span>
              ))}
            </div>
          </InfoRow>
          <InfoRow label={t("headcountLabel")}>{request.headcount}</InfoRow>
          <InfoRow label={t("period")}>
            {f.date(request.preferredFrom)} → {f.date(request.preferredTo)}
          </InfoRow>
          <InfoRow label={t("modality")}>{te("modality", request.preferredModality)}</InfoRow>
          <InfoRow label={t("location")}>{te("b2bLocation", request.location)}</InfoRow>
          <InfoRow label={t("site")}>
            <SiteChip siteId={request.siteId} />
          </InfoRow>
        </InfoList>
        <div>
          <h3 className="mb-3 text-sm font-semibold text-ink-900">{t("history")}</h3>
          <Timeline
            items={[...request.history].reverse().map((h, i) => ({
              id: `${h.at}-${i}`,
              title: te("b2bStatus", h.status),
              meta: f.dateTime(h.at),
              body: h.comment,
              tone: h.status === "lost" ? "danger" : i === 0 ? "brand" : "neutral",
            }))}
          />
        </div>
      </div>
    </Sheet>
  );
}
