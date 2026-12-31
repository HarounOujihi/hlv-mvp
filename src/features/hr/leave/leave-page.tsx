"use client";

import { Check, ChevronLeft, ChevronRight, Download, Inbox, Users, X } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { useLocale, useTranslations } from "use-intl";
import { ConfirmSheet, FilterChips, SearchInput, Toolbar } from "@/components/common/controls";
import { DataTable, type Column } from "@/components/common/data-table";
import { EmptyState, PageHeader } from "@/components/common/page";
import { SiteChip, StatusBadge } from "@/components/common/status";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Segmented, Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/primitives";
import { recordAudit } from "@/data/actions";
import { useUser } from "@/data/auth";
import { useScopedList } from "@/data/scoped";
import { useCollection } from "@/data/store";
import { can } from "@/domain/permissions";
import { ACTIVE_LEAVE, currentStep, PENDING_LEAVE, rangesOverlap, stepPermission, teamOverlap } from "@/domain/rules/hr";
import type { Employee, Id, LeaveRequest, LeaveStatus, User } from "@/domain/types";
import { addMonths, eachDay, monthEnd, monthStart, weekday } from "@/lib/dates";
import { downloadCsv } from "@/lib/csv";
import { today } from "@/lib/clock";
import { useEnum, useFmt, useL } from "@/lib/i18n";
import { cn, matches } from "@/lib/utils";
import { decideLeaveRequest } from "../actions";
import { fullName, useDepartmentLabel } from "../data";
import { EmployeeCell, LeaveTypeChip } from "../ui";
import { useNotifyResult } from "../time/shared";

type Tab = "inbox" | "calendar" | "history";

export function isMyStep(user: User, r: LeaveRequest): boolean {
  const step = currentStep(r);
  const perm = step && stepPermission(step);
  return !!perm && can(user, perm, r.siteId) && r.employeeId !== user.employeeId;
}

export function LeavePage() {
  const t = useTranslations("hr");
  const params = useSearchParams();
  const user = useUser();
  const requests = useScopedList("leaveRequests", "leave.read");
  const employees = useScopedList("employees", "leave.read");
  const [tab, setTab] = useState<Tab>((params.get("tab") as Tab | null) ?? "inbox");
  const empById = useMemo(() => new Map(employees.map((e) => [e.id, e])), [employees]);
  const mine = requests.filter((r) => isMyStep(user, r));

  return (
    <div className="animate-fade-in">
      <PageHeader eyebrow={t("module")} title={t("leave.title")} subtitle={t("leave.subtitle")} />
      <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)}>
        <TabsList>
          <TabsTrigger value="inbox">
            {t("leave.tabInbox")}
            {mine.length > 0 && <span className="ms-1.5 rounded-full bg-accent-500 px-1.5 text-xs text-white tabular">{mine.length}</span>}
          </TabsTrigger>
          <TabsTrigger value="calendar">{t("leave.tabCalendar")}</TabsTrigger>
          <TabsTrigger value="history">{t("leave.tabHistory")}</TabsTrigger>
        </TabsList>
        <TabsContent value="inbox">
          <InboxTab requests={requests} empById={empById} />
        </TabsContent>
        <TabsContent value="calendar">
          <CalendarTab requests={requests} empById={empById} />
        </TabsContent>
        <TabsContent value="history">
          <HistoryTab requests={requests} empById={empById} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function InboxTab({ requests, empById }: { requests: LeaveRequest[]; empById: Map<Id, Employee> }) {
  const t = useTranslations("hr");
  const user = useUser();
  const [mode, setMode] = useState<"mine" | "all">("mine");
  const [rejecting, setRejecting] = useState<LeaveRequest | null>(null);
  const notify = useNotifyResult();
  const pending = requests.filter((r) => PENDING_LEAVE.includes(r.status)).sort((a, b) => a.startDate.localeCompare(b.startDate));
  const shown = mode === "mine" ? pending.filter((r) => isMyStep(user, r)) : pending;
  return (
    <div className="flex flex-col gap-4">
      <Segmented
        value={mode}
        onChange={setMode}
        options={[
          { value: "mine", label: t("leave.myStep", { n: pending.filter((r) => isMyStep(user, r)).length }) },
          { value: "all", label: t("leave.allPending", { n: pending.length }) },
        ]}
        className="self-start"
      />
      {shown.length === 0 ? (
        <EmptyState icon={<Inbox />} title={t("leave.inboxEmpty")} body={t("leave.inboxEmptyBody")} />
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {shown.map((r) => {
            const emp = empById.get(r.employeeId);
            if (!emp) return null;
            return (
              <InboxCard
                key={r.id}
                request={r}
                employee={emp}
                requests={requests}
                empById={empById}
                canAct={isMyStep(user, r)}
                onApprove={() => notify(decideLeaveRequest(user, r.id, "approved"), t("leave.approvedToast"))}
                onReject={() => setRejecting(r)}
              />
            );
          })}
        </div>
      )}
      {rejecting && (
        <ConfirmSheet
          open
          onOpenChange={(o) => !o && setRejecting(null)}
          title={t("leave.rejectTitle")}
          description={t("leave.rejectHint")}
          tone="danger"
          requireReason
          confirmLabel={t("actions.reject")}
          onConfirm={(reason) => notify(decideLeaveRequest(user, rejecting.id, "rejected", reason), t("leave.rejectedToast"))}
        />
      )}
    </div>
  );
}

function InboxCard({
  request: r, employee, requests, empById, canAct, onApprove, onReject,
}: {
  request: LeaveRequest; employee: Employee; requests: LeaveRequest[]; empById: Map<Id, Employee>; canAct: boolean; onApprove: () => void; onReject: () => void;
}) {
  const t = useTranslations("hr");
  const te = useEnum();
  const f = useFmt();
  const types = useCollection("leaveTypes");
  const depLabel = useDepartmentLabel();
  const departments = useCollection("departments");
  const colleagues = useMemo(() => new Set([...empById.values()].filter((e) => e.departmentId === employee.departmentId).map((e) => e.id)), [empById, employee.departmentId]);
  const overlap = teamOverlap(requests, colleagues, r);
  const step = currentStep(r);
  return (
    <Card className="flex flex-col animate-fade-in">
      <Link href={`/hr/leave/view/?id=${r.id}`} className="flex flex-col gap-3 p-4">
        <div className="flex items-start justify-between gap-2">
          <EmployeeCell employee={employee} sub={depLabel(departments[employee.departmentId])} size="md" />
          <SiteChip siteId={r.siteId} compact />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <LeaveTypeChip type={types[r.typeId]} />
          <span className="text-sm font-semibold text-ink-900">
            {f.dateShort(r.startDate)} → {f.dateShort(r.endDate)}
          </span>
          <Badge tone="brand">{t("leave.daysCount", { n: r.days })}</Badge>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-ink-500">
          {step && <Badge tone="warning" dot>{t("leave.awaiting", { role: te("role", step.role) })}</Badge>}
          {r.submittedAt && <span>{f.relative(r.submittedAt)}</span>}
        </div>
        {overlap.length > 0 && (
          <div className="flex items-center gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
            <Users className="size-3.5" />
            {t("leave.teamOverlap", { n: overlap.length })}
          </div>
        )}
      </Link>
      {canAct && (
        <div className="mt-auto grid grid-cols-2 gap-2 border-t border-ink-100 p-3">
          <Button variant="danger-soft" onClick={onReject}>
            <X />
            {t("actions.reject")}
          </Button>
          <Button onClick={onApprove}>
            <Check />
            {t("actions.approve")}
          </Button>
        </div>
      )}
    </Card>
  );
}

function CalendarTab({ requests, empById }: { requests: LeaveRequest[]; empById: Map<Id, Employee> }) {
  const t = useTranslations("hr");
  const f = useFmt();
  const l = useL();
  const types = useCollection("leaveTypes");
  const holidays = useCollection("holidays");
  const departments = useCollection("departments");
  const depLabel = useDepartmentLabel();
  const [month, setMonth] = useState(today().slice(0, 7));
  const days = eachDay(monthStart(month), monthEnd(month));
  const from = monthStart(month);
  const to = monthEnd(month);
  const holidaySet = new Set(Object.values(holidays).filter((h) => !h.siteId).map((h) => h.date));
  const now = today();

  const groups = useMemo(() => {
    const active = requests.filter((r) => ACTIVE_LEAVE.includes(r.status) && rangesOverlap(r.startDate, r.endDate, from, to));
    const byEmp = new Map<Id, LeaveRequest[]>();
    for (const r of active) byEmp.set(r.employeeId, [...(byEmp.get(r.employeeId) ?? []), r]);
    const byDep = new Map<Id, { e: Employee; list: LeaveRequest[] }[]>();
    for (const [empId, list] of byEmp) {
      const e = empById.get(empId);
      if (!e) continue;
      byDep.set(e.departmentId, [...(byDep.get(e.departmentId) ?? []), { e, list }]);
    }
    return [...byDep.entries()].map(([depId, rows]) => ({ depId, rows: rows.sort((a, b) => fullName(a.e).localeCompare(fullName(b.e))) }));
  }, [requests, empById, from, to]);

  const absentOn = (d: string) => groups.reduce((s, g) => s + g.rows.filter((r) => r.list.some((x) => x.status === "approved" && x.startDate <= d && x.endDate >= d)).length, 0);

  return (
    <Card className="overflow-hidden">
      <div className="flex items-center justify-between gap-2 border-b border-ink-100 px-4 py-3">
        <Button variant="ghost" size="icon-sm" onClick={() => setMonth((m) => addMonths(m, -1))} aria-label={t("common.prevMonth")}>
          <ChevronLeft className="rtl:-scale-x-100" />
        </Button>
        <span className="font-semibold capitalize text-ink-900">{f.monthYear(month)}</span>
        <Button variant="ghost" size="icon-sm" onClick={() => setMonth((m) => addMonths(m, 1))} aria-label={t("common.nextMonth")}>
          <ChevronRight className="rtl:-scale-x-100" />
        </Button>
      </div>
      {groups.length === 0 ? (
        <EmptyState className="m-4" title={t("leave.calendarEmpty")} />
      ) : (
        <div className="overflow-x-auto">
          <table className="border-separate border-spacing-0 text-xs">
            <thead>
              <tr>
                <th className="sticky start-0 z-10 min-w-44 bg-white px-3 py-2 text-start font-semibold uppercase text-ink-500">{t("time.colEmployee")}</th>
                {days.map((d) => (
                  <th key={d} className={cn("w-7 min-w-7 py-1 text-center font-medium", weekday(d) > 5 || holidaySet.has(d) ? "bg-ink-50 text-ink-300" : "text-ink-500", d === now && "text-brand-700")}>
                    <div>{f.weekdayShort(d).slice(0, 1)}</div>
                    <div className="tabular">{+d.slice(8, 10)}</div>
                  </th>
                ))}
              </tr>
              <tr>
                <th className="sticky start-0 z-10 bg-white px-3 pb-2 text-start text-[11px] font-medium text-ink-400">{t("leave.absentPerDay")}</th>
                {days.map((d) => {
                  const n = absentOn(d);
                  return (
                    <th key={d} className="pb-2 text-center">
                      {n > 0 && <span className={cn("inline-flex size-5 items-center justify-center rounded-full text-[10px] font-bold tabular", n >= 3 ? "bg-rose-500 text-white" : "bg-amber-100 text-amber-800")}>{n}</span>}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {groups.map((g) => (
                <DepartmentRows key={g.depId} label={depLabel(departments[g.depId])} rows={g.rows} days={days} holidaySet={holidaySet} typeColor={(id) => types[id]?.color ?? "#64748b"} typeLabel={(id) => l(types[id]?.label)} />
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="flex flex-wrap gap-x-3 gap-y-1.5 border-t border-ink-100 px-4 py-3 text-xs text-ink-600">
        {Object.values(types)
          .filter((x) => x.code !== "ABS_INJ")
          .map((x) => (
            <span key={x.id} className="inline-flex items-center gap-1.5">
              <span className="size-3 rounded" style={{ background: x.color }} />
              {l(x.label)}
            </span>
          ))}
        <span className="inline-flex items-center gap-1.5">
          <span className="size-3 rounded bg-[repeating-linear-gradient(135deg,#94a3b8_0_3px,white_3px_6px)]" />
          {t("leave.pendingLegend")}
        </span>
      </div>
    </Card>
  );
}

function DepartmentRows({
  label, rows, days, holidaySet, typeColor, typeLabel,
}: {
  label: string; rows: { e: Employee; list: LeaveRequest[] }[]; days: string[]; holidaySet: Set<string>; typeColor: (id: Id) => string; typeLabel: (id: Id) => string;
}) {
  const f = useFmt();
  return (
    <>
      <tr>
        <td colSpan={days.length + 1} className="sticky start-0 bg-sand-100 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-ink-600">
          {label} <span className="text-ink-400">· {rows.length}</span>
        </td>
      </tr>
      {rows.map(({ e, list }) => (
        <tr key={e.id}>
          <td className="sticky start-0 z-10 border-t border-ink-100 bg-white px-3 py-1.5">
            <span className="block truncate text-sm font-medium text-ink-800">{fullName(e)}</span>
          </td>
          {days.map((d) => {
            const r = list.find((x) => x.startDate <= d && x.endDate >= d);
            const off = weekday(d) > 5 || holidaySet.has(d);
            const pending = r && r.status !== "approved";
            return (
              <td key={d} className={cn("border-t border-ink-100 p-0.5", off && "bg-ink-50")}>
                {r && !off && (
                  <Link
                    href={`/hr/leave/view/?id=${r.id}`}
                    title={`${fullName(e)} · ${typeLabel(r.typeId)} · ${f.date(r.startDate)} → ${f.date(r.endDate)}`}
                    className={cn("block h-6 rounded", pending && "opacity-70")}
                    style={{
                      background: pending ? `repeating-linear-gradient(135deg, ${typeColor(r.typeId)} 0 3px, white 3px 6px)` : typeColor(r.typeId),
                    }}
                  />
                )}
              </td>
            );
          })}
        </tr>
      ))}
    </>
  );
}

function HistoryTab({ requests, empById }: { requests: LeaveRequest[]; empById: Map<Id, Employee> }) {
  const t = useTranslations("hr");
  const tc = useTranslations("common");
  const te = useEnum();
  const f = useFmt();
  const l = useL();
  const locale = useLocale();
  const user = useUser();
  const types = useCollection("leaveTypes");
  const sites = useCollection("sites");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<LeaveStatus | "all">("all");
  const rows = requests
    .filter((r) => r.status !== "draft")
    .filter((r) => (status === "all" || r.status === status) && matches(q, empById.get(r.employeeId) ? fullName(empById.get(r.employeeId) as Employee) : "", empById.get(r.employeeId)?.matricule, l(types[r.typeId]?.label)));
  const statuses: LeaveStatus[] = ["submitted", "manager_approved", "approved", "rejected", "cancelled"];

  const exportCsv = () => {
    void downloadCsv(
      `conges_${today()}.csv`,
      [t("export.matricule"), t("export.employee"), tc("labels.site"), t("leave.type"), tc("labels.from"), tc("labels.to"), t("export.days"), tc("labels.status")],
      rows.map((r) => {
        const e = empById.get(r.employeeId);
        return [e?.matricule, e ? fullName(e) : "", sites[r.siteId]?.code, l(types[r.typeId]?.label), r.startDate, r.endDate, r.days, te("leaveStatus", r.status)];
      }),
      locale !== "en",
    );
    recordAudit(user, { action: "export.csv", entityType: "leaveRequest", meta: { rows: rows.length, sites: [...new Set(rows.map((r) => r.siteId))] } });
  };

  const columns: Column<LeaveRequest>[] = [
    {
      key: "emp",
      header: t("time.colEmployee"),
      cell: (r) => {
        const e = empById.get(r.employeeId);
        return e ? <EmployeeCell employee={e} /> : "—";
      },
      sortValue: (r) => {
        const e = empById.get(r.employeeId);
        return e ? fullName(e) : "";
      },
    },
    { key: "type", header: t("leave.type"), cell: (r) => <LeaveTypeChip type={types[r.typeId]} /> },
    { key: "dates", header: tc("labels.period"), cell: (r) => `${f.date(r.startDate)} → ${f.date(r.endDate)}`, sortValue: (r) => r.startDate },
    { key: "days", header: t("export.days"), align: "end", cell: (r) => <span className="tabular">{f.number(r.days, 1)}</span>, sortValue: (r) => r.days },
    { key: "site", header: tc("labels.site"), cell: (r) => <SiteChip siteId={r.siteId} compact /> },
    { key: "status", header: tc("labels.status"), cell: (r) => <StatusBadge group="leaveStatus" value={r.status} /> },
  ];

  return (
    <div>
      <Toolbar>
        <SearchInput value={q} onChange={setQ} className="sm:max-w-xs sm:flex-1" />
        <Button variant="secondary" onClick={exportCsv} className="sm:ms-auto">
          <Download />
          {tc("actions.exportCsv")}
        </Button>
      </Toolbar>
      <FilterChips
        className="mb-4"
        value={status}
        onChange={setStatus}
        options={[{ value: "all" as const, label: tc("labels.all"), count: requests.filter((r) => r.status !== "draft").length }, ...statuses.map((s) => ({ value: s, label: te("leaveStatus", s), count: requests.filter((r) => r.status === s).length }))]}
      />
      <DataTable
        rows={rows}
        columns={columns}
        rowKey={(r) => r.id}
        rowHref={(r) => `/hr/leave/view/?id=${r.id}`}
        initialSort={{ key: "dates", dir: "desc" }}
        card={(r) => {
          const e = empById.get(r.employeeId);
          return (
            <div className="flex flex-col gap-2">
              <div className="flex items-start justify-between gap-2">
                {e && <EmployeeCell employee={e} />}
                <StatusBadge group="leaveStatus" value={r.status} />
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-sm text-ink-700">
                <LeaveTypeChip type={types[r.typeId]} />
                {f.date(r.startDate)} → {f.date(r.endDate)} · {t("leave.daysCount", { n: r.days })}
              </div>
            </div>
          );
        }}
      />
    </div>
  );
}
