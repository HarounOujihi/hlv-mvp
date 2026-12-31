"use client";

import { Globe2, Plus, Trash2, TriangleAlert } from "lucide-react";
import { useMemo } from "react";
import { useTranslations } from "use-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Select } from "@/components/ui/input";
import { Checkbox, Switch } from "@/components/ui/primitives";
import { useCollection } from "@/data/store";
import type { Domain, RoleAssignment, RoleKey } from "@/domain/types";
import { useEnum, useL } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { domainsOfAssignment, ROLE_ORDER } from "./shared";

const DELEGABLE: Domain[] = ["hr", "training", "finance", "reporting"];

export type AssignmentIssue = "noSites" | "noCompany";

/** Per-assignment validation (index → issue). */
export function assignmentIssues(list: RoleAssignment[]): Map<number, AssignmentIssue> {
  const out = new Map<number, AssignmentIssue>();
  list.forEach((a, i) => {
    if (a.scope.sites !== "all" && a.scope.sites.length === 0) out.set(i, "noSites");
    else if (a.role === "company_contact" && !a.scope.companyId) out.set(i, "noCompany");
  });
  return out;
}

export function RoleAssignmentsEditor({ value, onChange, showErrors }: { value: RoleAssignment[]; onChange: (v: RoleAssignment[]) => void; showErrors?: boolean }) {
  const t = useTranslations("org.roles");
  const issues = useMemo(() => assignmentIssues(value), [value]);
  const update = (i: number, a: RoleAssignment) => onChange(value.map((x, j) => (j === i ? a : x)));
  return (
    <div className="flex flex-col gap-3">
      {value.length === 0 && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">{t("none")}</p>}
      {value.map((a, i) => (
        <AssignmentCard key={i} value={a} onChange={(x) => update(i, x)} onRemove={() => onChange(value.filter((_, j) => j !== i))} issue={showErrors ? issues.get(i) : undefined} />
      ))}
      <Button variant="secondary" onClick={() => onChange([...value, { role: "employee", scope: { sites: [] } }])} className="self-start">
        <Plus /> {t("add")}
      </Button>
    </div>
  );
}

function AssignmentCard({ value, onChange, onRemove, issue }: { value: RoleAssignment; onChange: (a: RoleAssignment) => void; onRemove: () => void; issue?: AssignmentIssue }) {
  const t = useTranslations("org.roles");
  const te = useEnum();
  const l = useL();
  const sites = useCollection("sites");
  const companies = useCollection("companies");
  const all = value.scope.sites === "all";
  const selected = value.scope.sites === "all" ? [] : value.scope.sites;
  const pickable = Object.values(sites).filter((s) => s.status === "active" || selected.includes(s.id)).sort((a, b) => a.code.localeCompare(b.code));
  const domains = domainsOfAssignment(value);

  const setRole = (role: RoleKey) => {
    const next: RoleAssignment = { role, scope: { sites: value.scope.sites } };
    if (role === "company_contact" && value.scope.companyId) next.scope.companyId = value.scope.companyId;
    onChange(next);
  };

  return (
    <div className={cn("rounded-2xl bg-white p-4 ring-1", issue ? "ring-rose-300" : "ring-ink-200")}>
      <div className="flex items-end gap-2">
        <Field label={t("role")} className="flex-1">
          <Select value={value.role} onChange={(e) => setRole(ROLE_ORDER.find((r) => r === e.target.value) ?? "employee")}>
            {ROLE_ORDER.map((r) => (
              <option key={r} value={r}>
                {te("role", r)}
              </option>
            ))}
          </Select>
        </Field>
        <Button variant="ghost" size="icon" onClick={onRemove} aria-label={t("remove")} className="text-rose-600">
          <Trash2 />
        </Button>
      </div>

      <div className="mt-4">
        <label className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-2 text-sm font-medium text-ink-800">
            <Globe2 className="size-4 text-ink-500" /> {t("allSites")}
          </span>
          <Switch checked={all} onCheckedChange={(on) => onChange({ ...value, scope: { ...value.scope, sites: on ? "all" : [] } })} />
        </label>
        {all ? (
          <p className="mt-2 flex gap-2 rounded-xl bg-amber-50 p-2.5 text-xs text-amber-800">
            <TriangleAlert className="size-4 shrink-0" /> {t("allWarning")}
          </p>
        ) : (
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {pickable.map((s) => {
              const on = selected.includes(s.id);
              return (
                <label key={s.id} className={cn("flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 ring-1 transition", on ? "bg-brand-50 ring-brand-300" : "ring-ink-200 hover:bg-ink-50")}>
                  <Checkbox checked={on} onCheckedChange={(c) => onChange({ ...value, scope: { ...value.scope, sites: c === true ? [...selected, s.id] : selected.filter((x) => x !== s.id) } })} />
                  <span className="size-2.5 shrink-0 rounded-full" style={{ background: s.color }} />
                  <span className="min-w-0 flex-1 truncate text-sm text-ink-800">{l(s.name)}</span>
                  {s.status === "inactive" && <Badge>{te("siteStatus", "inactive")}</Badge>}
                </label>
              );
            })}
          </div>
        )}
        {issue === "noSites" && <p className="mt-2 text-xs font-medium text-rose-600">{t("noSites")}</p>}
      </div>

      {value.role === "group_admin" && (
        <div className="mt-4">
          <div className="text-sm font-medium text-ink-800">{t("delegation")}</div>
          <p className="mb-2 text-xs text-ink-500">{t("delegationHint")}</p>
          <div className="flex flex-wrap gap-2">
            {DELEGABLE.map((d) => {
              const on = value.delegatedDomains?.includes(d) ?? false;
              return (
                <button
                  key={d}
                  type="button"
                  aria-pressed={on}
                  onClick={() => {
                    const list = on ? (value.delegatedDomains ?? []).filter((x) => x !== d) : [...(value.delegatedDomains ?? []), d];
                    const next: RoleAssignment = { ...value };
                    if (list.length) next.delegatedDomains = list;
                    else delete next.delegatedDomains;
                    onChange(next);
                  }}
                  className={cn("h-9 rounded-full px-3.5 text-sm font-medium ring-1 transition", on ? "bg-violet-600 text-white ring-violet-600" : "bg-white text-ink-700 ring-ink-200 hover:bg-ink-50")}
                >
                  {te("domain", d)}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {value.role === "company_contact" && (
        <Field label={t("company")} className="mt-4" error={issue === "noCompany" ? t("noCompany") : undefined}>
          <Select value={value.scope.companyId ?? ""} onChange={(e) => onChange({ ...value, scope: { ...value.scope, companyId: e.target.value || undefined } })}>
            <option value="">—</option>
            {Object.values(companies).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
      )}

      {domains.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-ink-100 pt-3">
          <span className="text-xs text-ink-500">{t("domains")}</span>
          {domains.map((d) => (
            <Badge key={d} tone="brand">
              {te("domain", d)}
            </Badge>
          ))}
        </div>
      )}
    </div>
  );
}
