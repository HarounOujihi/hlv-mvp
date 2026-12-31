"use client";

import { Award, ArrowUpCircle, CheckCircle2, ClipboardPaste, Clock, MoreVertical, TriangleAlert, UserPlus, UserRoundPlus, XCircle } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { Avatar, Menu, MenuContent, MenuItem, MenuTrigger, ProgressBar } from "@/components/ui/primitives";
import { Sheet } from "@/components/ui/sheet";
import { ConfirmSheet, FilterChips, SearchInput, Toolbar } from "@/components/common/controls";
import { DataTable, type Column } from "@/components/common/data-table";
import { EmptyState } from "@/components/common/page";
import { StatusBadge } from "@/components/common/status";
import { useUser } from "@/data/auth";
import { useScopedList } from "@/data/scoped";
import { useDB } from "@/data/store";
import { can } from "@/domain/permissions";
import { learnerOverlaps } from "@/domain/rules/conflicts";
import { SEAT_STATUSES } from "@/domain/rules/training";
import type { Enrollment, Id, Session } from "@/domain/types";
import { useFmt, useTranslations } from "@/lib/i18n";
import { cn, matches } from "@/lib/utils";
import { createLearner, findDuplicates, QuickCreateLearnerSheet } from "../learners/quick-create";
import { href, personName } from "../shared/lib";
import { enrollLearners, issueCertificate, setEnrollmentStatus, type ParticipantRow, type SessionData } from "./session-data";

type Filter = "all" | "seated" | "pending" | "waitlisted" | "cancelled";

export function ParticipantsTab({ session, data }: { session: Session; data: SessionData }) {
  const t = useTranslations("training");
  const tc = useTranslations("common");
  const user = useUser();
  const db = useDB();
  const f = useFmt();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [adding, setAdding] = useState(false);
  const [creating, setCreating] = useState(false);
  const [importing, setImporting] = useState(false);
  const [cancelling, setCancelling] = useState<Enrollment | null>(null);
  const manage = can(user, "enrollment.manage", session.siteId) && session.status !== "closed" && session.status !== "cancelled";
  const issue = can(user, "certificate.issue", session.siteId);
  const free = session.capacity - data.seated.length;

  const rows = data.participants.filter((p) => {
    if (q && !matches(q, personName(p.learner), p.learner?.email, p.learner?.phone)) return false;
    if (filter === "seated") return SEAT_STATUSES[p.enrollment.status];
    if (filter === "all") return p.enrollment.status !== "cancelled";
    return p.enrollment.status === filter;
  });

  const act = (e: Enrollment, to: "validated" | "waitlisted") => {
    if (to === "validated" && free <= 0 && !SEAT_STATUSES[e.status]) {
      toast.error(t("participants.full"));
      return;
    }
    const r = setEnrollmentStatus(user, session, e, to);
    if (r.ok) toast.success(t(`participants.done.${to}`));
  };
  const promote = () => {
    const first = data.waitlist[0];
    if (first) act(first, "validated");
  };
  const enroll = (ids: Id[], source: Enrollment["source"]) => {
    const r = enrollLearners(user, session, ids, source);
    if (r.ok) toast.success(t("participants.enrolled", { n: ids.length }));
  };

  const certCell = (p: ParticipantRow) => {
    if (p.certificate) return <StatusBadge group="certificateStatus" value={p.certificate.status} />;
    if (!p.eligibility) return <span className="text-ink-300">—</span>;
    return p.eligibility.eligible ? (
      <Badge tone="success">{t("participants.eligible")}</Badge>
    ) : (
      <Badge tone="warning" title={p.eligibility.reasons.map((r) => t(`participants.reason.${r}`)).join(", ")}>
        {t("participants.notEligible")}
      </Badge>
    );
  };

  const actions = (p: ParticipantRow) => {
    const e = p.enrollment;
    const canIssue = issue && !p.certificate && p.eligibility?.eligible && (session.status === "closed" || data.status === "completed");
    if (!manage && !canIssue) return null;
    return (
      <Menu>
        <MenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label={tc("labels.actions")}>
            <MoreVertical />
          </Button>
        </MenuTrigger>
        <MenuContent>
          {manage && (e.status === "pending" || e.status === "waitlisted") && (
            <MenuItem onSelect={() => act(e, "validated")}>
              <CheckCircle2 />
              {t("participants.validate")}
            </MenuItem>
          )}
          {manage && (e.status === "pending" || e.status === "validated") && (
            <MenuItem onSelect={() => act(e, "waitlisted")}>
              <Clock />
              {t("participants.waitlist")}
            </MenuItem>
          )}
          {canIssue && (
            <MenuItem onSelect={() => issueCertificate(user, session, e).ok && toast.success(t("participants.certIssued"))}>
              <Award />
              {t("participants.issue")}
            </MenuItem>
          )}
          {manage && e.status !== "cancelled" && e.status !== "completed" && e.status !== "failed" && (
            <MenuItem onSelect={() => setCancelling(e)} className="text-rose-700">
              <XCircle />
              {t("participants.cancel")}
            </MenuItem>
          )}
        </MenuContent>
      </Menu>
    );
  };

  const columns: Column<ParticipantRow>[] = [
    {
      key: "name",
      header: t("participants.learner"),
      sortValue: (p) => personName(p.learner),
      cell: (p) => (
        <Link href={href.learner(p.enrollment.learnerId)} className="flex items-center gap-2.5 hover:text-brand-700">
          <Avatar name={personName(p.learner)} size="sm" />
          <span>
            <span className="block font-medium">{personName(p.learner)}</span>
            {p.learner?.companyId && <span className="text-xs text-ink-500">{db.companies[p.learner.companyId]?.name}</span>}
          </span>
        </Link>
      ),
    },
    { key: "status", header: tc("labels.status"), cell: (p) => <StatusBadge group="enrollmentStatus" value={p.enrollment.status} />, sortValue: (p) => p.enrollment.status },
    { key: "att", header: t("kpi.attendance"), align: "end", sortValue: (p) => p.stats.attendancePct ?? -1, cell: (p) => <span className={cn("tabular", p.stats.attendancePct != null && p.stats.attendancePct < 0.8 && "font-semibold text-rose-600")}>{f.pct(p.stats.attendancePct)}</span> },
    {
      key: "progress",
      header: t("kpi.progress"),
      sortValue: (p) => p.stats.progressPct,
      cell: (p) => (
        <span className="flex items-center gap-2">
          <ProgressBar value={p.stats.progressPct} className="h-1.5 w-16" />
          <span className="tabular text-xs">{f.pct(p.stats.progressPct)}</span>
        </span>
      ),
    },
    { key: "score", header: t("kpi.score"), align: "end", sortValue: (p) => p.stats.bestScore ?? -1, cell: (p) => <span className="tabular">{p.stats.bestScore ?? "—"}</span> },
    { key: "cert", header: t("participants.certificate"), cell: certCell },
    { key: "actions", header: "", cell: actions, className: "w-12" },
  ];

  return (
    <>
      <Toolbar>
        <SearchInput value={q} onChange={setQ} className="sm:max-w-xs sm:flex-1" />
        <FilterChips<Filter>
          className="sm:flex-1"
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: tc("labels.all"), count: data.participants.filter((p) => p.enrollment.status !== "cancelled").length },
            { value: "seated", label: t("participants.filter.seated"), count: data.seated.length },
            { value: "pending", label: t("participants.filter.pending"), count: data.pending.length },
            { value: "waitlisted", label: t("participants.filter.waitlisted"), count: data.waitlist.length },
            { value: "cancelled", label: t("participants.filter.cancelled"), count: data.enrollments.filter((e) => e.status === "cancelled").length },
          ]}
        />
      </Toolbar>
      {manage && (
        <div className="mb-4 flex flex-wrap gap-2">
          <Button onClick={() => setAdding(true)}>
            <UserPlus />
            {t("participants.add")}
          </Button>
          <Button variant="secondary" onClick={() => setCreating(true)}>
            <UserRoundPlus />
            {t("learners.quickCreate")}
          </Button>
          <Button variant="secondary" onClick={() => setImporting(true)}>
            <ClipboardPaste />
            {t("participants.import")}
          </Button>
          {free > 0 && data.waitlist.length > 0 && (
            <Button variant="soft" onClick={promote}>
              <ArrowUpCircle />
              {t("participants.promote", { n: data.waitlist.length })}
            </Button>
          )}
        </div>
      )}
      {data.enrollments.length === 0 ? (
        <EmptyState icon={<UserPlus />} title={t("participants.emptyTitle")} body={t("participants.emptyBody")} />
      ) : (
        <DataTable
          rows={rows}
          columns={columns}
          rowKey={(p) => p.enrollment.id}
          initialSort={{ key: "name", dir: "asc" }}
          card={(p) => (
            <div className="flex items-start gap-3">
              <Avatar name={personName(p.learner)} size="sm" />
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <Link href={href.learner(p.enrollment.learnerId)} className="font-semibold text-ink-900">
                    {personName(p.learner)}
                  </Link>
                  {actions(p)}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <StatusBadge group="enrollmentStatus" value={p.enrollment.status} />
                  {certCell(p)}
                </div>
                <div className="mt-2 grid grid-cols-3 gap-2 text-xs text-ink-500">
                  <span>
                    {t("kpi.attendance")} <b className="block text-sm text-ink-900 tabular">{f.pct(p.stats.attendancePct)}</b>
                  </span>
                  <span>
                    {t("kpi.progress")} <b className="block text-sm text-ink-900 tabular">{f.pct(p.stats.progressPct)}</b>
                  </span>
                  <span>
                    {t("kpi.score")} <b className="block text-sm text-ink-900 tabular">{p.stats.bestScore ?? "—"}</b>
                  </span>
                </div>
              </div>
            </div>
          )}
        />
      )}

      {adding && <AddLearnerSheet session={session} data={data} onClose={() => setAdding(false)} onEnroll={(id) => enroll([id], "admin")} />}
      {creating && (
        <QuickCreateLearnerSheet
          open
          onOpenChange={setCreating}
          defaultSiteId={session.siteId}
          companyId={session.companyId}
          onCreated={(id) => enroll([id], "admin")}
          onUseExisting={(id) => enroll([id], "admin")}
        />
      )}
      {importing && <ImportSheet session={session} onClose={() => setImporting(false)} onEnroll={(ids) => enroll(ids, "import")} />}
      <ConfirmSheet
        open={!!cancelling}
        onOpenChange={(o) => !o && setCancelling(null)}
        title={t("participants.cancelTitle")}
        tone="danger"
        requireReason
        onConfirm={(reason) => {
          if (!cancelling) return;
          const wasSeated = SEAT_STATUSES[cancelling.status];
          const r = setEnrollmentStatus(user, session, cancelling, "cancelled", reason);
          if (!r.ok) return;
          const first = data.waitlist[0];
          if (wasSeated && first) {
            toast(t("participants.promoteSuggest", { name: personName(db.learners[first.learnerId]) }), {
              action: { label: t("participants.promoteAction"), onClick: () => setEnrollmentStatus(user, session, first, "validated") },
              duration: 10000,
            });
          } else toast.success(t("participants.done.cancelled"));
        }}
      />
    </>
  );
}

function AddLearnerSheet({ session, data, onClose, onEnroll }: { session: Session; data: SessionData; onClose: () => void; onEnroll: (id: Id) => void }) {
  const t = useTranslations("training");
  const tc = useTranslations("common");
  const db = useDB();
  const f = useFmt();
  const learners = useScopedList("learners", "learner.read");
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<Id | null>(null);
  const enrolled = new Set(data.enrollments.filter((e) => e.status !== "cancelled").map((e) => e.learnerId));
  const results = q.trim().length >= 2 ? learners.filter((l) => !enrolled.has(l.id) && matches(q, personName(l), l.email, l.phone)).slice(0, 20) : [];
  const overlaps = useMemo(() => {
    if (!picked) return [];
    const mine = Object.values(db.enrollments).filter((e) => e.learnerId === picked && SEAT_STATUSES[e.status] && e.sessionId !== session.id).map((e) => e.sessionId);
    const other = Object.values(db.slots).filter((s) => mine.includes(s.sessionId));
    return learnerOverlaps(data.activeSlots, other, picked);
  }, [picked, db, session.id, data.activeSlots]);

  return (
    <Sheet
      open
      onOpenChange={(o) => !o && onClose()}
      title={t("participants.add")}
      description={t("participants.addHint", { n: Math.max(0, session.capacity - data.seated.length) })}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {tc("actions.cancel")}
          </Button>
          <Button
            disabled={!picked}
            onClick={() => {
              if (picked) onEnroll(picked);
              onClose();
            }}
          >
            {t("participants.enroll")}
          </Button>
        </>
      }
    >
      <SearchInput value={q} onChange={setQ} placeholder={t("learners.search")} />
      <ul className="mt-3 flex flex-col gap-1.5">
        {results.map((l) => (
          <li key={l.id}>
            <button
              type="button"
              onClick={() => setPicked(l.id)}
              className={cn("flex min-h-14 w-full items-center gap-3 rounded-xl px-3 py-2 text-start ring-1 transition", picked === l.id ? "bg-brand-50 ring-2 ring-brand-500" : "bg-white ring-ink-100 hover:bg-ink-50")}
            >
              <Avatar name={personName(l)} size="sm" />
              <span className="min-w-0 flex-1">
                <span className="block font-medium text-ink-900">{personName(l)}</span>
                <span className="block truncate text-xs text-ink-500" dir="ltr">
                  {l.phone} · {l.email}
                </span>
              </span>
            </button>
          </li>
        ))}
        {q.trim().length >= 2 && results.length === 0 && <li className="py-6 text-center text-sm text-ink-500">{tc("states.noResults")}</li>}
      </ul>
      {overlaps.length > 0 && (
        <div className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">
          <p className="flex items-center gap-2 font-semibold">
            <TriangleAlert className="size-4" />
            {t("conflict.rule.learner_overlap")}
          </p>
          <ul className="mt-1 text-xs">
            {overlaps.slice(0, 3).map((c) => (
              <li key={c.key}>
                <bdi>
                  {f.date(String(c.params.date))} · {String(c.params.start)}–{String(c.params.end)}
                </bdi>{" "}
                · {db.sessions[String(c.params.otherSessionId)]?.code}
              </li>
            ))}
          </ul>
        </div>
      )}
    </Sheet>
  );
}

interface ImportRow {
  line: number;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  existingId?: Id;
  valid: boolean;
}

function ImportSheet({ session, onClose, onEnroll }: { session: Session; onClose: () => void; onEnroll: (ids: Id[]) => void }) {
  const t = useTranslations("training");
  const tc = useTranslations("common");
  const db = useDB();
  const user = useUser();
  const [raw, setRaw] = useState("");
  const rows: ImportRow[] = useMemo(
    () =>
      raw
        .split(/\r?\n/)
        .map((line, i) => ({ line: i + 1, cells: line.split(/[;\t,]/).map((c) => c.trim()) }))
        .filter((r) => r.cells.some(Boolean))
        .map(({ line, cells }) => {
          const [firstName = "", lastName = "", email = "", phone = ""] = cells;
          const dup = findDuplicates(db, { email, phone })[0];
          return { line, firstName, lastName, email, phone, existingId: dup?.id, valid: !!dup || (!!firstName && !!lastName && (!!email || !!phone)) };
        }),
    [raw, db],
  );
  const valid = rows.filter((r) => r.valid);

  const run = () => {
    const ids: Id[] = [];
    for (const r of valid) {
      const id = r.existingId ?? createLearner(user, { firstName: r.firstName, lastName: r.lastName, email: r.email, phone: r.phone, gender: "f", kind: session.companyId ? "b2b" : "individual", siteId: session.siteId, companyId: session.companyId });
      if (id) ids.push(id);
    }
    if (ids.length) onEnroll(ids);
    onClose();
  };

  return (
    <Sheet
      open
      onOpenChange={(o) => !o && onClose()}
      title={t("participants.import")}
      description={t("participants.importHint")}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {tc("actions.cancel")}
          </Button>
          <Button disabled={valid.length === 0} onClick={run}>
            {t("participants.importRun", { n: valid.length })}
          </Button>
        </>
      }
    >
      <Textarea dir="ltr" rows={6} className="font-mono text-xs" value={raw} onChange={(e) => setRaw(e.target.value)} placeholder={t("participants.importPlaceholder")} />
      {rows.length > 0 && (
        <ul className="mt-3 flex flex-col gap-1">
          {rows.map((r) => (
            <li key={r.line} className="flex items-center gap-2 rounded-lg bg-ink-50 px-2.5 py-1.5 text-xs">
              <span className="w-6 text-ink-400 tabular">{r.line}</span>
              <span className="min-w-0 flex-1 truncate font-medium text-ink-800">
                {r.firstName} {r.lastName} <span className="font-normal text-ink-500" dir="ltr">{r.email || r.phone}</span>
              </span>
              {!r.valid ? <Badge tone="danger">{t("participants.importInvalid")}</Badge> : r.existingId ? <Badge tone="info">{t("participants.importExisting")}</Badge> : <Badge tone="success">{t("participants.importNew")}</Badge>}
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  );
}
