"use client";

import { AlarmClock, Plus, Users } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useTranslations } from "use-intl";
import { DataTable, type Column } from "@/components/common/data-table";
import { FilterChips, SearchInput, Toolbar } from "@/components/common/controls";
import { EmptyState, PageHeader } from "@/components/common/page";
import { SiteChip, StatusBadge } from "@/components/common/status";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { useUser } from "@/data/auth";
import { useScopedList } from "@/data/scoped";
import { useCollection } from "@/data/store";
import { sitesFor } from "@/domain/permissions";
import { contractAlerts, type ContractAlert } from "@/domain/rules/hr";
import type { Contract, Employee } from "@/domain/types";
import { today } from "@/lib/clock";
import { useEnum, useFmt, useL } from "@/lib/i18n";
import { matches } from "@/lib/utils";
import { contractSite, fullName, useDepartmentLabel } from "../data";
import { EmployeeCell } from "../ui";
import { CONTRACT_TYPES } from "./sheets";

type StatusFilter = "current" | "on_leave" | "left" | "all";

interface Row {
  e: Employee;
  contract?: Contract;
  alerts: ContractAlert[];
}

export function EmployeesList() {
  const t = useTranslations("hr");
  const tc = useTranslations("common");
  const te = useEnum();
  const l = useL();
  const f = useFmt();
  const user = useUser();
  const depLabel = useDepartmentLabel();
  const employees = useScopedList("employees", "employee.read");
  const contracts = useScopedList("contracts", "employee.read", contractSite);
  const departments = useCollection("departments");
  const sites = useCollection("sites");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<StatusFilter>("current");
  const [site, setSite] = useState("");
  const [dep, setDep] = useState("");
  const [ctype, setCtype] = useState("");
  const [endingOnly, setEndingOnly] = useState(false);
  const createScope = sitesFor(user, "employee.manage");
  const canCreate = createScope === "all" || createScope.size > 0;

  const rows = useMemo<Row[]>(() => {
    const byId = new Map(contracts.map((c) => [c.id, c]));
    const now = today();
    return employees.map((e) => {
      const contract = byId.get(e.currentContractId);
      return { e, contract, alerts: contract && e.status !== "left" ? contractAlerts(contract, now) : [] };
    });
  }, [employees, contracts]);

  const siteIds = useMemo(() => [...new Set(employees.map((e) => e.siteId))].sort(), [employees]);
  const depOptions = useMemo(
    () => [...new Set(employees.filter((e) => !site || e.siteId === site).map((e) => e.departmentId))].map((id) => departments[id]).filter((d) => !!d),
    [employees, departments, site],
  );

  const byStatus = (r: Row, s: StatusFilter) =>
    s === "all" ? true : s === "left" ? r.e.status === "left" : s === "on_leave" ? r.e.status === "on_leave" : r.e.status !== "left";

  const filtered = rows.filter(
    (r) =>
      byStatus(r, status) &&
      (!site || r.e.siteId === site) &&
      (!dep || r.e.departmentId === dep) &&
      (!ctype || r.contract?.type === ctype) &&
      (!endingOnly || r.alerts.length > 0) &&
      matches(q, fullName(r.e), r.e.matricule, l(r.e.position)),
  );
  const alertCount = rows.filter((r) => r.alerts.length > 0).length;

  const alertBadges = (r: Row) =>
    r.alerts.map((a) => (
      <Badge key={a.kind} tone={a.daysLeft <= 7 ? "danger" : "warning"} dot>
        {t(a.kind === "contract_ending" ? "employees.alertContractEnding" : "employees.alertTrialEnding", { days: a.daysLeft })}
      </Badge>
    ));

  const columns: Column<Row>[] = [
    { key: "name", header: t("employees.colEmployee"), cell: (r) => <EmployeeCell employee={r.e} />, sortValue: (r) => fullName(r.e) },
    { key: "position", header: t("employees.colPosition"), cell: (r) => <span className="text-ink-700">{l(r.e.position)}</span> },
    { key: "dep", header: t("employees.colDepartment"), cell: (r) => depLabel(departments[r.e.departmentId]), sortValue: (r) => depLabel(departments[r.e.departmentId]) },
    { key: "site", header: tc("labels.site"), cell: (r) => <SiteChip siteId={r.e.siteId} compact /> },
    {
      key: "contract",
      header: t("employees.colContract"),
      cell: (r) => (r.contract ? <Badge tone={r.contract.type === "cdi" ? "brand" : "violet"}>{te("contractType", r.contract.type)}</Badge> : "—"),
      sortValue: (r) => r.contract?.type ?? "",
    },
    {
      key: "status",
      header: tc("labels.status"),
      cell: (r) => (
        <div className="flex flex-wrap gap-1">
          <StatusBadge group="employeeStatus" value={r.e.status} />
          {alertBadges(r)}
        </div>
      ),
    },
  ];

  return (
    <div className="animate-fade-in">
      <PageHeader
        eyebrow={t("module")}
        title={t("employees.title")}
        subtitle={t("employees.subtitle", { n: rows.filter((r) => r.e.status !== "left").length })}
        actions={
          canCreate && (
            <Button asChild>
              <Link href="/hr/employees/new/">
                <Plus />
                {t("employees.new")}
              </Link>
            </Button>
          )
        }
      />

      {alertCount > 0 && (
        <button
          type="button"
          onClick={() => setEndingOnly((v) => !v)}
          className="mb-4 flex w-full items-center gap-3 rounded-2xl bg-amber-50 px-4 py-3 text-start text-sm text-amber-900 ring-1 ring-inset ring-amber-200 transition hover:bg-amber-100"
        >
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
            <AlarmClock className="size-4" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">{t("employees.alertsTitle", { n: alertCount })}</span>
            <span className="block text-amber-800/80">{endingOnly ? t("employees.alertsShowAll") : t("employees.alertsHint")}</span>
          </span>
        </button>
      )}

      <Toolbar>
        <SearchInput value={q} onChange={setQ} placeholder={t("employees.searchPlaceholder")} className="sm:max-w-xs sm:flex-1" />
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-1 sm:flex-wrap">
          {siteIds.length > 1 && (
            <Select
              value={site}
              onChange={(e) => {
                setSite(e.target.value);
                setDep("");
              }}
              aria-label={tc("labels.site")}
            >
              <option value="">{tc("labels.allSites")}</option>
              {siteIds.map((s) => (
                <option key={s} value={s}>
                  {l(sites[s]?.name) || s}
                </option>
              ))}
            </Select>
          )}
          <Select value={dep} onChange={(e) => setDep(e.target.value)} aria-label={t("employees.colDepartment")}>
            <option value="">{t("employees.allDepartments")}</option>
            {depOptions.map((d) => (
              <option key={d.id} value={d.id}>
                {`${depLabel(d)}${siteIds.length > 1 && !site ? ` · ${sites[d.siteId]?.code ?? ""}` : ""}`}
              </option>
            ))}
          </Select>
          <Select value={ctype} onChange={(e) => setCtype(e.target.value)} aria-label={t("employees.colContract")}>
            <option value="">{t("employees.allContracts")}</option>
            {CONTRACT_TYPES.map((c) => (
              <option key={c} value={c}>
                {te("contractType", c)}
              </option>
            ))}
          </Select>
        </div>
      </Toolbar>

      <FilterChips
        className="mb-4"
        value={endingOnly ? "ending" : status}
        onChange={(v) => {
          if (v === "ending") setEndingOnly(true);
          else {
            setEndingOnly(false);
            setStatus(v as StatusFilter);
          }
        }}
        options={[
          { value: "current", label: t("employees.filterCurrent"), count: rows.filter((r) => byStatus(r, "current")).length },
          { value: "on_leave", label: te("employeeStatus", "on_leave"), count: rows.filter((r) => byStatus(r, "on_leave")).length },
          { value: "ending", label: t("employees.filterEnding"), count: alertCount },
          { value: "left", label: te("employeeStatus", "left"), count: rows.filter((r) => byStatus(r, "left")).length },
          { value: "all", label: tc("labels.all"), count: rows.length },
        ]}
      />

      {employees.length === 0 ? (
        <EmptyState icon={<Users />} title={t("employees.emptyTitle")} body={t("employees.emptyBody")} />
      ) : (
        <DataTable
          rows={filtered}
          columns={columns}
          rowKey={(r) => r.e.id}
          rowHref={(r) => `/hr/employees/view/?id=${r.e.id}`}
          initialSort={{ key: "name", dir: "asc" }}
          card={(r) => (
            <div className="flex flex-col gap-2.5">
              <div className="flex items-start justify-between gap-2">
                <EmployeeCell employee={r.e} sub={l(r.e.position)} size="md" />
                <StatusBadge group="employeeStatus" value={r.e.status} />
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <SiteChip siteId={r.e.siteId} compact />
                <Badge>{depLabel(departments[r.e.departmentId])}</Badge>
                {r.contract && <Badge tone={r.contract.type === "cdi" ? "brand" : "violet"}>{te("contractType", r.contract.type)}</Badge>}
                {r.contract?.endDate && r.contract.type !== "cdi" && <span className="text-xs text-ink-500">{t("employees.until", { date: f.date(r.contract.endDate) })}</span>}
              </div>
              {r.alerts.length > 0 && <div className="flex flex-wrap gap-1">{alertBadges(r)}</div>}
            </div>
          )}
        />
      )}
    </div>
  );
}
