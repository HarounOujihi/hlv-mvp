"use client";

import { ArrowRight, Building2, CalendarPlus, Check, Mail, MessageSquarePlus, Phone, ThumbsDown, UserPlus } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Textarea } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { ConfirmSheet, Timeline } from "@/components/common/controls";
import { ForbiddenState, InfoList, InfoRow, NotFoundState, PageHeader } from "@/components/common/page";
import { SiteChip, StatusBadge } from "@/components/common/status";
import { commit } from "@/data/actions";
import { useUser } from "@/data/auth";
import { useScopedList, useScopedRecord } from "@/data/scoped";
import { useDB } from "@/data/store";
import { can } from "@/domain/permissions";
import { seatsTaken } from "@/domain/rules/training";
import type { B2BRequest, B2BStatus } from "@/domain/types";
import { nowISO, today } from "@/lib/clock";
import { useEnum, useFmt, useL, useTranslations } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { effectiveStatus, href } from "../shared/lib";
import { SessionCard } from "../shared/ui";

const STEPS: B2BStatus[] = ["new", "qualifying", "proposal_sent", "accepted", "scheduled", "in_delivery", "delivered", "closed"];

export function RequestPage() {
  const params = useSearchParams();
  const res = useScopedRecord("b2bRequests", params.get("id"), "b2b.read");
  if (res.status === "missing") return <NotFoundState backHref="/training/b2b/" />;
  if (res.status === "forbidden") return <ForbiddenState />;
  return <RequestView request={res.record} />;
}

function RequestView({ request }: { request: B2BRequest }) {
  const t = useTranslations("training");
  const tc = useTranslations("common");
  const te = useEnum();
  const l = useL();
  const f = useFmt();
  const db = useDB();
  const user = useUser();
  const enrollments = useScopedList("enrollments", "b2b.read");
  const [advance, setAdvance] = useState<B2BStatus | null>(null);
  const [comment, setComment] = useState("");
  const [commenting, setCommenting] = useState(false);
  const [losing, setLosing] = useState(false);
  const company = db.companies[request.companyId];
  const contact = company?.contacts.find((c) => c.id === request.contactId);
  const manage = can(user, "b2b.manage", request.siteId);
  const idx = STEPS.indexOf(request.status);
  const next = idx >= 0 ? STEPS[idx + 1] : undefined;
  const terminal = request.status === "closed" || request.status === "lost";
  const sessions = request.sessionIds.map((id) => db.sessions[id]).filter((s) => !!s);

  const move = (to: B2BStatus, note: string, action = "b2b.status") => {
    const r = commit(user, { perm: "b2b.manage", action, entityType: "b2bRequest", entityId: request.id, siteId: request.siteId, before: { status: request.status }, after: { status: to }, reason: note || undefined }, (d) => {
      const req = d.b2bRequests[request.id];
      if (!req) return;
      req.status = to;
      if (to === "lost") req.lostReason = note;
      req.history.push({ status: to, at: nowISO(), by: user.id, comment: note || undefined });
    });
    if (r.ok) toast.success(t("b2b.moved", { status: te("b2bStatus", to) }));
  };
  const addComment = () => {
    const r = commit(user, { perm: "b2b.manage", action: "b2b.comment", entityType: "b2bRequest", entityId: request.id, siteId: request.siteId, reason: comment }, (d) => {
      d.b2bRequests[request.id]?.history.push({ status: request.status, at: nowISO(), by: user.id, comment: comment.trim() });
    });
    if (r.ok) {
      setComment("");
      setCommenting(false);
    }
  };

  return (
    <>
      <PageHeader
        backHref="/training/b2b/"
        eyebrow={t("b2b.request")}
        title={company?.name ?? "—"}
        actions={
          manage && !terminal ? (
            <>
              {next && (
                <Button size="sm" onClick={() => setAdvance(next)}>
                  {t("b2b.advanceTo", { status: te("b2bStatus", next) })}
                  <ArrowRight className="rtl:-scale-x-100" />
                </Button>
              )}
              {can(user, "session.manage", request.siteId) && (
                <Button size="sm" variant="secondary" asChild>
                  <Link href={href.newSession({ b2b: request.id })}>
                    <CalendarPlus />
                    {t("b2b.createSession")}
                  </Link>
                </Button>
              )}
              <Button size="sm" variant="ghost" onClick={() => setCommenting(true)}>
                <MessageSquarePlus />
                {t("b2b.addComment")}
              </Button>
              <Button size="sm" variant="danger-soft" onClick={() => setLosing(true)}>
                <ThumbsDown />
                {t("b2b.markLost")}
              </Button>
            </>
          ) : undefined
        }
      >
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge group="b2bStatus" value={request.status} size="md" />
          <SiteChip siteId={request.siteId} />
          {request.estimatedAmountMillimes != null && <span className="text-sm font-semibold text-ink-700 tabular">{f.tnd(request.estimatedAmountMillimes)}</span>}
        </div>
      </PageHeader>

      {request.status !== "lost" ? (
        <ol className="scrollbar-none -mx-4 mb-5 flex gap-1 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          {STEPS.map((s, i) => (
            <li key={s} className="flex min-w-24 flex-1 flex-col gap-1.5">
              <span className={cn("h-1.5 rounded-full", i <= idx ? "bg-brand-500" : "bg-ink-200")} />
              <span className={cn("flex items-center gap-1 text-[11px] font-medium", i === idx ? "text-brand-700" : i < idx ? "text-ink-600" : "text-ink-400")}>
                {i < idx && <Check className="size-3" />}
                {te("b2bStatus", s)}
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="mb-5 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-800 ring-1 ring-rose-200">{t("b2b.lostReason", { reason: request.lostReason ?? "—" })}</p>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="flex flex-col gap-4 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>{t("b2b.need")}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <p className="whitespace-pre-line text-ink-700" dir="auto">
                {request.need}
              </p>
              <ul className="flex flex-col gap-2">
                {request.courseIds.map((id) => {
                  const c = db.courses[id];
                  return c ? (
                    <li key={id}>
                      <Link href={href.course(id)} className="flex items-center justify-between gap-2 rounded-xl bg-ink-50 px-3 py-2 text-sm hover:bg-brand-50">
                        <span className="font-medium text-ink-800">{l(c.title)}</span>
                        <span className="font-mono text-xs text-ink-500" dir="ltr">
                          {c.code}
                        </span>
                      </Link>
                    </li>
                  ) : null;
                })}
              </ul>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{t("b2b.sessions")}</CardTitle>
              {sessions.length > 0 && manage && (
                <Button size="sm" variant="ghost" asChild>
                  <Link href={href.session(sessions[0]?.id ?? "", "participants")}>
                    <UserPlus />
                    {t("b2b.enrolStaff")}
                  </Link>
                </Button>
              )}
            </CardHeader>
            <CardContent>
              {sessions.length === 0 ? (
                <p className="text-sm text-ink-500">{t("b2b.noSessions")}</p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {sessions.map((s) => (
                    <SessionCard key={s.id} session={s} status={effectiveStatus(s, today())} taken={seatsTaken(enrollments, s.id)} />
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{t("b2b.history")}</CardTitle>
            </CardHeader>
            <CardContent>
              <Timeline
                items={[...request.history].reverse().map((h, i) => ({
                  id: `${h.at}-${i}`,
                  title: te("b2bStatus", h.status),
                  meta: `${f.dateTime(h.at)} · ${db.users[h.by]?.fullName ?? "—"}`,
                  body: h.comment ? <span dir="auto">{h.comment}</span> : undefined,
                  tone: h.status === "lost" ? "danger" : h.status === "closed" || h.status === "delivered" ? "success" : "brand",
                }))}
              />
            </CardContent>
          </Card>
        </div>
        <Card>
          <CardContent className="pt-2">
            <InfoList>
              <InfoRow label={t("b2b.company")}>
                {company ? (
                  <Link href={href.company(company.id)} className="inline-flex items-center gap-1 text-brand-700 hover:underline">
                    <Building2 className="size-3.5" />
                    {company.name}
                  </Link>
                ) : (
                  "—"
                )}
              </InfoRow>
              {contact && (
                <InfoRow label={t("b2b.contact")}>
                  <span className="flex flex-col items-end gap-0.5">
                    <span>{contact.name}</span>
                    <span className="text-xs font-normal text-ink-500">{contact.role}</span>
                    <a href={`mailto:${contact.email}`} className="inline-flex items-center gap-1 text-xs font-normal text-brand-700" dir="ltr">
                      <Mail className="size-3" />
                      {contact.email}
                    </a>
                    <a href={`tel:${contact.phone}`} className="inline-flex items-center gap-1 text-xs font-normal text-brand-700" dir="ltr">
                      <Phone className="size-3" />
                      {contact.phone}
                    </a>
                  </span>
                </InfoRow>
              )}
              <InfoRow label={t("b2b.headcount")}>{request.headcount}</InfoRow>
              <InfoRow label={t("b2b.period")}>
                <bdi>
                  {f.date(request.preferredFrom)} → {f.date(request.preferredTo)}
                </bdi>
              </InfoRow>
              <InfoRow label={t("sessions.filter.modality")}>{te("modality", request.preferredModality)}</InfoRow>
              <InfoRow label={t("b2b.location")}>{te("b2bLocation", request.location)}</InfoRow>
              <InfoRow label={t("b2b.amount")}>{request.estimatedAmountMillimes != null ? f.tnd(request.estimatedAmountMillimes) : "—"}</InfoRow>
              <InfoRow label={t("b2b.owner")}>{db.users[request.ownerUserId]?.fullName ?? "—"}</InfoRow>
              <InfoRow label={t("b2b.createdAt")}>{f.date(request.createdAt)}</InfoRow>
            </InfoList>
            <p className="mt-3 text-[11px] text-ink-400">{t("b2b.amountNote")}</p>
          </CardContent>
        </Card>
      </div>

      <Sheet
        open={!!advance || commenting}
        onOpenChange={(o) => {
          if (!o) {
            setAdvance(null);
            setCommenting(false);
          }
        }}
        title={advance ? t("b2b.advanceTo", { status: te("b2bStatus", advance) }) : t("b2b.addComment")}
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => {
                setAdvance(null);
                setCommenting(false);
              }}
            >
              {tc("actions.cancel")}
            </Button>
            <Button
              disabled={commenting && !comment.trim()}
              onClick={() => {
                if (advance) {
                  move(advance, comment.trim());
                  setAdvance(null);
                  setComment("");
                } else addComment();
              }}
            >
              {tc("actions.confirm")}
            </Button>
          </>
        }
      >
        <Field label={advance ? `${tc("labels.comment")} (${tc("labels.optional")})` : tc("labels.comment")}>
          <Textarea value={comment} onChange={(e) => setComment(e.target.value)} />
        </Field>
      </Sheet>
      <ConfirmSheet open={losing} onOpenChange={setLosing} title={t("b2b.markLost")} tone="danger" requireReason onConfirm={(reason) => move("lost", reason, "b2b.lost")} />
    </>
  );
}
