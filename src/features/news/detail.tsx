"use client";

import { Archive, BarChart3, CheckCircle2, Eye, Pencil, Pin, PinOff, Users } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { useTranslations } from "use-intl";
import { ConfirmSheet } from "@/components/common/controls";
import { ForbiddenState, InfoList, InfoRow, NotFoundState, PageHeader } from "@/components/common/page";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Avatar, ProgressBar, ProgressRing } from "@/components/ui/primitives";
import { commit, recordAudit } from "@/data/actions";
import { useUser } from "@/data/auth";
import { useDB } from "@/data/store";
import { canManage, canSee, isLive, recipients } from "@/domain/rules/audience";
import type { Announcement, User } from "@/domain/types";
import { useNow } from "@/lib/clock";
import { useEnum, useFmt } from "@/lib/i18n";
import { ratio } from "@/lib/utils";
import { AckButton, AnnStatusBadge, AudienceChips, AuthorLine, CategoryChip, CATEGORY_STYLE, displayStatus, EventBlock, FallbackBadge, MarkdownText, markRead, REACTIONS, reactionCounts, ReactionsBar, annTime, useAnnContent } from "./shared";

export function NewsDetailPage() {
  const id = useSearchParams().get("id") ?? "";
  const db = useDB();
  const user = useUser();
  const nowMs = useNow(15_000);
  const ann = db.announcements[id];
  const visible = !!ann && canSee(db, user, ann, nowMs);
  const live = !!ann && isLive(ann, nowMs);
  const audited = useRef<string | null>(null);

  useEffect(() => {
    if (!ann || visible || audited.current === ann.id) return;
    audited.current = ann.id;
    recordAudit(user, { action: "access.denied", entityType: "announcement", entityId: ann.id, siteId: ann.siteId ?? undefined, meta: { perm: "announcement.read" } });
  }, [ann, visible, user]);

  useEffect(() => {
    if (ann && visible && live && ann.authorId !== user.id && !ann.reads[user.id]) markRead(ann.id, user.id);
  }, [ann, visible, live, user.id]);

  if (!ann) return <NotFoundState backHref="/news/" />;
  if (!visible) return <ForbiddenState />;
  return <Detail ann={ann} user={user} nowMs={nowMs} />;
}

function Detail({ ann, user, nowMs }: { ann: Announcement; user: User; nowMs: number }) {
  const t = useTranslations("news");
  const f = useFmt();
  const te = useEnum();
  const db = useDB();
  const content = useAnnContent();
  const title = content(ann.title);
  const body = content(ann.body);
  const status = displayStatus(ann, nowMs);
  const manager = canManage(user, ann);
  const style = CATEGORY_STYLE[ann.category];

  return (
    <div className="mx-auto max-w-6xl animate-fade-in">
      <PageHeader
        backHref="/news/"
        eyebrow={t("detail.eyebrow")}
        title={<span lang={title.lang} dir={title.dir ?? "auto"}>{title.text}</span>}
        actions={manager && <ManageActions ann={ann} user={user} />}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <CategoryChip category={ann.category} />
          <AudienceChips audience={ann.audience} />
          {status !== "published" && <AnnStatusBadge status={status} />}
          {ann.pinned && (
            <span className="inline-flex items-center gap-1 rounded-full bg-accent-50 px-2 py-0.5 text-xs font-semibold text-accent-700 ring-1 ring-inset ring-accent-200">
              <Pin className="size-3 rotate-45" />
              {t("card.pinned")}
            </span>
          )}
          {title.fallback && <FallbackBadge />}
        </div>
      </PageHeader>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-2">
          <Card className="overflow-hidden">
            <div className={`h-1.5 ${style.bar}`} />
            <CardContent className="flex flex-col gap-5 sm:p-6">
              <AuthorLine author={db.users[ann.authorId]} at={annTime(ann)} />
              {status !== "published" && <p className="rounded-xl bg-sky-50 px-3 py-2 text-sm text-sky-800">{t("detail.notLive", { status: t(`status.${status}`) })}</p>}
              <MarkdownText text={body.text} lang={body.lang} dir={body.dir} className="text-base text-ink-800" />
              {ann.event && <EventBlock ann={ann} />}
              <div className="flex flex-col gap-3 border-t border-ink-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
                <ReactionsBar ann={ann} userId={user.id} disabled={!isLive(ann, nowMs)} />
                {isLive(ann, nowMs) && ann.authorId !== user.id && <AckButton ann={ann} userId={user.id} />}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent>
              <InfoList>
                <InfoRow label={t("detail.author")}>{db.users[ann.authorId]?.fullName ?? "—"}</InfoRow>
                {ann.publishedAt && <InfoRow label={t("detail.publishedAt")}>{f.dateTime(ann.publishedAt)}</InfoRow>}
                {ann.scheduledFor && status === "scheduled" && <InfoRow label={t("status.scheduled")}>{f.dateTime(ann.scheduledFor)}</InfoRow>}
                {ann.expiresAt && <InfoRow label={t("status.expired")}>{f.dateTime(ann.expiresAt)}</InfoRow>}
                <InfoRow label={t("detail.audience")}>
                  {ann.audience.roles === "all" ? t("detail.allRoles") : ann.audience.roles.map((r) => te("role", r)).join(", ")}
                </InfoRow>
                {!!ann.audience.departmentKinds?.length && (
                  <InfoRow label={t("detail.departments")}>{ann.audience.departmentKinds.map((k) => te("departmentKind", k)).join(", ")}</InfoRow>
                )}
              </InfoList>
            </CardContent>
          </Card>
        </div>

        {manager && <StatsPanel ann={ann} />}
      </div>
    </div>
  );
}

function ManageActions({ ann, user }: { ann: Announcement; user: User }) {
  const t = useTranslations("news.detail");
  const tc = useTranslations("news.compose.toast");
  const [archiveOpen, setArchiveOpen] = useState(false);
  const base = { perm: "announcement.publish" as const, entityType: "announcement", entityId: ann.id, siteId: ann.siteId ?? undefined };

  const togglePin = () => {
    const pinned = !ann.pinned;
    const res = commit(user, { ...base, action: "announcement.update", before: { pinned: ann.pinned }, after: { pinned } }, (d) => {
      const a = d.announcements[ann.id];
      if (a) a.pinned = pinned;
    });
    if (res.ok) toast.success(pinned ? t("pinnedToast") : t("unpinnedToast"));
    else toast.error(tc("forbidden"));
  };

  const archive = () => {
    const res = commit(user, { ...base, action: "announcement.archive", before: { status: ann.status }, after: { status: "archived" } }, (d) => {
      const a = d.announcements[ann.id];
      if (a) {
        a.status = "archived";
        a.pinned = false;
      }
    });
    if (res.ok) toast.success(t("archived"));
    else toast.error(tc("forbidden"));
  };

  return (
    <>
      <Button asChild variant="secondary">
        <Link href={`/news/new/?id=${ann.id}`}>
          <Pencil /> {t("edit")}
        </Link>
      </Button>
      {ann.status !== "archived" && (
        <>
          <Button variant="secondary" onClick={togglePin}>
            {ann.pinned ? <PinOff /> : <Pin />} {ann.pinned ? t("unpin") : t("pin")}
          </Button>
          <Button variant="danger-soft" onClick={() => setArchiveOpen(true)}>
            <Archive /> {t("archive")}
          </Button>
        </>
      )}
      <ConfirmSheet open={archiveOpen} onOpenChange={setArchiveOpen} title={t("archiveTitle")} description={t("archiveBody")} tone="danger" confirmLabel={t("archive")} onConfirm={archive} />
    </>
  );
}

function StatsPanel({ ann }: { ann: Announcement }) {
  const t = useTranslations("news");
  const f = useFmt();
  const db = useDB();
  const stats = useMemo(() => {
    const list = recipients(db, ann.audience).filter((u) => u.id !== ann.authorId);
    const read = list.filter((u) => ann.reads[u.id]).length;
    const acked = list.filter((u) => ann.acks[u.id]).length;
    const pending = ann.requireAck ? list.filter((u) => !ann.acks[u.id]) : list.filter((u) => !ann.reads[u.id]);
    return { total: list.length, read, acked, pending };
  }, [db, ann]);
  const counts = reactionCounts(ann);
  const totalReactions = counts.like + counts.celebrate + counts.thanks;
  const readRate = ratio(stats.read, stats.total);
  const ackRate = ratio(stats.acked, stats.total);

  return (
    <aside className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <div>
            <CardTitle className="flex items-center gap-1.5">
              <BarChart3 className="size-4 text-brand-600" />
              {t("detail.statsTitle")}
            </CardTitle>
            <CardDescription>{t("detail.statsHint")}</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex items-center gap-3 rounded-xl bg-sand-100 p-3">
            <span className="flex size-11 items-center justify-center rounded-xl bg-white text-brand-700 shadow-soft">
              <Users className="size-5" />
            </span>
            <div>
              <div className="text-2xl font-bold tabular text-ink-900">{f.number(stats.total)}</div>
              <div className="text-xs text-ink-500">{t("detail.recipients")}</div>
            </div>
          </div>
          <div className={`grid gap-3 ${ann.requireAck ? "grid-cols-2" : "grid-cols-1"}`}>
            <RateTile icon={<Eye className="size-4" />} label={t("detail.readRate")} rate={readRate} detail={t("detail.readOf", { read: stats.read, total: stats.total })} color="var(--color-brand-500)" />
            {ann.requireAck && (
              <RateTile icon={<CheckCircle2 className="size-4" />} label={t("detail.ackRate")} rate={ackRate} detail={t("detail.readOf", { read: stats.acked, total: stats.total })} color="var(--color-accent-500)" />
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">{ann.requireAck ? t("detail.notAcked", { n: stats.pending.length }) : t("detail.notRead", { n: stats.pending.length })}</CardTitle>
        </CardHeader>
        <CardContent>
          {stats.pending.length === 0 ? (
            <p className="flex items-center gap-1.5 text-sm text-emerald-700">
              <CheckCircle2 className="size-4" />
              {ann.requireAck ? t("detail.allAcked") : t("detail.allReadDone")}
            </p>
          ) : (
            <ul className="scrollbar-thin -mx-1 flex max-h-72 flex-col overflow-y-auto">
              {stats.pending.map((u) => (
                <li key={u.id} className="flex items-center gap-2.5 rounded-lg px-1 py-1.5">
                  <Avatar name={u.fullName} color={u.avatarColor} size="xs" />
                  <span className="min-w-0 truncate text-sm text-ink-800">{u.fullName}</span>
                  {ann.reads[u.id] && <Eye className="ms-auto size-3.5 shrink-0 text-ink-400" />}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">{t("detail.reactions")}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-2.5">
          {totalReactions === 0 ? (
            <p className="text-sm text-ink-500">{t("detail.noReactions")}</p>
          ) : (
            REACTIONS.map(({ key, icon: Icon }) => (
              <div key={key} className="flex items-center gap-2.5 text-sm">
                <Icon className="size-4 shrink-0 text-ink-500" />
                <span className="w-16 shrink-0 text-ink-700">{t(`reaction.${key}`)}</span>
                <ProgressBar value={counts[key] / totalReactions} tone={key === "thanks" ? "danger" : key === "celebrate" ? "warning" : "brand"} />
                <span className="w-6 shrink-0 text-end tabular text-ink-600">{counts[key]}</span>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </aside>
  );
}

function RateTile({ icon, label, rate, detail, color }: { icon: ReactNode; label: string; rate: number | null; detail: string; color: string }) {
  const f = useFmt();
  return (
    <div className="flex items-center gap-3 rounded-xl p-2 ring-1 ring-inset ring-ink-100">
      <ProgressRing value={rate ?? 0} size={52} stroke={5} color={color}>
        {f.pct(rate)}
      </ProgressRing>
      <div className="min-w-0">
        <div className="flex items-center gap-1 text-sm font-medium text-ink-800">
          {icon}
          {label}
        </div>
        <div className="text-xs tabular text-ink-500">{detail}</div>
      </div>
    </div>
  );
}
