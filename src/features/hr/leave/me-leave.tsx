"use client";

import { CalendarDays, Plus, UserRound } from "lucide-react";
import { useMemo, useState } from "react";
import { useTranslations } from "use-intl";
import { ConfirmSheet } from "@/components/common/controls";
import { EmptyState, PageHeader, Section } from "@/components/common/page";
import { StatusBadge } from "@/components/common/status";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { useUser } from "@/data/auth";
import { useScopedList } from "@/data/scoped";
import { useCollection } from "@/data/store";
import { cancelPolicy, PENDING_LEAVE } from "@/domain/rules/hr";
import type { LeaveRequest } from "@/domain/types";
import { today } from "@/lib/clock";
import { useFmt } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { cancelLeave } from "../actions";
import { balanceSite } from "../data";
import { LeaveTypeChip } from "../ui";
import { useNotifyResult } from "../time/shared";
import { ApprovalTimeline, BalanceCards, LeaveRequestSheet } from "./shared";

export function MyLeavePage() {
  const t = useTranslations("hr");
  const f = useFmt();
  const user = useUser();
  const notify = useNotifyResult();
  const employees = useCollection("employees");
  const types = useCollection("leaveTypes");
  const me = user.employeeId ? employees[user.employeeId] : undefined;
  const allRequests = useScopedList("leaveRequests", "leave.request_self");
  const allBalances = useScopedList("leaveBalances", "leave.request_self", balanceSite);
  const requests = useMemo(() => allRequests.filter((r) => r.employeeId === me?.id).sort((a, b) => b.startDate.localeCompare(a.startDate)), [allRequests, me?.id]);
  const balances = useMemo(() => allBalances.filter((b) => b.employeeId === me?.id), [allBalances, me?.id]);
  const [creating, setCreating] = useState(false);
  const [detail, setDetail] = useState<LeaveRequest | null>(null);
  const [cancelling, setCancelling] = useState<LeaveRequest | null>(null);
  const now = today();

  if (!me) {
    return (
      <div className="animate-fade-in">
        <PageHeader title={t("me.leaveTitle")} />
        <EmptyState icon={<UserRound />} title={t("me.noEmployee")} body={t("me.noEmployeeBody")} />
      </div>
    );
  }

  const upcoming = requests.filter((r) => r.endDate >= now && r.status !== "rejected" && r.status !== "cancelled");
  const past = requests.filter((r) => !upcoming.includes(r));
  const fresh = detail ? requests.find((r) => r.id === detail.id) : undefined;

  const card = (r: LeaveRequest) => (
    <li key={r.id}>
      <button type="button" onClick={() => setDetail(r)} className="flex w-full items-center gap-3 rounded-2xl bg-white p-4 text-start shadow-card ring-1 ring-ink-100 transition hover:ring-brand-200">
        <span className="flex size-12 shrink-0 flex-col items-center justify-center rounded-xl text-white" style={{ background: types[r.typeId]?.color ?? "#64748b" }}>
          <span className="text-lg font-bold leading-none tabular">{+r.startDate.slice(8, 10)}</span>
          <span className="text-[10px] uppercase">{f.monthShort(r.startDate)}</span>
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-1.5">
            <LeaveTypeChip type={types[r.typeId]} />
            <StatusBadge group="leaveStatus" value={r.status} />
          </span>
          <span className="mt-1 block text-sm text-ink-700">
            {f.date(r.startDate)} → {f.date(r.endDate)} · {t("leave.daysCount", { n: r.days })}
          </span>
          {PENDING_LEAVE.includes(r.status) && <ApprovalDots request={r} />}
        </span>
      </button>
    </li>
  );

  return (
    <div className="animate-fade-in pb-16 lg:pb-0">
      <PageHeader
        eyebrow={t("me.eyebrow")}
        title={t("me.leaveTitle")}
        subtitle={t("me.leaveSubtitle")}
        actions={
          <Button onClick={() => setCreating(true)} className="hidden sm:inline-flex">
            <Plus />
            {t("leave.newRequest")}
          </Button>
        }
      />
      <Section title={t("leave.balancesTitle")}>
        <BalanceCards balances={balances} requests={requests} />
      </Section>
      <div className="grid gap-5 lg:grid-cols-2">
        <Section title={t("me.upcoming")}>
          {upcoming.length === 0 ? (
            <EmptyState icon={<CalendarDays />} title={t("me.noUpcoming")} action={<Button onClick={() => setCreating(true)}>{t("leave.newRequest")}</Button>} />
          ) : (
            <ul className="flex flex-col gap-2">{upcoming.map(card)}</ul>
          )}
        </Section>
        <Section title={t("me.history")}>
          {past.length === 0 ? <EmptyState title={t("me.noHistory")} /> : <ul className="flex flex-col gap-2">{past.map(card)}</ul>}
        </Section>
      </div>

      <div className="fixed inset-x-4 bottom-24 z-30 sm:hidden">
        <Button size="lg" block onClick={() => setCreating(true)} className="shadow-float">
          <Plus />
          {t("leave.newRequest")}
        </Button>
      </div>

      {creating && <LeaveRequestSheet open onOpenChange={setCreating} employee={me} requests={requests} balances={balances} />}

      {fresh && (
        <Sheet
          open
          onOpenChange={(o) => !o && setDetail(null)}
          title={t("leave.requestTitle")}
          description={`${f.date(fresh.startDate)} → ${f.date(fresh.endDate)} · ${t("leave.daysCount", { n: fresh.days })}`}
          size="md"
          footer={
            cancelPolicy(fresh, { isRequester: true, isHr: false }).allowed ? (
              <Button
                variant="danger-soft"
                onClick={() => {
                  setCancelling(fresh);
                  setDetail(null);
                }}
              >
                {t("leave.cancelRequest")}
              </Button>
            ) : undefined
          }
        >
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap gap-1.5">
              <LeaveTypeChip type={types[fresh.typeId]} />
              <StatusBadge group="leaveStatus" value={fresh.status} />
            </div>
            {fresh.reason && (
              <p dir="auto" className="rounded-xl bg-ink-50 px-3 py-2 text-sm text-ink-700">
                {fresh.reason}
              </p>
            )}
            <ApprovalTimeline request={fresh} />
            {fresh.status === "approved" && <p className="text-xs text-ink-500">{t("leave.cancelApprovedHint")}</p>}
          </div>
        </Sheet>
      )}
      {cancelling && (
        <ConfirmSheet
          open
          onOpenChange={(o) => !o && setCancelling(null)}
          title={t("leave.cancelRequest")}
          description={t("leave.cancelConfirm")}
          tone="danger"
          onConfirm={(reason) => notify(cancelLeave(user, cancelling.id, reason), t("leave.cancelled"))}
        />
      )}
    </div>
  );
}

function ApprovalDots({ request }: { request: LeaveRequest }) {
  return (
    <span className="mt-1.5 flex items-center gap-1">
      {request.approvals.map((a) => (
        <span key={a.step} className={cn("h-1.5 w-8 rounded-full", a.decision === "approved" ? "bg-emerald-500" : a.decision === "rejected" ? "bg-rose-500" : "bg-ink-200")} />
      ))}
    </span>
  );
}
