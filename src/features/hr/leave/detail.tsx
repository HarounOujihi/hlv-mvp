"use client";

import { Check, FileText, HandCoins, Users, X } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { useTranslations } from "use-intl";
import { ConfirmSheet } from "@/components/common/controls";
import { ForbiddenState, InfoList, InfoRow, NotFoundState, PageHeader, Section } from "@/components/common/page";
import { SiteChip, StatusBadge } from "@/components/common/status";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useUser } from "@/data/auth";
import { useScopedList, useScopedRecord } from "@/data/scoped";
import { useCollection } from "@/data/store";
import { can } from "@/domain/permissions";
import { balanceView, cancelPolicy, currentStep, teamOverlap } from "@/domain/rules/hr";
import type { LeaveRequest } from "@/domain/types";
import { useEnum, useFmt } from "@/lib/i18n";
import { cancelLeave, decideLeaveRequest } from "../actions";
import { balanceSite, fullName, useDepartmentLabel } from "../data";
import { EmployeeCell, LeaveTypeChip } from "../ui";
import { useNotifyResult } from "../time/shared";
import { isMyStep } from "./leave-page";
import { ApprovalTimeline } from "./shared";

export function LeaveDetailPage() {
  const id = useSearchParams().get("id");
  const res = useScopedRecord("leaveRequests", id, "leave.read");
  if (res.status === "missing") return <NotFoundState backHref="/hr/leave/" />;
  if (res.status === "forbidden") return <ForbiddenState />;
  return <LeaveDetail request={res.record} />;
}

function LeaveDetail({ request: r }: { request: LeaveRequest }) {
  const t = useTranslations("hr");
  const te = useEnum();
  const f = useFmt();
  const user = useUser();
  const notify = useNotifyResult();
  const employees = useScopedList("employees", "leave.read");
  const requests = useScopedList("leaveRequests", "leave.read");
  const balances = useScopedList("leaveBalances", "leave.read", balanceSite);
  const lines = useScopedList("payrollLines", "payroll.read");
  const periods = useCollection("payrollPeriods");
  const types = useCollection("leaveTypes");
  const departments = useCollection("departments");
  const audit = useCollection("audit");
  const users = useCollection("users");
  const depLabel = useDepartmentLabel();
  const [dialog, setDialog] = useState<"reject" | "cancel" | "approve" | null>(null);
  const emp = employees.find((e) => e.id === r.employeeId);
  const colleagues = useMemo(() => new Set(employees.filter((e) => e.departmentId === emp?.departmentId).map((e) => e.id)), [employees, emp?.departmentId]);
  const overlap = teamOverlap(requests, colleagues, r);
  const balance = balances.find((b) => b.employeeId === r.employeeId && b.typeId === r.typeId && b.year === +r.startDate.slice(0, 4));
  const myStep = isMyStep(user, r);
  const step = currentStep(r);
  const policy = cancelPolicy(r, { isRequester: user.employeeId === r.employeeId, isHr: can(user, "leave.approve.hr", r.siteId) });
  const linked = lines.filter((l) => l.sourceLeaveIds.includes(r.id));
  const history = Object.values(audit)
    .filter((a) => a.entityType === "leaveRequest" && a.entityId === r.id)
    .sort((a, b) => a.at.localeCompare(b.at));

  return (
    <div className="animate-fade-in">
      <PageHeader
        backHref="/hr/leave/"
        eyebrow={t("leave.requestTitle")}
        title={emp ? fullName(emp) : "—"}
        subtitle={`${f.dateLong(r.startDate)} → ${f.dateLong(r.endDate)}`}
        actions={
          <>
            {policy.allowed && (
              <Button variant="ghost" onClick={() => setDialog("cancel")}>
                {t("leave.cancelRequest")}
              </Button>
            )}
            {myStep && (
              <>
                <Button variant="danger-soft" onClick={() => setDialog("reject")}>
                  <X />
                  {t("actions.reject")}
                </Button>
                <Button onClick={() => setDialog("approve")}>
                  <Check />
                  {t("actions.approve")}
                </Button>
              </>
            )}
          </>
        }
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <StatusBadge group="leaveStatus" value={r.status} size="md" />
          <LeaveTypeChip type={types[r.typeId]} />
          <SiteChip siteId={r.siteId} />
          {step && <span className="text-sm text-ink-500">{t("leave.awaiting", { role: te("role", step.role) })}</span>}
        </div>
      </PageHeader>

      {user.employeeId === r.employeeId && step && <p className="mb-4 rounded-xl bg-ink-50 px-4 py-3 text-sm text-ink-600">{t("leave.selfApprovalBlocked")}</p>}

      {overlap.length > 0 && (
        <div className="mb-5 flex items-start gap-3 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-inset ring-amber-200">
          <Users className="mt-0.5 size-4 shrink-0" />
          <div>
            <div className="font-semibold">{t("leave.teamOverlap", { n: overlap.length })}</div>
            <ul className="mt-1 flex flex-col gap-0.5 text-amber-800">
              {overlap.map((o) => {
                const e = employees.find((x) => x.id === o.employeeId);
                return (
                  <li key={o.id}>
                    {e ? fullName(e) : "—"} · {f.dateShort(o.startDate)} → {f.dateShort(o.endDate)} · {te("leaveStatus", o.status)}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="flex flex-col gap-5 lg:col-span-2">
          <Card>
            <CardContent>
              {emp && (
                <div className="mb-3 flex items-center justify-between gap-2">
                  {can(user, "employee.read", emp.siteId) ? (
                    <Link href={`/hr/employees/view/?id=${emp.id}`} className="hover:opacity-80">
                      <EmployeeCell employee={emp} sub={depLabel(departments[emp.departmentId])} size="md" />
                    </Link>
                  ) : (
                    <EmployeeCell employee={emp} sub={depLabel(departments[emp.departmentId])} size="md" />
                  )}
                </div>
              )}
              <InfoList>
                <InfoRow label={t("leave.type")}>
                  <LeaveTypeChip type={types[r.typeId]} />
                </InfoRow>
                <InfoRow label={t("leave.workingDays")}>{t("leave.daysCount", { n: r.days })}</InfoRow>
                {r.submittedAt && <InfoRow label={t("leave.submittedAt")}>{f.dateTime(r.submittedAt)}</InfoRow>}
                {r.reason && (
                  <InfoRow label={t("leave.reason")}>
                    <span dir="auto">{r.reason}</span>
                  </InfoRow>
                )}
                {balance && types[r.typeId]?.countsAgainstBalance && (
                  <InfoRow label={t("leave.balanceNow")}>
                    {t("leave.balanceAvailable", { n: balanceView(balance).available })} · {t("leave.balancePending", { n: balance.pending })}
                  </InfoRow>
                )}
                {r.cancelReason && (
                  <InfoRow label={t("leave.cancelReason")}>
                    <span dir="auto">{r.cancelReason}</span>
                  </InfoRow>
                )}
              </InfoList>
            </CardContent>
          </Card>

          {linked.length > 0 && (
            <Section title={t("leave.payrollTrace")} description={t("leave.payrollTraceHint")}>
              <div className="flex flex-col gap-2">
                {linked.map((l) => {
                  const p = periods[l.periodId];
                  return (
                    <Link key={l.id} href={`/hr/payroll/period/?id=${l.periodId}&line=${l.id}`} className="flex items-center gap-3 rounded-2xl bg-white p-3 shadow-card ring-1 ring-ink-100 transition hover:ring-brand-300">
                      <span className="flex size-9 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                        <HandCoins className="size-4" />
                      </span>
                      <span className="flex-1 text-sm">
                        <span className="block font-semibold capitalize text-ink-900">{p ? f.monthYear(p.month) : "—"}</span>
                        <span className="text-ink-500">{t("leave.payrollTraceLine", { paid: l.paidLeaveDays, sick: l.sickDays })}</span>
                      </span>
                      {p && <StatusBadge group="payrollStatus" value={p.status} />}
                    </Link>
                  );
                })}
              </div>
            </Section>
          )}

          <Section title={t("common.auditTrail")}>
            <Card>
              <ul className="divide-y divide-ink-100">
                {history.length === 0 && <li className="px-4 py-3 text-sm text-ink-500">{t("common.noAudit")}</li>}
                {history.map((a) => (
                  <li key={a.id} className="flex items-start gap-3 px-4 py-3 text-sm">
                    <FileText className="mt-0.5 size-4 shrink-0 text-ink-400" />
                    <div className="min-w-0 flex-1">
                      <div className="font-medium text-ink-900">
                        <bdi dir="ltr" className="font-mono text-xs">{a.action}</bdi>
                      </div>
                      <div className="text-xs text-ink-500">
                        {(a.actorId && users[a.actorId]?.fullName) || "—"} · {f.dateTime(a.at)}
                      </div>
                      {a.reason && (
                        <p dir="auto" className="mt-1 text-ink-600">
                          {a.reason}
                        </p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          </Section>
        </div>

        <Card className="h-fit">
          <CardHeader>
            <CardTitle>{t("leave.circuit")}</CardTitle>
          </CardHeader>
          <CardContent>
            <ApprovalTimeline request={r} />
          </CardContent>
        </Card>
      </div>

      <ConfirmSheet
        open={dialog === "approve"}
        onOpenChange={(o) => !o && setDialog(null)}
        title={t("leave.approveTitle")}
        description={t("leave.approveHint", { days: r.days })}
        onConfirm={() => notify(decideLeaveRequest(user, r.id, "approved"), t("leave.approvedToast"))}
      />
      <ConfirmSheet
        open={dialog === "reject"}
        onOpenChange={(o) => !o && setDialog(null)}
        title={t("leave.rejectTitle")}
        description={t("leave.rejectHint")}
        tone="danger"
        requireReason
        confirmLabel={t("actions.reject")}
        onConfirm={(reason) => notify(decideLeaveRequest(user, r.id, "rejected", reason), t("leave.rejectedToast"))}
      />
      <ConfirmSheet
        open={dialog === "cancel"}
        onOpenChange={(o) => !o && setDialog(null)}
        title={t("leave.cancelRequest")}
        description={r.status === "approved" ? t("leave.cancelApprovedConfirm") : t("leave.cancelConfirm")}
        tone="danger"
        requireReason={policy.reasonRequired}
        onConfirm={(reason) => notify(cancelLeave(user, r.id, reason), t("leave.cancelled"))}
      />
    </div>
  );
}
