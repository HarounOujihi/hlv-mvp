"use client";

import { AlarmClock, ArrowLeftRight, FileText, FilePlus2, Lock, LogOut, MoreHorizontal, ScrollText } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { useTranslations } from "use-intl";
import { Timeline } from "@/components/common/controls";
import { EmptyState, ForbiddenState, InfoList, InfoRow, NotFoundState, PageHeader, Section } from "@/components/common/page";
import { SiteChip, StatusBadge } from "@/components/common/status";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Avatar, Menu, MenuContent, MenuItem, MenuTrigger, Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/primitives";
import { useUser } from "@/data/auth";
import { useScopedList, useScopedRecord } from "@/data/scoped";
import { useCollection } from "@/data/store";
import { can } from "@/domain/permissions";
import { contractAlerts, missingDocuments } from "@/domain/rules/hr";
import type { AuditEntry, Employee } from "@/domain/types";
import { today } from "@/lib/clock";
import { useEnum, useFmt, useL } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { balanceSite, contractSite, fullName, useDepartmentLabel, useHolidaySet } from "../data";
import { LeaveTypeChip, Sensitive, employeeColor, useCanSensitive } from "../ui";
import { BalanceCards } from "../leave/shared";
import { canSeeCost } from "../payroll/shared";
import { useEntrySheets } from "../time/entry-sheets";
import { MonthHeatmap } from "../time/shared";
import { docCategory, DocumentPicker, ExitSheet, NewContractSheet, TransferSheet, useAddDocument } from "./sheets";

export function EmployeeDetailPage() {
  const id = useSearchParams().get("id");
  const res = useScopedRecord("employees", id, "employee.read");
  if (res.status === "missing") return <NotFoundState backHref="/hr/employees/" />;
  if (res.status === "forbidden") return <ForbiddenState />;
  return <EmployeeDetail employee={res.record} />;
}

type Dialog = "transfer" | "exit" | "contract" | null;

function EmployeeDetail({ employee: e }: { employee: Employee }) {
  const t = useTranslations("hr");
  const te = useEnum();
  const l = useL();
  const f = useFmt();
  const user = useUser();
  const contracts = useScopedList("contracts", "employee.read", contractSite);
  const sensitive = useCanSensitive(e.siteId);
  const canManage = can(user, "employee.manage", e.siteId) && e.status !== "left";
  const [dialog, setDialog] = useState<Dialog>(null);
  const mine = useMemo(() => contracts.filter((c) => c.employeeId === e.id).sort((a, b) => b.startDate.localeCompare(a.startDate)), [contracts, e.id]);
  const current = mine.find((c) => c.id === e.currentContractId);
  const alerts = current && e.status !== "left" ? contractAlerts(current, today()) : [];
  const missing = missingDocuments(e);

  return (
    <div className="animate-fade-in">
      <PageHeader
        backHref="/hr/employees/"
        eyebrow={<bdi dir="ltr">{e.matricule}</bdi>}
        title={
          <span className="flex items-center gap-3">
            <Avatar name={fullName(e)} color={employeeColor(e.id)} size="lg" />
            <span className="min-w-0">
              <span className="block truncate">{fullName(e)}</span>
              <span className="block text-sm font-normal text-ink-500">{l(e.position)}</span>
            </span>
          </span>
        }
        actions={
          canManage && (
            <>
              <Button variant="secondary" onClick={() => setDialog("transfer")} className="hidden sm:inline-flex">
                <ArrowLeftRight />
                {t("employees.transfer")}
              </Button>
              <Menu>
                <MenuTrigger asChild>
                  <Button variant="secondary" size="icon" aria-label={t("common.more")}>
                    <MoreHorizontal />
                  </Button>
                </MenuTrigger>
                <MenuContent>
                  <MenuItem onSelect={() => setDialog("transfer")}>
                    <ArrowLeftRight />
                    {t("employees.transfer")}
                  </MenuItem>
                  <MenuItem onSelect={() => setDialog("contract")}>
                    <FilePlus2 />
                    {t("employees.newContract")}
                  </MenuItem>
                  <MenuItem onSelect={() => setDialog("exit")} className="text-rose-700">
                    <LogOut />
                    {t("employees.exit")}
                  </MenuItem>
                </MenuContent>
              </Menu>
            </>
          )
        }
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <StatusBadge group="employeeStatus" value={e.status} size="md" />
          {current && <Badge tone={current.type === "cdi" ? "brand" : "violet"} size="md">{te("contractType", current.type)}</Badge>}
          <SiteChip siteId={e.siteId} />
          {alerts.map((a) => (
            <Badge key={a.kind} tone={a.daysLeft <= 7 ? "danger" : "warning"} size="md">
              <AlarmClock className="size-3.5" />
              {t(a.kind === "contract_ending" ? "employees.alertContractEndingOn" : "employees.alertTrialEndingOn", { date: f.date(a.date), days: a.daysLeft })}
            </Badge>
          ))}
          {sensitive && missing.length > 0 && e.status !== "left" && (
            <Badge tone="neutral" size="md">
              {t("employees.missingDocs", { n: missing.length })}
            </Badge>
          )}
        </div>
      </PageHeader>

      <Tabs defaultValue="identity">
        <div className="scrollbar-none -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <TabsList>
            {(["identity", "assignment", "contracts", "presence", "leave", "payroll", "documents", "history"] as const).map((k) => (
              <TabsTrigger key={k} value={k}>
                {t(`employees.tab.${k}`)}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
        <TabsContent value="identity">
          <IdentityTab e={e} sensitive={sensitive} />
        </TabsContent>
        <TabsContent value="assignment">
          <AssignmentTab e={e} />
        </TabsContent>
        <TabsContent value="contracts">
          <Card>
            <CardHeader>
              <CardTitle>{t("employees.tab.contracts")}</CardTitle>
              {canManage && (
                <Button size="sm" variant="secondary" onClick={() => setDialog("contract")}>
                  <FilePlus2 />
                  {t("employees.newContract")}
                </Button>
              )}
            </CardHeader>
            <CardContent>
              <ul className="flex flex-col gap-3">
                {mine.map((c) => (
                  <li key={c.id} className={cn("rounded-2xl p-4 ring-1", c.id === e.currentContractId ? "bg-brand-50/50 ring-brand-200" : "ring-ink-100")}>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={c.type === "cdi" ? "brand" : "violet"}>{te("contractType", c.type)}</Badge>
                      <Badge tone={c.status === "active" ? "success" : "neutral"}>{t(`employees.contractStatus.${c.status}`)}</Badge>
                      <span className="text-sm text-ink-700">
                        {f.date(c.startDate)} → {c.endDate ? f.date(c.endDate) : t("employees.openEnded")}
                      </span>
                    </div>
                    <InfoList className="mt-2">
                      <InfoRow label={t("employees.weeklyHours")}>{f.hours(c.weeklyHours)}</InfoRow>
                      <InfoRow label={t("employees.salary")}>
                        <Sensitive allowed={sensitive} value={f.tnd(c.grossMonthlyMillimes)} />
                      </InfoRow>
                      {c.trialEndDate && <InfoRow label={t("employees.trialEnd")}>{f.date(c.trialEndDate)}</InfoRow>}
                    </InfoList>
                    {c.id === e.currentContractId &&
                      contractAlerts(c, today()).map((a) => (
                        <p key={a.kind} className="mt-2 flex items-center gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">
                          <AlarmClock className="size-4" />
                          {t(a.kind === "contract_ending" ? "employees.renewalAlert" : "employees.trialAlert", { date: f.date(a.date), days: a.daysLeft })}
                        </p>
                      ))}
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="presence">
          <PresenceTab e={e} />
        </TabsContent>
        <TabsContent value="leave">
          <LeaveTab e={e} />
        </TabsContent>
        <TabsContent value="payroll">
          <PayrollTab e={e} />
        </TabsContent>
        <TabsContent value="documents">
          <DocumentsTab e={e} sensitive={sensitive} canManage={canManage} />
        </TabsContent>
        <TabsContent value="history">
          <HistoryTab e={e} />
        </TabsContent>
      </Tabs>

      {dialog === "transfer" && <TransferSheet employee={e} onClose={() => setDialog(null)} />}
      {dialog === "exit" && <ExitSheet employee={e} onClose={() => setDialog(null)} />}
      {dialog === "contract" && <NewContractSheet employee={e} weeklyHours={current?.weeklyHours ?? 40} onClose={() => setDialog(null)} />}
    </div>
  );
}

function IdentityTab({ e, sensitive }: { e: Employee; sensitive: boolean }) {
  const t = useTranslations("hr");
  const tc = useTranslations("common");
  const te = useEnum();
  const f = useFmt();
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>{t("employees.personal")}</CardTitle>
        </CardHeader>
        <CardContent>
          <InfoList>
            <InfoRow label={tc("labels.firstName")}>{e.firstName}</InfoRow>
            <InfoRow label={tc("labels.lastName")}>{e.lastName}</InfoRow>
            <InfoRow label={t("employees.gender")}>{te("gender", e.gender)}</InfoRow>
            <InfoRow label={t("employees.birthDate")}>
              <Sensitive allowed={sensitive} value={f.date(e.birthDate)} visible={4} />
            </InfoRow>
            <InfoRow label={t("employees.cin")}>
              <Sensitive allowed={sensitive} value={e.cin} ltr visible={3} />
            </InfoRow>
          </InfoList>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t("employees.contact")}</CardTitle>
        </CardHeader>
        <CardContent>
          <InfoList>
            <InfoRow label={tc("labels.email")}>
              <bdi dir="ltr">{e.email}</bdi>
            </InfoRow>
            <InfoRow label={tc("labels.phone")}>
              <Sensitive allowed={sensitive} value={e.phone} ltr visible={3} />
            </InfoRow>
            <InfoRow label={t("employees.address")}>
              <Sensitive allowed={sensitive} value={e.address} visible={0} />
            </InfoRow>
            <InfoRow label={t("employees.emergency")}>
              <Sensitive allowed={sensitive} value={e.emergencyContact} visible={0} />
            </InfoRow>
          </InfoList>
        </CardContent>
      </Card>
      {!sensitive && (
        <p className="flex items-center gap-2 rounded-xl bg-ink-50 px-4 py-3 text-sm text-ink-600 lg:col-span-2">
          <Lock className="size-4" />
          {t("employees.maskedNotice")}
        </p>
      )}
    </div>
  );
}

function AssignmentTab({ e }: { e: Employee }) {
  const t = useTranslations("hr");
  const tc = useTranslations("common");
  const l = useL();
  const f = useFmt();
  const user = useUser();
  const employees = useScopedList("employees", "employee.read");
  const departments = useCollection("departments");
  const schedules = useCollection("workSchedules");
  const audit = useCollection("audit");
  const users = useCollection("users");
  const sites = useCollection("sites");
  const depLabel = useDepartmentLabel();
  const manager = employees.find((x) => x.id === e.managerEmployeeId);
  const schedule = schedules[e.workScheduleId];
  const transfers = Object.values(audit)
    .filter((a) => a.entityType === "employee" && a.entityId === e.id && a.action === "employee.transfer")
    .sort((a, b) => b.at.localeCompare(a.at));
  const reports = employees.filter((x) => x.managerEmployeeId === e.id && x.status !== "left");
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card>
        <CardContent>
          <InfoList>
            <InfoRow label={tc("labels.site")}>
              <SiteChip siteId={e.siteId} />
            </InfoRow>
            <InfoRow label={t("employees.colDepartment")}>{depLabel(departments[e.departmentId])}</InfoRow>
            <InfoRow label={t("employees.colPosition")}>{l(e.position)}</InfoRow>
            <InfoRow label={t("employees.manager")}>
              {manager ? (
                <Link href={`/hr/employees/view/?id=${manager.id}`} className="text-brand-700 hover:underline">
                  {fullName(manager)}
                </Link>
              ) : (
                "—"
              )}
            </InfoRow>
            <InfoRow label={t("employees.hireDate")}>{f.date(e.hireDate)}</InfoRow>
            {e.endDate && <InfoRow label={t("employees.endDate")}>{f.date(e.endDate)}</InfoRow>}
            {can(user, "employee.manage", e.siteId) && reports.length > 0 && <InfoRow label={t("employees.reports")}>{reports.length}</InfoRow>}
          </InfoList>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t("employees.schedule")}</CardTitle>
        </CardHeader>
        <CardContent>
          {schedule ? (
            <>
              <div className="mb-3 text-sm text-ink-600">
                {l(schedule.name)} · {f.hours(schedule.weeklyHours)}
              </div>
              <div className="grid grid-cols-7 gap-1 text-center text-xs">
                {[1, 2, 3, 4, 5, 6, 7].map((wd) => {
                  const d = schedule.days.find((x) => x.weekday === wd);
                  return (
                    <div key={wd} className={cn("rounded-lg px-0.5 py-2", d ? "bg-brand-50 text-brand-800" : "bg-ink-50 text-ink-300")}>
                      <div className="font-semibold">{f.weekdayShort(`2027-01-${String(3 + wd).padStart(2, "0")}`)}</div>
                      {d && (
                        <bdi dir="ltr" className="mt-1 block text-[10px] leading-tight tabular">
                          {d.start}
                          <br />
                          {d.end}
                        </bdi>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            "—"
          )}
        </CardContent>
      </Card>
      <Section title={t("employees.transferHistory")} className="lg:col-span-2">
        {transfers.length === 0 ? (
          <p className="text-sm text-ink-500">{t("employees.noTransfer")}</p>
        ) : (
          <Card>
            <CardContent>
              <Timeline
                items={transfers.map((a) => {
                  const after = (a.after ?? {}) as { siteId?: string; departmentId?: string; effectiveDate?: string };
                  const before = (a.before ?? {}) as { siteId?: string; departmentId?: string };
                  return {
                    id: a.id,
                    tone: "brand",
                    title: `${sites[before.siteId ?? ""]?.code ?? "?"} · ${depLabel(departments[before.departmentId ?? ""])} → ${sites[after.siteId ?? ""]?.code ?? "?"} · ${depLabel(departments[after.departmentId ?? ""])}`,
                    meta: `${after.effectiveDate ? f.date(after.effectiveDate) : ""} · ${(a.actorId && users[a.actorId]?.fullName) || "—"}`,
                    body: a.reason ? <p dir="auto">{a.reason}</p> : undefined,
                  };
                })}
              />
            </CardContent>
          </Card>
        )}
      </Section>
    </div>
  );
}

function PresenceTab({ e }: { e: Employee }) {
  const t = useTranslations("hr");
  const user = useUser();
  const entries = useScopedList("timeEntries", "time.read");
  const schedules = useCollection("workSchedules");
  const holidays = useHolidaySet(e.siteId);
  const mine = useMemo(() => entries.filter((x) => x.employeeId === e.id), [entries, e.id]);
  const sheets = useEntrySheets();
  if (!can(user, "time.read", e.siteId)) return <EmptyState icon={<Lock />} title={t("employees.noTimeAccess")} />;
  return (
    <Card className="max-w-xl">
      <CardContent>
        <MonthHeatmap entries={mine} schedule={schedules[e.workScheduleId]} holidays={holidays} onDay={(date, entry) => sheets.open({ employee: e, date, entryId: entry?.id })} />
      </CardContent>
      {sheets.element}
    </Card>
  );
}

function LeaveTab({ e }: { e: Employee }) {
  const t = useTranslations("hr");
  const f = useFmt();
  const user = useUser();
  const requests = useScopedList("leaveRequests", "leave.read");
  const balances = useScopedList("leaveBalances", "leave.read", balanceSite);
  const types = useCollection("leaveTypes");
  const mine = useMemo(() => requests.filter((r) => r.employeeId === e.id && r.status !== "draft").sort((a, b) => b.startDate.localeCompare(a.startDate)), [requests, e.id]);
  const myBalances = useMemo(() => balances.filter((b) => b.employeeId === e.id), [balances, e.id]);
  if (!can(user, "leave.read", e.siteId)) return <EmptyState icon={<Lock />} title={t("employees.noLeaveAccess")} />;
  return (
    <div className="flex flex-col gap-5">
      <BalanceCards balances={myBalances} requests={mine} />
      <Section title={t("employees.requests")}>
        {mine.length === 0 ? (
          <EmptyState title={t("me.noHistory")} />
        ) : (
          <ul className="flex flex-col gap-2">
            {mine.map((r) => (
              <li key={r.id}>
                <Link href={`/hr/leave/view/?id=${r.id}`} className="flex flex-wrap items-center gap-2 rounded-2xl bg-white p-3 shadow-card ring-1 ring-ink-100 transition hover:ring-brand-200">
                  <LeaveTypeChip type={types[r.typeId]} />
                  <span className="flex-1 text-sm text-ink-800">
                    {f.date(r.startDate)} → {f.date(r.endDate)} · {t("leave.daysCount", { n: r.days })}
                  </span>
                  <StatusBadge group="leaveStatus" value={r.status} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}

function PayrollTab({ e }: { e: Employee }) {
  const t = useTranslations("hr");
  const f = useFmt();
  const user = useUser();
  const lines = useScopedList("payrollLines", "payroll.read");
  const periods = useCollection("payrollPeriods");
  const mine = lines.filter((x) => x.employeeId === e.id).sort((a, b) => (periods[b.periodId]?.month ?? "").localeCompare(periods[a.periodId]?.month ?? ""));
  const showCost = canSeeCost(user, e.siteId);
  if (!can(user, "payroll.read", e.siteId)) return <EmptyState icon={<Lock />} title={t("employees.noPayrollAccess")} />;
  if (mine.length === 0) return <EmptyState title={t("payroll.noLines")} />;
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {mine.map((x) => {
        const p = periods[x.periodId];
        return (
          <Link key={x.id} href={`/hr/payroll/period/?id=${x.periodId}&line=${x.id}`} className="flex flex-col gap-2 rounded-2xl bg-white p-4 shadow-card ring-1 ring-ink-100 transition hover:ring-brand-200">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold capitalize text-ink-900">{p ? f.monthYear(p.month) : "—"}</span>
              {p && <StatusBadge group="payrollStatus" value={p.status} />}
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-600">
              <span>{t("payroll.field.workedHours")}: <b className="tabular">{f.number(x.workedHours, 1)}</b></span>
              <span>{t("payroll.field.overtimeHours")}: <b className="tabular">{f.number(x.overtimeHours, 1)}</b></span>
              <span>{t("payroll.field.paidLeaveDays")}: <b className="tabular">{f.number(x.paidLeaveDays, 1)}</b></span>
              {showCost && <span className="ms-auto font-semibold text-ink-900 tabular">{f.tnd(x.indicativeCostMillimes)}</span>}
            </div>
            {x.corrections.length > 0 && <Badge tone="warning" className="self-start">{t("payroll.amended")}</Badge>}
          </Link>
        );
      })}
    </div>
  );
}

function DocumentsTab({ e, sensitive, canManage }: { e: Employee; sensitive: boolean; canManage: boolean }) {
  const t = useTranslations("hr");
  const f = useFmt();
  const add = useAddDocument(e);
  const missing = missingDocuments(e);
  if (!sensitive) return <EmptyState icon={<Lock />} title={t("employees.docsRestricted")} body={t("employees.docsRestrictedBody")} />;
  return (
    <div className="flex flex-col gap-4">
      {missing.length > 0 && e.status !== "left" && (
        <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-inset ring-amber-200">
          {t("employees.missingDocsList", { list: missing.map((m) => t(`employees.docCategory.${docCategory(m)}`)).join(", ") })}
        </p>
      )}
      {canManage && <DocumentPicker onPick={add} label={t("employees.addDocument")} />}
      {e.documents.length === 0 ? (
        <EmptyState icon={<FileText />} title={t("employees.noDocs")} />
      ) : (
        <ul className="grid gap-2 md:grid-cols-2">
          {e.documents.map((d) => (
            <li key={d.id} className="flex items-center gap-3 rounded-2xl bg-white p-3 shadow-card ring-1 ring-ink-100">
              <span className="flex size-10 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                <FileText className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                <bdi dir="auto" className="block truncate text-sm font-medium text-ink-900">{d.name}</bdi>
                <span className="text-xs text-ink-500">
                  {t(`employees.docCategory.${docCategory(d.category)}`)} · {t("employees.sizeKb", { n: d.sizeKb })} · {f.date(d.uploadedAt)}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function HistoryTab({ e }: { e: Employee }) {
  const t = useTranslations("hr");
  const f = useFmt();
  const user = useUser();
  const audit = useCollection("audit");
  const users = useCollection("users");
  const items: AuditEntry[] = useMemo(
    () => Object.values(audit).filter((a) => a.entityType === "employee" && a.entityId === e.id).sort((a, b) => b.at.localeCompare(a.at)),
    [audit, e.id],
  );
  if (!can(user, "audit.read", e.siteId) && !can(user, "employee.manage", e.siteId)) return <EmptyState icon={<Lock />} title={t("employees.noAuditAccess")} />;
  if (items.length === 0) return <EmptyState icon={<ScrollText />} title={t("common.noAudit")} body={t("employees.historyHint")} />;
  return (
    <Card>
      <CardContent>
        <Timeline
          items={items.map((a) => ({
            id: a.id,
            tone: a.action === "employee.exit" ? "danger" : "brand",
            title: t(`employees.audit.${employeeAuditKey(a.action)}`),
            meta: `${(a.actorId && users[a.actorId]?.fullName) || "—"} · ${f.dateTime(a.at)}`,
            body: a.reason ? <p dir="auto">{a.reason}</p> : undefined,
          }))}
        />
      </CardContent>
    </Card>
  );
}

function employeeAuditKey(action: string): "create" | "transfer" | "exit" | "contract" | "document" | "denied" | "other" {
  switch (action) {
    case "employee.create": return "create";
    case "employee.transfer": return "transfer";
    case "employee.exit": return "exit";
    case "contract.create": return "contract";
    case "employee.document.add": return "document";
    case "access.denied": return "denied";
    default: return "other";
  }
}
