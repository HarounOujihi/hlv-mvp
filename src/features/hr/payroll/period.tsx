"use client";

import { AlertTriangle, ArrowRight, Calculator, Download, FileWarning, Printer, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { useLocale, useTranslations } from "use-intl";
import { ConfirmSheet, Stepper, Timeline } from "@/components/common/controls";
import { DataTable, type Column } from "@/components/common/data-table";
import { Stat } from "@/components/common/kpi";
import { EmptyState, ForbiddenState, NotFoundState, PageHeader, Section } from "@/components/common/page";
import { StatusBadge } from "@/components/common/status";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/primitives";
import { recordAudit } from "@/data/actions";
import { useUser } from "@/data/auth";
import { useScopedList, useScopedRecord } from "@/data/scoped";
import { useCollection, useDB } from "@/data/store";
import { can } from "@/domain/permissions";
import { canRecompute, checkTransition, HR_RULES, nextPayrollStatus, PAYROLL_FLOW, previousPayrollStatus, TRANSITION_PERMISSION } from "@/domain/rules/hr";
import type { PayrollLine, PayrollPeriod, PayrollStatus } from "@/domain/types";
import { downloadCsv } from "@/lib/csv";
import { now } from "@/lib/clock";
import { useEnum, useFmt, useL } from "@/lib/i18n";
import { periodIssues, recomputePeriod, reopenPeriod, transitionPeriod } from "../actions";
import { fullName } from "../data";
import { EmployeeCell, GuardrailBanner, RuleBadge } from "../ui";
import { useNotifyResult } from "../time/shared";
import { canEditPayroll, canSeeCost, LineSheet, useFieldLabel } from "./shared";

export function PayrollPeriodPage() {
  const id = useSearchParams().get("id");
  const res = useScopedRecord("payrollPeriods", id, "payroll.read");
  if (res.status === "missing") return <NotFoundState backHref="/hr/payroll/" />;
  if (res.status === "forbidden") return <ForbiddenState />;
  return <PeriodView period={res.record} />;
}

const sum = (lines: PayrollLine[], k: keyof Pick<PayrollLine, "workedHours" | "overtimeHours" | "paidLeaveDays" | "sickDays" | "unjustifiedAbsenceDays" | "justifiedAbsenceDays" | "indicativeCostMillimes" | "expectedHours">) =>
  lines.reduce((s, l) => s + l[k], 0);

function PeriodView({ period }: { period: PayrollPeriod }) {
  const t = useTranslations("hr");
  const tc = useTranslations("common");
  const te = useEnum();
  const f = useFmt();
  const l = useL();
  const locale = useLocale();
  const params = useSearchParams();
  const user = useUser();
  const db = useDB();
  const notify = useNotifyResult();
  const fieldLabel = useFieldLabel();
  const allLines = useScopedList("payrollLines", "payroll.read");
  const users = useCollection("users");
  const site = db.sites[period.siteId];
  const lines = useMemo(() => allLines.filter((x) => x.periodId === period.id), [allLines, period.id]);
  const [openLine, setOpenLine] = useState<string | null>(params.get("line"));
  const [dialog, setDialog] = useState<"next" | "reopen" | null>(null);
  const showCost = canSeeCost(user, period.siteId);
  const issues = useMemo(() => periodIssues(db, period.siteId, period.month), [db, period.siteId, period.month]);
  const pendingCorr = lines.reduce((s, x) => s + x.corrections.filter((c) => c.status === "pending").length, 0);
  const next = nextPayrollStatus(period.status);
  const prev = previousPayrollStatus(period.status);
  const check = next ? checkTransition(period, next, { lines: lines.length, openAnomalies: issues.anomalies.length, pendingCorrections: pendingCorr + issues.pendingTime.length }) : undefined;
  const canNext = !!next && can(user, TRANSITION_PERMISSION[next], period.siteId);
  const canReopen = !!prev && can(user, "payroll.reopen", period.siteId);
  const canRecomp = canRecompute(period.status) && canEditPayroll(user, period.siteId);
  const title = `${l(site?.name)} · ${f.monthYear(period.month)}`;
  const line = openLine ? lines.find((x) => x.id === openLine) : undefined;

  const exportCsv = () => {
    const headers = [
      t("export.matricule"), t("export.employee"), fieldLabel("expectedHours"), fieldLabel("workedHours"), fieldLabel("overtimeHours"),
      fieldLabel("justifiedAbsenceDays"), fieldLabel("unjustifiedAbsenceDays"), fieldLabel("paidLeaveDays"), fieldLabel("sickDays"),
      fieldLabel("unpaidLeaveDays"), fieldLabel("trainingDays"), t("payroll.bonusesTnd"), t("payroll.deductionsTnd"),
      ...(showCost ? [t("payroll.costTnd")] : []), t("payroll.anomaliesCol"), t("payroll.correctionsCol"), tc("labels.status"),
    ];
    const rows = lines.map((x) => {
      const e = db.employees[x.employeeId];
      return [
        e?.matricule, e ? fullName(e) : "", x.expectedHours, x.workedHours, x.overtimeHours, x.justifiedAbsenceDays, x.unjustifiedAbsenceDays,
        x.paidLeaveDays, x.sickDays, x.unpaidLeaveDays, x.trainingDays,
        x.bonuses.reduce((s, b) => s + b.amountMillimes, 0) / 1000, x.deductions.reduce((s, b) => s + b.amountMillimes, 0) / 1000,
        ...(showCost ? [x.indicativeCostMillimes / 1000] : []), x.anomalies, x.corrections.length, te("payrollLineStatus", x.status),
      ];
    });
    rows.push([t("payroll.disclaimer")]);
    void downloadCsv(`etat_controle_${site?.code ?? ""}_${period.month}.csv`, headers, rows, locale !== "en");
    recordAudit(user, { action: "export.csv", entityType: "payrollPeriod", entityId: period.id, siteId: period.siteId, meta: { rows: lines.length, sites: [period.siteId], kind: "etat_de_controle" } });
  };

  const doNext = (comment: string) => {
    if (!next) return;
    const ok = notify(transitionPeriod(user, period.id, next, comment), t("payroll.transitionDone", { status: te("payrollStatus", next) }));
    if (ok && next === "sent_to_payroll") exportCsv();
  };

  const columns: Column<PayrollLine>[] = [
    {
      key: "emp",
      header: t("time.colEmployee"),
      cell: (x) => {
        const e = db.employees[x.employeeId];
        return e ? <EmployeeCell employee={e} /> : "—";
      },
      sortValue: (x) => {
        const e = db.employees[x.employeeId];
        return e ? fullName(e) : "";
      },
    },
    { key: "exp", header: t("payroll.colExpected"), align: "end", cell: (x) => <span className="tabular">{f.number(x.expectedHours, 1)}</span> },
    { key: "worked", header: t("payroll.colWorked"), align: "end", cell: (x) => <span className="tabular">{f.number(x.workedHours, 1)}</span>, sortValue: (x) => x.workedHours },
    { key: "ot", header: t("payroll.colOvertime"), align: "end", cell: (x) => <span className="tabular">{x.overtimeHours ? f.number(x.overtimeHours, 1) : "—"}</span>, sortValue: (x) => x.overtimeHours },
    {
      key: "abs",
      header: t("payroll.colAbsences"),
      align: "end",
      cell: (x) => (
        <span className="tabular">
          {x.justifiedAbsenceDays}/<span className={x.unjustifiedAbsenceDays ? "font-semibold text-rose-700" : ""}>{x.unjustifiedAbsenceDays}</span>
        </span>
      ),
    },
    { key: "cp", header: t("payroll.colPaid"), align: "end", cell: (x) => <span className="tabular">{x.paidLeaveDays || "—"}</span>, sortValue: (x) => x.paidLeaveDays },
    { key: "sick", header: t("payroll.colSick"), align: "end", cell: (x) => <span className="tabular">{x.sickDays || "—"}</span> },
    { key: "other", header: t("payroll.colOther"), align: "end", cell: (x) => <span className="tabular">{x.unpaidLeaveDays + x.trainingDays || "—"}</span> },
    ...(showCost
      ? [{ key: "cost", header: t("payroll.colCost"), align: "end" as const, cell: (x: PayrollLine) => <span className="font-medium tabular">{f.tnd(x.indicativeCostMillimes)}</span>, sortValue: (x: PayrollLine) => x.indicativeCostMillimes }]
      : []),
    {
      key: "flags",
      header: tc("labels.status"),
      cell: (x) => (
        <div className="flex flex-wrap gap-1">
          <StatusBadge group="payrollLineStatus" value={x.status} />
          {x.anomalies > 0 && <Badge tone="danger">{t("payroll.anomaliesShort", { n: x.anomalies })}</Badge>}
          {x.corrections.length > 0 && <Badge tone="warning">{t("payroll.amended")}</Badge>}
          {x.sourceLeaveIds.length > 0 && <Badge tone="violet">{t("payroll.leaveLinks", { n: x.sourceLeaveIds.length })}</Badge>}
        </div>
      ),
    },
  ];

  const history = Object.values(db.audit)
    .filter((a) => (a.entityType === "payrollPeriod" && a.entityId === period.id) || (a.entityType === "payrollLine" && lines.some((x) => x.id === a.entityId)))
    .sort((a, b) => b.at.localeCompare(a.at));
  const transitionMeta = (st: PayrollStatus) => [...period.transitions].reverse().find((x) => x.to === st);

  return (
    <div className="animate-fade-in">
      <div className="no-print">
        <PageHeader
          backHref="/hr/payroll/"
          eyebrow={t("payroll.periodEyebrow")}
          title={<span className="capitalize">{title}</span>}
          actions={
            <>
              {canRecomp && (
                <Button variant="secondary" onClick={() => notify(recomputePeriod(user, period.id), t("payroll.recomputed"))}>
                  <Calculator />
                  {t("payroll.recompute")}
                </Button>
              )}
              {canReopen && (
                <Button variant="ghost" onClick={() => setDialog("reopen")}>
                  <RotateCcw />
                  {t("payroll.reopen")}
                </Button>
              )}
              {canNext && next && (
                <Button onClick={() => setDialog("next")} disabled={check ? !check.ok : true}>
                  <ArrowRight className="rtl:-scale-x-100" />
                  {t(`payroll.to.${next}`)}
                </Button>
              )}
            </>
          }
        >
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge group="payrollStatus" value={period.status} size="md" />
            <RuleBadge>{t("rules.payroll", { version: HR_RULES.version })}</RuleBadge>
          </div>
        </PageHeader>

        <Card className="mb-5">
          <CardContent>
            <Stepper steps={PAYROLL_FLOW.map((s) => te("payrollStatus", s))} current={period.status === "archived" ? PAYROLL_FLOW.length : PAYROLL_FLOW.indexOf(period.status)} />
            <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-ink-500 sm:grid-cols-4">
              {PAYROLL_FLOW.slice(1).map((st) => {
                const tr = transitionMeta(st);
                return (
                  <div key={st}>
                    <div className="font-medium text-ink-700">{te("payrollStatus", st)}</div>
                    {tr && PAYROLL_FLOW.indexOf(st) <= PAYROLL_FLOW.indexOf(period.status) ? (
                      <div>
                        {users[tr.by]?.fullName ?? "—"} · {f.dateTime(tr.at)}
                      </div>
                    ) : (
                      <div>—</div>
                    )}
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>

        {(issues.anomalies.length > 0 || issues.pendingTime.length > 0 || pendingCorr > 0 || (check && !check.ok && check.reason === "no_lines")) && (
          <Section title={t("payroll.blockingTitle")}>
            <div className="flex flex-col gap-2">
              {issues.anomalies.length > 0 && (
                <div className="flex flex-col gap-3 rounded-2xl bg-rose-50 p-4 ring-1 ring-inset ring-rose-200">
                  <div className="flex flex-wrap items-center gap-2 text-sm text-rose-900">
                    <AlertTriangle className="size-4" />
                    <span className="flex-1 font-semibold">{t("payroll.blockAnomalies", { n: issues.anomalies.length })}</span>
                    {can(user, "time.read", period.siteId) && (
                      <Button asChild size="sm" variant="secondary">
                        <Link href={`/hr/time/?tab=anomalies&site=${period.siteId}`}>{t("payroll.resolve")}</Link>
                      </Button>
                    )}
                  </div>
                  <ul className="flex flex-wrap gap-1.5">
                    {issues.anomalies.slice(0, 12).map((e) => {
                      const emp = db.employees[e.employeeId];
                      return (
                        <li key={e.id}>
                          <Link href={`/hr/time/?tab=day&site=${e.siteId}&date=${e.date}`} className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-xs text-rose-800 ring-1 ring-rose-200 hover:bg-rose-100">
                            {emp ? fullName(emp) : "—"} · {f.dateShort(e.date)}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
              {issues.pendingTime.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-amber-50 p-4 text-sm font-medium text-amber-900 ring-1 ring-inset ring-amber-200">
                  <FileWarning className="size-4" />
                  <span className="flex-1">{t("payroll.pendingTime", { n: issues.pendingTime.length })}</span>
                  {can(user, "time.read", period.siteId) && (
                    <Button asChild size="sm" variant="secondary">
                      <Link href={`/hr/time/?tab=anomalies&site=${period.siteId}`}>{t("payroll.resolve")}</Link>
                    </Button>
                  )}
                </div>
              )}
              {pendingCorr > 0 && (
                <div className="flex items-center gap-2 rounded-2xl bg-amber-50 p-4 text-sm font-medium text-amber-900 ring-1 ring-inset ring-amber-200">
                  <FileWarning className="size-4" />
                  {t("payroll.pendingCorrections", { n: pendingCorr })}
                </div>
              )}
              {check && !check.ok && check.reason === "no_lines" && (
                <div className="flex items-center gap-2 rounded-2xl bg-ink-50 p-4 text-sm text-ink-700">
                  <Calculator className="size-4" />
                  {t("payroll.blockNoLines")}
                </div>
              )}
            </div>
          </Section>
        )}

        <GuardrailBanner className="mb-5">{t("payroll.disclaimer")}</GuardrailBanner>

        <div className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          <Stat label={t("payroll.statEmployees")} value={lines.length} />
          <Stat label={t("payroll.colWorked")} value={f.hours(sum(lines, "workedHours"))} hint={t("payroll.ofExpected", { h: f.number(sum(lines, "expectedHours")) })} />
          <Stat label={t("payroll.colOvertime")} value={f.hours(sum(lines, "overtimeHours"))} />
          <Stat label={t("payroll.colPaid")} value={f.number(sum(lines, "paidLeaveDays"), 1)} />
          <Stat label={t("payroll.statAbsences")} value={f.number(sum(lines, "justifiedAbsenceDays") + sum(lines, "unjustifiedAbsenceDays") + sum(lines, "sickDays"), 1)} />
          {showCost && <Stat label={t("payroll.colCost")} value={f.tnd(sum(lines, "indicativeCostMillimes"))} hint={t("payroll.indicative")} />}
        </div>

        <Tabs defaultValue="lines">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <TabsList>
              <TabsTrigger value="lines">{t("payroll.tabLines")}</TabsTrigger>
              <TabsTrigger value="history">{t("payroll.tabHistory")}</TabsTrigger>
            </TabsList>
            {lines.length > 0 && (
              <div className="flex gap-2">
                <Button variant="secondary" size="sm" onClick={exportCsv}>
                  <Download />
                  {t("payroll.exportControl")}
                </Button>
                <Button variant="secondary" size="sm" onClick={() => window.print()}>
                  <Printer />
                  {tc("actions.print")}
                </Button>
              </div>
            )}
          </div>
          <TabsContent value="lines">
            {lines.length === 0 ? (
              <EmptyState
                icon={<Calculator />}
                title={t("payroll.noLines")}
                body={t("payroll.noLinesBody")}
                action={
                  canRecomp && (
                    <Button onClick={() => notify(recomputePeriod(user, period.id), t("payroll.recomputed"))}>
                      <Calculator />
                      {t("payroll.recompute")}
                    </Button>
                  )
                }
              />
            ) : (
              <DataTable
                rows={lines}
                columns={columns}
                rowKey={(x) => x.id}
                onRowClick={(x) => setOpenLine(x.id)}
                initialSort={{ key: "emp", dir: "asc" }}
                pageSize={60}
                card={(x) => {
                  const e = db.employees[x.employeeId];
                  return (
                    <div className="flex flex-col gap-2.5">
                      <div className="flex items-start justify-between gap-2">
                        {e && <EmployeeCell employee={e} />}
                        <StatusBadge group="payrollLineStatus" value={x.status} />
                      </div>
                      <div className="grid grid-cols-4 gap-1.5 text-center">
                        <MiniStat label={t("payroll.colWorked")} value={f.number(x.workedHours, 1)} />
                        <MiniStat label={t("payroll.colOvertime")} value={f.number(x.overtimeHours, 1)} />
                        <MiniStat label={t("payroll.colPaid")} value={f.number(x.paidLeaveDays, 1)} />
                        <MiniStat label={t("payroll.colAbsences")} value={`${x.justifiedAbsenceDays}/${x.unjustifiedAbsenceDays}`} />
                      </div>
                      <div className="flex flex-wrap items-center gap-1">
                        {x.anomalies > 0 && <Badge tone="danger">{t("payroll.anomaliesShort", { n: x.anomalies })}</Badge>}
                        {x.corrections.length > 0 && <Badge tone="warning">{t("payroll.amended")}</Badge>}
                        {x.sourceLeaveIds.length > 0 && <Badge tone="violet">{t("payroll.leaveLinks", { n: x.sourceLeaveIds.length })}</Badge>}
                        {showCost && <span className="ms-auto text-sm font-semibold tabular">{f.tnd(x.indicativeCostMillimes)}</span>}
                      </div>
                    </div>
                  );
                }}
              />
            )}
          </TabsContent>
          <TabsContent value="history">
            <Card>
              <CardContent>
                {history.length === 0 ? (
                  <p className="text-sm text-ink-500">{t("common.noAudit")}</p>
                ) : (
                  <Timeline
                    items={history.map((a) => {
                      const lineEmp = a.entityType === "payrollLine" ? db.employees[lines.find((x) => x.id === a.entityId)?.employeeId ?? ""] : undefined;
                      return {
                        id: a.id,
                        tone: a.action.includes("reopen") || a.action.includes("reject") ? "warning" : a.action.includes("correction") ? "brand" : "success",
                        title: (
                          <span className="flex flex-wrap items-center gap-1.5">
                            {t(`payroll.audit.${auditKey(a.action)}`)}
                            {lineEmp && <span className="text-ink-500">· {fullName(lineEmp)}</span>}
                          </span>
                        ),
                        meta: `${(a.actorId && users[a.actorId]?.fullName) || "—"} · ${f.dateTime(a.at)}`,
                        body: a.reason ? (
                          <p dir="auto" className="rounded-lg bg-ink-50 px-2.5 py-1.5">
                            {a.reason}
                          </p>
                        ) : undefined,
                      };
                    })}
                  />
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>

      <ControlReport period={period} lines={lines} showCost={showCost} title={title} />

      {line && <LineSheet line={line} period={period} onClose={() => setOpenLine(null)} />}
      <ConfirmSheet
        open={dialog === "next"}
        onOpenChange={(o) => !o && setDialog(null)}
        title={next ? t(`payroll.to.${next}`) : ""}
        description={next ? t(`payroll.confirm.${next}`) : undefined}
        onConfirm={doNext}
      >
        {check && !check.ok && <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-800">{t(`payroll.block.${check.reason}`)}</p>}
      </ConfirmSheet>
      <ConfirmSheet
        open={dialog === "reopen"}
        onOpenChange={(o) => !o && setDialog(null)}
        title={t("payroll.reopen")}
        description={prev ? t("payroll.reopenHint", { status: te("payrollStatus", prev) }) : undefined}
        tone="danger"
        requireReason
        onConfirm={(reason) => notify(reopenPeriod(user, period.id, reason), t("payroll.reopened"))}
      />
    </div>
  );
}

function auditKey(action: string): "recompute" | "transition" | "reopen" | "itemAdd" | "itemRemove" | "correctionRequest" | "correctionApprove" | "correctionReject" | "export" | "other" {
  if (action === "payroll.recompute") return "recompute";
  if (action === "payroll.reopen") return "reopen";
  if (action === "payroll.item.add") return "itemAdd";
  if (action === "payroll.item.remove") return "itemRemove";
  if (action === "payroll.correction.request") return "correctionRequest";
  if (action === "payroll.correction.approve") return "correctionApprove";
  if (action === "payroll.correction.reject") return "correctionReject";
  if (action === "export.csv") return "export";
  if (PAYROLL_FLOW.some((s) => action === `payroll.${s}`)) return "transition";
  return "other";
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-ink-50 px-1 py-1.5">
      <div className="text-sm font-bold tabular text-ink-900">{value}</div>
      <div className="truncate text-[10px] text-ink-500">{label}</div>
    </div>
  );
}

/** Printable "état de contrôle" (A4). Preparatory document, never a payslip. */
function ControlReport({ period, lines, showCost, title }: { period: PayrollPeriod; lines: PayrollLine[]; showCost: boolean; title: string }) {
  const t = useTranslations("hr");
  const te = useEnum();
  const f = useFmt();
  const employees = useCollection("employees");
  const fieldLabel = useFieldLabel();
  return (
    <div className="print-only print-area">
      <h1 className="text-xl font-bold">{t("payroll.controlTitle")}</h1>
      <p className="text-sm">
        {title} · {te("payrollStatus", period.status)}
      </p>
      <p className="my-2 border border-ink-900 px-2 py-1 text-sm font-bold">{t("payroll.disclaimer")}</p>
      <table className="w-full border-collapse text-[10px]">
        <thead>
          <tr className="border-b border-ink-900 text-start">
            <th className="text-start">{t("export.matricule")}</th>
            <th className="text-start">{t("export.employee")}</th>
            <th className="text-end">{fieldLabel("expectedHours")}</th>
            <th className="text-end">{fieldLabel("workedHours")}</th>
            <th className="text-end">{fieldLabel("overtimeHours")}</th>
            <th className="text-end">{fieldLabel("paidLeaveDays")}</th>
            <th className="text-end">{fieldLabel("sickDays")}</th>
            <th className="text-end">{fieldLabel("unjustifiedAbsenceDays")}</th>
            {showCost && <th className="text-end">{t("payroll.colCost")}</th>}
            <th className="text-end">{t("payroll.correctionsCol")}</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((x) => {
            const e = employees[x.employeeId];
            return (
              <tr key={x.id} className="border-b border-ink-200">
                <td>{e?.matricule}</td>
                <td>{e ? fullName(e) : ""}</td>
                <td className="text-end">{f.number(x.expectedHours, 1)}</td>
                <td className="text-end">{f.number(x.workedHours, 1)}</td>
                <td className="text-end">{f.number(x.overtimeHours, 1)}</td>
                <td className="text-end">{f.number(x.paidLeaveDays, 1)}</td>
                <td className="text-end">{f.number(x.sickDays, 1)}</td>
                <td className="text-end">{f.number(x.unjustifiedAbsenceDays, 1)}</td>
                {showCost && <td className="text-end">{f.tnd(x.indicativeCostMillimes)}</td>}
                <td className="text-end">{x.corrections.length || ""}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="mt-3 text-[10px]">{t("payroll.printFooter", { at: f.dateTime(now()) })}</p>
      <div className="mt-6 grid grid-cols-2 gap-8 text-xs">
        <div className="border-t border-ink-900 pt-1">{t("payroll.signSite")}</div>
        <div className="border-t border-ink-900 pt-1">{t("payroll.signHr")}</div>
      </div>
    </div>
  );
}
