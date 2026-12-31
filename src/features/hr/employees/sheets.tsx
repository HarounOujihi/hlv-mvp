"use client";

import { useMemo, useRef, useState } from "react";
import { useTranslations } from "use-intl";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { useUser } from "@/data/auth";
import { useCollection } from "@/data/store";
import { can } from "@/domain/permissions";
import type { ContractType, Employee } from "@/domain/types";
import { addDays } from "@/lib/dates";
import { today } from "@/lib/clock";
import { useEnum, useL } from "@/lib/i18n";
import { addContract, addEmployeeDocument, exitEmployee, transferEmployee, type EmployeeInput } from "../actions";
import { useDepartmentLabel } from "../data";
import { useNotifyResult } from "../time/shared";

export const CONTRACT_TYPES: ContractType[] = ["cdi", "cdd", "sivp", "karama", "stage", "freelance"];
export const DOC_CATEGORIES = ["contrat", "cin", "diplome", "certificat_medical", "rib", "autre"] as const;
export type DocCategory = (typeof DOC_CATEGORIES)[number];

export function docCategory(c: string): DocCategory {
  return DOC_CATEGORIES.find((x) => x === c) ?? "autre";
}

function SheetFooter({ onCancel, onSubmit, danger }: { onCancel: () => void; onSubmit: () => void; danger?: boolean }) {
  const tc = useTranslations("common");
  return (
    <>
      <Button variant="secondary" onClick={onCancel}>
        {tc("actions.cancel")}
      </Button>
      <Button variant={danger ? "danger" : "primary"} onClick={onSubmit}>
        {tc("actions.confirm")}
      </Button>
    </>
  );
}

export function TransferSheet({ employee, onClose }: { employee: Employee; onClose: () => void }) {
  const t = useTranslations("hr");
  const tc = useTranslations("common");
  const l = useL();
  const user = useUser();
  const notify = useNotifyResult();
  const sites = useCollection("sites");
  const departments = useCollection("departments");
  const depLabel = useDepartmentLabel();
  const targetSites = Object.values(sites).filter((s) => s.status === "active" && can(user, "employee.manage", s.id));
  const [siteId, setSiteId] = useState(employee.siteId);
  const deps = Object.values(departments).filter((d) => d.siteId === siteId && d.active);
  const [departmentId, setDepartmentId] = useState(employee.departmentId);
  const [effectiveDate, setEffectiveDate] = useState(today());
  const [reason, setReason] = useState("");
  const [touched, setTouched] = useState(false);
  const depValid = deps.some((d) => d.id === departmentId);
  const unchanged = siteId === employee.siteId && departmentId === employee.departmentId;
  const submit = () => {
    setTouched(true);
    if (!depValid || unchanged || reason.trim().length < 5) return;
    if (notify(transferEmployee(user, employee.id, { siteId, departmentId, effectiveDate }, reason), t("employees.transferred"))) onClose();
  };
  return (
    <Sheet open onOpenChange={(o) => !o && onClose()} title={t("employees.transfer")} description={t("employees.transferHint")} size="sm" footer={<SheetFooter onCancel={onClose} onSubmit={submit} />}>
      <div className="flex flex-col gap-4">
        <Field label={tc("labels.site")}>
          <Select
            value={siteId}
            onChange={(e) => {
              setSiteId(e.target.value);
              setDepartmentId("");
            }}
          >
            {targetSites.map((s) => (
              <option key={s.id} value={s.id}>
                {l(s.name)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("employees.colDepartment")} error={touched && !depValid ? tc("validation.required") : touched && unchanged ? t("employees.transferUnchanged") : undefined}>
          <Select value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
            <option value="">—</option>
            {deps.map((d) => (
              <option key={d.id} value={d.id}>
                {depLabel(d)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("employees.effectiveDate")}>
          <Input type="date" dir="ltr" value={effectiveDate} onChange={(e) => e.target.value && setEffectiveDate(e.target.value)} />
        </Field>
        <Field label={tc("labels.reasonRequired")} required error={touched && reason.trim().length < 5 ? tc("reasonTooShort") : undefined}>
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
      </div>
    </Sheet>
  );
}

export function ExitSheet({ employee, onClose }: { employee: Employee; onClose: () => void }) {
  const t = useTranslations("hr");
  const tc = useTranslations("common");
  const user = useUser();
  const notify = useNotifyResult();
  const [endDate, setEndDate] = useState(today());
  const [reason, setReason] = useState("");
  const [touched, setTouched] = useState(false);
  const submit = () => {
    setTouched(true);
    if (reason.trim().length < 5 || endDate < employee.hireDate) return;
    if (notify(exitEmployee(user, employee.id, endDate, reason), t("employees.exited"))) onClose();
  };
  return (
    <Sheet open onOpenChange={(o) => !o && onClose()} title={t("employees.exit")} description={t("employees.exitHint")} size="sm" footer={<SheetFooter onCancel={onClose} onSubmit={submit} danger />}>
      <div className="flex flex-col gap-4">
        <Field label={t("employees.endDate")} error={touched && endDate < employee.hireDate ? tc("validation.dateOrder") : undefined}>
          <Input type="date" dir="ltr" value={endDate} min={employee.hireDate} onChange={(e) => e.target.value && setEndDate(e.target.value)} />
        </Field>
        <Field label={tc("labels.reasonRequired")} required error={touched && reason.trim().length < 5 ? tc("reasonTooShort") : undefined}>
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t("employees.exitPlaceholder")} />
        </Field>
      </div>
    </Sheet>
  );
}

export function ContractFields({ value, onChange }: { value: EmployeeInput["contract"]; onChange: (v: EmployeeInput["contract"]) => void }) {
  const t = useTranslations("hr");
  const tc = useTranslations("common");
  const te = useEnum();
  const fixed = value.type !== "cdi";
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label={t("employees.contractType")}>
        <Select
          value={value.type}
          onChange={(e) => {
            const type = e.target.value as ContractType;
            onChange({ ...value, type, endDate: type === "cdi" ? undefined : (value.endDate ?? addDays(value.startDate, 364)) });
          }}
        >
          {CONTRACT_TYPES.map((c) => (
            <option key={c} value={c}>
              {te("contractType", c)}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={t("employees.weeklyHours")}>
        <Input type="number" dir="ltr" min={1} max={60} value={value.weeklyHours} onChange={(e) => onChange({ ...value, weeklyHours: Number(e.target.value) || 0 })} />
      </Field>
      <Field label={tc("labels.from")}>
        <Input type="date" dir="ltr" value={value.startDate} onChange={(e) => e.target.value && onChange({ ...value, startDate: e.target.value })} />
      </Field>
      {fixed && (
        <Field label={tc("labels.to")} error={value.endDate && value.endDate < value.startDate ? tc("validation.dateOrder") : undefined}>
          <Input type="date" dir="ltr" value={value.endDate ?? ""} onChange={(e) => onChange({ ...value, endDate: e.target.value || undefined })} />
        </Field>
      )}
      <Field label={t("employees.trialEnd")} hint={t("employees.optional")}>
        <Input type="date" dir="ltr" value={value.trialEndDate ?? ""} onChange={(e) => onChange({ ...value, trialEndDate: e.target.value || undefined })} />
      </Field>
      <Field label={t("employees.salary")} hint={t("employees.salaryHint")}>
        <Input
          type="number"
          dir="ltr"
          min={0}
          step="10"
          value={value.grossMonthlyMillimes / 1000 || ""}
          onChange={(e) => onChange({ ...value, grossMonthlyMillimes: Math.round((Number(e.target.value) || 0) * 1000) })}
        />
      </Field>
    </div>
  );
}

export function NewContractSheet({ employee, weeklyHours, onClose }: { employee: Employee; weeklyHours: number; onClose: () => void }) {
  const t = useTranslations("hr");
  const tc = useTranslations("common");
  const user = useUser();
  const notify = useNotifyResult();
  const start = today();
  const [contract, setContract] = useState<EmployeeInput["contract"]>({ type: "cdi", startDate: start, weeklyHours, grossMonthlyMillimes: 0 });
  const [reason, setReason] = useState("");
  const [touched, setTouched] = useState(false);
  const invalid = contract.grossMonthlyMillimes <= 0 || contract.weeklyHours <= 0 || (contract.type !== "cdi" && (!contract.endDate || contract.endDate < contract.startDate));
  const submit = () => {
    setTouched(true);
    if (invalid) return;
    if (notify(addContract(user, employee.id, contract, reason), t("employees.contractAdded"))) onClose();
  };
  return (
    <Sheet open onOpenChange={(o) => !o && onClose()} title={t("employees.newContract")} description={t("employees.newContractHint")} size="md" footer={<SheetFooter onCancel={onClose} onSubmit={submit} />}>
      <div className="flex flex-col gap-4">
        <ContractFields value={contract} onChange={setContract} />
        {touched && invalid && <p className="text-sm font-medium text-rose-600">{t("employees.contractInvalid")}</p>}
        <Field label={tc("labels.comment")} hint={tc("labels.optional")}>
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} className="min-h-16" />
        </Field>
      </div>
    </Sheet>
  );
}

export function DocumentPicker({ onPick, label }: { onPick: (doc: { name: string; mime: string; sizeKb: number; category: string }) => void; label: string }) {
  const t = useTranslations("hr");
  const ref = useRef<HTMLInputElement>(null);
  const [category, setCategory] = useState<string>("contrat");
  return (
    <div className="flex gap-2">
      <Select value={category} onChange={(e) => setCategory(e.target.value)} className="min-w-36">
        {DOC_CATEGORIES.map((c) => (
          <option key={c} value={c}>
            {t(`employees.docCategory.${c}`)}
          </option>
        ))}
      </Select>
      <input
        ref={ref}
        type="file"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onPick({ name: file.name, mime: file.type || "application/octet-stream", sizeKb: Math.max(1, Math.round(file.size / 1024)), category });
          e.target.value = "";
        }}
      />
      <Button variant="secondary" onClick={() => ref.current?.click()}>
        {label}
      </Button>
    </div>
  );
}

export function useAddDocument(employee: Employee): (doc: { name: string; mime: string; sizeKb: number; category: string }) => void {
  const t = useTranslations("hr");
  const user = useUser();
  const notify = useNotifyResult();
  return useMemo(() => (doc) => void notify(addEmployeeDocument(user, employee.id, { ...doc, url: "" }), t("employees.docAdded")), [notify, user, employee.id, t]);
}
