"use client";

import { ArrowRight, ExternalLink, Minus, Plus } from "lucide-react";
import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { useTranslations } from "use-intl";
import { DataTable } from "@/components/common/data-table";
import { InfoList, InfoRow } from "@/components/common/page";
import { SiteChip } from "@/components/common/status";
import { Badge, type Tone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/primitives";
import { Sheet } from "@/components/ui/sheet";
import { useCollection } from "@/data/store";
import type { AuditEntry, Id, RoleAssignment, User } from "@/domain/types";
import { useEnum, useFmt, useL } from "@/lib/i18n";
import { cn, groupBy } from "@/lib/utils";
import { auditEntityHref, diffFields, domainsOfAssignment, formatValue, type DiffRow } from "./shared";

// ───────────── Data-driven labels (audit actions, entity types, permissions) ─────────────
type DynT = { (key: string, params?: Record<string, string | number>): string; has(key: string): boolean };

/** Labels keyed by runtime values (stored action strings, permission codes): falls back to the raw code. */
export function useOrgLabels() {
  const t = useTranslations("org");
  return useMemo(() => {
    // Keys come from stored data (audit actions) or code constants; the JSON tree mirrors them.
    const dyn = t as unknown as DynT;
    const label = (key: string, fallback: string) => (dyn.has(key) ? dyn(key) : fallback);
    return {
      action: (action: string) => label(`audit.actions.${action}`, action),
      entity: (type: string) => label(`audit.entities.${type}`, type),
      family: (family: string) => label(`audit.families.${family}`, family),
      perm: (perm: string) => label(`access.perms.${perm}`, perm),
    };
  }, [t]);
}

export function actionTone(action: string): Tone {
  if (action === "access.denied" || action.endsWith("login_failed") || action.endsWith("login_refused")) return "danger";
  if (/(deactivate|disable|reject|cancel|revoke|delete|reset|restore)/.test(action)) return "warning";
  if (/(create|approve|validate|enable|reactivate|issue)/.test(action)) return "success";
  if (action.startsWith("auth.") || action.startsWith("export.") || action.startsWith("backup.")) return "info";
  return "brand";
}

const TONE_DOT: Record<Tone, string> = {
  brand: "bg-brand-500", success: "bg-emerald-500", danger: "bg-rose-500", warning: "bg-amber-500", neutral: "bg-ink-300",
  info: "bg-sky-500", violet: "bg-violet-500", accent: "bg-accent-500",
};

// ───────────── Diff viewer ─────────────
export function DiffView({ before, after }: { before: unknown; after: unknown }) {
  const t = useTranslations("org.audit");
  const rows = useMemo(() => diffFields(before, after), [before, after]);
  if (before === undefined && after === undefined) return <p className="text-sm text-ink-500">{t("noDiff")}</p>;
  if (rows.length === 0) return <p className="text-sm text-ink-500">{t("noChange")}</p>;
  return (
    <ul className="flex flex-col gap-2">
      {rows.map((r) => (
        <DiffLine key={r.path} row={r} />
      ))}
    </ul>
  );
}

function DiffLine({ row }: { row: DiffRow }) {
  return (
    <li className="rounded-xl bg-ink-50/70 p-3 ring-1 ring-ink-100">
      <div className="mb-1.5 flex items-center gap-1.5 font-mono text-xs font-semibold text-ink-600" dir="ltr">
        {row.kind === "added" ? <Plus className="size-3 text-emerald-600" /> : row.kind === "removed" ? <Minus className="size-3 text-rose-600" /> : null}
        {row.path}
      </div>
      <div className="flex flex-col gap-1.5 text-sm sm:flex-row sm:items-center">
        {row.kind !== "added" && (
          <span dir="auto" className="min-w-0 break-words rounded-lg bg-rose-50 px-2 py-1 text-rose-800 line-through decoration-rose-300">
            {formatValue(row.before)}
          </span>
        )}
        {row.kind === "changed" && <ArrowRight className="hidden size-4 shrink-0 text-ink-400 sm:block rtl:-scale-x-100" />}
        {row.kind !== "removed" && (
          <span dir="auto" className="min-w-0 break-words rounded-lg bg-emerald-50 px-2 py-1 text-emerald-800">
            {formatValue(row.after)}
          </span>
        )}
      </div>
    </li>
  );
}

// ───────────── Audit feed: timeline (mobile) / table (desktop) + detail sheet ─────────────
export function AuditFeed({ entries, empty, pageSize = 40 }: { entries: AuditEntry[]; empty?: ReactNode; pageSize?: number }) {
  const t = useTranslations("org.audit");
  const te = useEnum();
  const f = useFmt();
  const users = useCollection("users");
  const labels = useOrgLabels();
  const [openId, setOpenId] = useState<Id | null>(null);
  const open = openId ? entries.find((e) => e.id === openId) : undefined;
  const actorName = (e: AuditEntry) => (e.actorId ? (users[e.actorId]?.fullName ?? e.actorId) : t("system"));

  return (
    <>
      <DataTable
        rows={entries}
        rowKey={(e) => e.id}
        pageSize={pageSize}
        empty={empty}
        onRowClick={(e) => setOpenId(e.id)}
        initialSort={{ key: "at", dir: "desc" }}
        columns={[
          { key: "at", header: t("when"), sortValue: (e) => e.at, cell: (e) => <span className="whitespace-nowrap tabular text-ink-600">{f.dateTime(e.at)}</span> },
          {
            key: "action",
            header: t("action"),
            sortValue: (e) => e.action,
            cell: (e) => (
              <Badge tone={actionTone(e.action)} dot>
                {labels.action(e.action)}
              </Badge>
            ),
          },
          {
            key: "actor",
            header: t("actor"),
            sortValue: (e) => actorName(e),
            cell: (e) => (
              <span className="flex min-w-0 items-center gap-2">
                <Avatar name={actorName(e)} color={e.actorId ? users[e.actorId]?.avatarColor : "var(--color-ink-400)"} size="xs" />
                <span className="truncate">{actorName(e)}</span>
                {e.actorRole && <span className="truncate text-xs text-ink-400">· {te("role", e.actorRole)}</span>}
              </span>
            ),
          },
          { key: "entity", header: t("entity"), sortValue: (e) => e.entityType, cell: (e) => <span className="text-ink-600">{labels.entity(e.entityType)}</span> },
          { key: "site", header: t("site"), cell: (e) => <SiteChip siteId={e.siteId} compact /> },
        ]}
        card={(e) => <AuditCard entry={e} actor={actorName(e)} />}
      />
      <AuditDetailSheet entry={open} actor={open ? actorName(open) : ""} onClose={() => setOpenId(null)} />
    </>
  );
}

function AuditCard({ entry, actor }: { entry: AuditEntry; actor: string }) {
  const f = useFmt();
  const labels = useOrgLabels();
  return (
    <div className="flex gap-3">
      <span className={cn("mt-1.5 size-2.5 shrink-0 rounded-full", TONE_DOT[actionTone(entry.action)])} />
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <span className="font-medium text-ink-900">{labels.action(entry.action)}</span>
          <span className="shrink-0 text-xs tabular text-ink-400">{f.time(entry.at)}</span>
        </div>
        <div className="mt-0.5 truncate text-sm text-ink-500">
          {actor} · {labels.entity(entry.entityType)}
        </div>
        {(entry.siteId || entry.reason) && (
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <SiteChip siteId={entry.siteId} compact />
            {entry.reason && (
              <span dir="auto" className="truncate text-xs italic text-ink-500">
                « {entry.reason} »
              </span>
            )}
          </div>
        )}
        <div className="mt-1 text-xs text-ink-400">{f.date(entry.at)}</div>
      </div>
    </div>
  );
}

export function AuditDetailSheet({ entry, actor, onClose }: { entry: AuditEntry | undefined; actor: string; onClose: () => void }) {
  const t = useTranslations("org.audit");
  const te = useEnum();
  const f = useFmt();
  const labels = useOrgLabels();
  const href = entry ? auditEntityHref(entry.entityType, entry.entityId, entry.siteId) : null;
  return (
    <Sheet
      open={!!entry}
      onOpenChange={(o) => !o && onClose()}
      title={entry ? labels.action(entry.action) : ""}
      description={entry ? f.dateTime(entry.at) : undefined}
      side="end"
      footer={
        href ? (
          <Button asChild variant="secondary">
            <Link href={href}>
              <ExternalLink /> {t("openEntity")}
            </Link>
          </Button>
        ) : undefined
      }
    >
      {entry && (
        <div className="flex flex-col gap-5">
          <InfoList>
            <InfoRow label={t("actor")}>
              {actor}
              {entry.actorRole && <span className="block text-xs font-normal text-ink-500">{te("role", entry.actorRole)}</span>}
            </InfoRow>
            <InfoRow label={t("entity")}>
              {labels.entity(entry.entityType)}
              {entry.entityId && (
                <bdi className="block font-mono text-xs font-normal text-ink-500">{entry.entityId}</bdi>
              )}
            </InfoRow>
            {entry.siteId && (
              <InfoRow label={t("site")}>
                <SiteChip siteId={entry.siteId} />
              </InfoRow>
            )}
            {entry.reason && (
              <InfoRow label={t("reason")}>
                <span dir="auto">{entry.reason}</span>
              </InfoRow>
            )}
            <InfoRow label={t("code")}>
              <bdi className="font-mono text-xs">{entry.action}</bdi>
            </InfoRow>
          </InfoList>
          <div>
            <h4 className="mb-2 text-sm font-semibold text-ink-900">{t("changes")}</h4>
            <DiffView before={entry.before} after={entry.after} />
          </div>
          {entry.meta && Object.keys(entry.meta).length > 0 && (
            <div>
              <h4 className="mb-2 text-sm font-semibold text-ink-900">{t("meta")}</h4>
              <InfoList className="rounded-xl bg-ink-50/70 px-3">
                {Object.entries(entry.meta).map(([k, v]) => (
                  <InfoRow key={k} label={<bdi className="font-mono text-xs">{k}</bdi>}>
                    <span dir="auto" className="break-all text-xs">{formatValue(v)}</span>
                  </InfoRow>
                ))}
              </InfoList>
            </div>
          )}
        </div>
      )}
    </Sheet>
  );
}

/** Compact vertical history (detail pages' "Historique" tab), grouped by day. */
export function AuditTimeline({ entries }: { entries: AuditEntry[] }) {
  const f = useFmt();
  const users = useCollection("users");
  const labels = useOrgLabels();
  const t = useTranslations("org.audit");
  const [openId, setOpenId] = useState<Id | null>(null);
  const sorted = useMemo(() => [...entries].sort((a, b) => b.at.localeCompare(a.at)), [entries]);
  const days = useMemo(() => groupBy(sorted, (e) => e.at.slice(0, 10)), [sorted]);
  const open = openId ? entries.find((e) => e.id === openId) : undefined;
  const actorName = (e: AuditEntry) => (e.actorId ? (users[e.actorId]?.fullName ?? e.actorId) : t("system"));
  return (
    <>
      <div className="flex flex-col gap-5">
        {[...days.entries()].map(([day, list]) => (
          <div key={day}>
            <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-400">{f.dateLong(day)}</div>
            <ol className="relative flex flex-col gap-1">
              {list.map((e) => (
                <li key={e.id}>
                  <button type="button" onClick={() => setOpenId(e.id)} className="flex w-full items-start gap-3 rounded-xl px-2 py-2 text-start transition hover:bg-ink-50">
                    <span className={cn("mt-1.5 size-2.5 shrink-0 rounded-full", TONE_DOT[actionTone(e.action)])} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium text-ink-900">{labels.action(e.action)}</span>
                      <span className="block truncate text-xs text-ink-500">
                        {actorName(e)} · {f.time(e.at)}
                        {e.reason ? ` · « ${e.reason} »` : ""}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          </div>
        ))}
      </div>
      <AuditDetailSheet entry={open} actor={open ? actorName(open) : ""} onClose={() => setOpenId(null)} />
    </>
  );
}

// ───────────── Role / scope presentation ─────────────
export function ScopeChips({ assignment }: { assignment: RoleAssignment }) {
  const t = useTranslations("org.users");
  const te = useEnum();
  const sites = assignment.scope.sites;
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      {sites === "all" ? <Badge tone="brand">{t("allSites")}</Badge> : sites.map((s) => <SiteChip key={s} siteId={s} />)}
      {(assignment.delegatedDomains ?? []).map((d) => (
        <Badge key={d} tone="violet">
          {t("delegated", { domain: te("domain", d) })}
        </Badge>
      ))}
    </span>
  );
}

/** "Cet utilisateur verra : HLV Hammamet — RH, Formation" for each assignment. */
export function ScopePreview({ user, className }: { user: Pick<User, "fullName" | "roleAssignments" | "active">; className?: string }) {
  const t = useTranslations("org.users");
  const te = useEnum();
  const l = useL();
  const sites = useCollection("sites");
  const lines = user.roleAssignments.map((a, i) => {
    const where = a.scope.sites === "all" ? t("allSites") : a.scope.sites.map((s) => (sites[s] ? l(sites[s].name) : s)).join(", ") || t("noSite");
    const what = domainsOfAssignment(a).map((d) => te("domain", d)).join(", ");
    return { key: `${a.role}-${i}`, role: te("role", a.role), where, what };
  });
  return (
    <div className={cn("rounded-2xl bg-brand-50/70 p-4 ring-1 ring-brand-100", className)}>
      <p className="text-sm font-semibold text-brand-900">{t("previewTitle", { name: user.fullName || t("thisUser") })}</p>
      {!user.active && <p className="mt-1 text-sm text-rose-700">{t("previewInactive")}</p>}
      {lines.length === 0 ? (
        <p className="mt-1 text-sm text-brand-800">{t("previewNothing")}</p>
      ) : (
        <ul className="mt-2 flex flex-col gap-1.5">
          {lines.map((x) => (
            <li key={x.key} className="text-sm text-brand-900">
              <span className="font-semibold">{x.where}</span>
              {x.what && <span> — {x.what}</span>}
              <span className="text-brand-700"> ({x.role})</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Small colored square with an icon (settings hub, quick links). */
export function IconTile({ children, tone = "brand", className }: { children: ReactNode; tone?: "brand" | "accent" | "violet" | "sky" | "emerald" | "amber" | "rose"; className?: string }) {
  const tones = {
    brand: "bg-brand-50 text-brand-600",
    accent: "bg-accent-50 text-accent-600",
    violet: "bg-violet-50 text-violet-600",
    sky: "bg-sky-50 text-sky-600",
    emerald: "bg-emerald-50 text-emerald-600",
    amber: "bg-amber-50 text-amber-700",
    rose: "bg-rose-50 text-rose-600",
  };
  return <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-xl [&_svg]:size-5", tones[tone], className)}>{children}</span>;
}
