"use client";

import { AlertTriangle, ArrowLeft, ArrowRight, Check, FileText, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useTranslations } from "use-intl";
import { LocalizedTextInput, Stepper } from "@/components/common/controls";
import { PageHeader } from "@/components/common/page";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/input";
import { useScope, useUser } from "@/data/auth";
import { isVisible } from "@/data/scoped";
import { useCollection } from "@/data/store";
import { findDuplicates, nextMatricule } from "@/domain/rules/hr";
import type { LocalizedText } from "@/domain/types";
import { today } from "@/lib/clock";
import { useEnum, useL } from "@/lib/i18n";
import { createEmployee, type EmployeeInput } from "../actions";
import { fullName, useDepartmentLabel } from "../data";
import { useNotifyResult } from "../time/shared";
import { ContractFields, docCategory, DocumentPicker } from "./sheets";

type Draft = Omit<EmployeeInput, "position"> & { position: LocalizedText };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function EmployeeCreatePage() {
  const t = useTranslations("hr");
  const tc = useTranslations("common");
  const te = useEnum();
  const l = useL();
  const router = useRouter();
  const user = useUser();
  const notify = useNotifyResult();
  const scope = useScope("employee.manage");
  const sites = useCollection("sites");
  const departments = useCollection("departments");
  const schedules = useCollection("workSchedules");
  const employees = useCollection("employees");
  const depLabel = useDepartmentLabel();
  const siteOptions = Object.values(sites).filter((s) => s.status === "active" && isVisible(scope, s.id));
  const firstSite = siteOptions[0];
  const [step, setStep] = useState(0);
  const [touched, setTouched] = useState(false);
  const [d, setD] = useState<Draft>({
    firstName: "", lastName: "", gender: "f", birthDate: "", cin: "", phone: "", email: "", address: "", emergencyContact: "",
    siteId: firstSite?.id ?? "", departmentId: "", position: { fr: "" }, workScheduleId: firstSite?.settings.workScheduleId ?? "", hireDate: today(),
    contract: { type: "cdd", startDate: today(), endDate: undefined, weeklyHours: 40, grossMonthlyMillimes: 0 },
    documents: [],
  });
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));

  const duplicates = useMemo(() => findDuplicates(Object.values(employees), { cin: d.cin, phone: d.phone }), [employees, d.cin, d.phone]);
  const matricule = nextMatricule(sites[d.siteId]?.code ?? "", +d.hireDate.slice(0, 4), Object.values(employees).map((e) => e.matricule));
  const deps = Object.values(departments).filter((x) => x.siteId === d.siteId && x.active);
  const managers = Object.values(employees).filter((e) => e.siteId === d.siteId && e.status !== "left");

  const errors: Record<number, string[]> = {
    0: [
      ...(!d.firstName.trim() || !d.lastName.trim() ? ["name"] : []),
      ...(!d.birthDate ? ["birthDate"] : []),
      ...(!/^\d{8}$/.test(d.cin.trim()) ? ["cin"] : []),
      ...(d.phone.replace(/\D/g, "").length < 8 ? ["phone"] : []),
      ...(!EMAIL_RE.test(d.email.trim()) ? ["email"] : []),
      ...(duplicates.length > 0 ? ["duplicate"] : []),
    ],
    1: [...(!d.departmentId ? ["department"] : []), ...(!d.position.fr.trim() ? ["position"] : []), ...(!d.hireDate ? ["hireDate"] : [])],
    2: [
      ...(d.contract.grossMonthlyMillimes <= 0 ? ["salary"] : []),
      ...(d.contract.type !== "cdi" && (!d.contract.endDate || d.contract.endDate < d.contract.startDate) ? ["endDate"] : []),
    ],
    3: [],
  };
  const err = (step: number, key: string) => touched && (errors[step] ?? []).includes(key);
  const steps = [t("create.stepIdentity"), t("create.stepAssignment"), t("create.stepContract"), t("create.stepDocuments")];

  const next = () => {
    setTouched(true);
    if ((errors[step] ?? []).length > 0) return;
    setTouched(false);
    if (step < 3) {
      setStep(step + 1);
      return;
    }
    const res = createEmployee(user, { ...d, contract: { ...d.contract, startDate: d.contract.startDate || d.hireDate } });
    if (notify(res, t("create.done", { matricule })) && "id" in res && res.id) router.push(`/hr/employees/view/?id=${res.id}`);
  };

  return (
    <div className="animate-fade-in mx-auto max-w-3xl">
      <PageHeader backHref="/hr/employees/" eyebrow={t("employees.title")} title={t("create.title")} subtitle={t("create.matriculePreview", { matricule })} />
      <Stepper steps={steps} current={step} className="mb-5" />
      <Card>
        <CardContent className="flex flex-col gap-4">
          <h2 className="text-lg font-semibold text-ink-900">{steps[step]}</h2>
          {step === 0 && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={tc("labels.firstName")} required error={err(0, "name") && !d.firstName.trim() ? tc("validation.required") : undefined}>
                <Input dir="auto" value={d.firstName} onChange={(e) => set("firstName", e.target.value)} autoComplete="off" />
              </Field>
              <Field label={tc("labels.lastName")} required error={err(0, "name") && !d.lastName.trim() ? tc("validation.required") : undefined}>
                <Input dir="auto" value={d.lastName} onChange={(e) => set("lastName", e.target.value)} autoComplete="off" />
              </Field>
              <Field label={t("employees.gender")}>
                <Select value={d.gender} onChange={(e) => set("gender", e.target.value as "f" | "m")}>
                  <option value="f">{te("gender", "f")}</option>
                  <option value="m">{te("gender", "m")}</option>
                </Select>
              </Field>
              <Field label={t("employees.birthDate")} required error={err(0, "birthDate") ? tc("validation.required") : undefined}>
                <Input type="date" dir="ltr" value={d.birthDate} onChange={(e) => set("birthDate", e.target.value)} />
              </Field>
              <Field label={t("employees.cin")} required hint={t("create.cinHint")} error={err(0, "cin") ? t("create.cinInvalid") : undefined}>
                <Input dir="ltr" inputMode="numeric" maxLength={8} value={d.cin} onChange={(e) => set("cin", e.target.value.replace(/\D/g, ""))} />
              </Field>
              <Field label={tc("labels.phone")} required error={err(0, "phone") ? t("create.phoneInvalid") : undefined}>
                <Input dir="ltr" type="tel" value={d.phone} onChange={(e) => set("phone", e.target.value)} placeholder="+216 …" />
              </Field>
              <Field label={tc("labels.email")} required error={err(0, "email") ? tc("validation.email") : undefined} className="sm:col-span-2">
                <Input dir="ltr" type="email" value={d.email} onChange={(e) => set("email", e.target.value)} />
              </Field>
              <Field label={t("employees.address")} className="sm:col-span-2">
                <Input dir="auto" value={d.address} onChange={(e) => set("address", e.target.value)} />
              </Field>
              <Field label={t("employees.emergency")} className="sm:col-span-2">
                <Input dir="auto" value={d.emergencyContact} onChange={(e) => set("emergencyContact", e.target.value)} />
              </Field>
              {duplicates.length > 0 && (
                <div className="flex items-start gap-2 rounded-xl bg-rose-50 px-3 py-2.5 text-sm text-rose-800 ring-1 ring-inset ring-rose-200 sm:col-span-2">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                  <div>
                    <div className="font-semibold">{t("create.duplicate")}</div>
                    <ul>
                      {duplicates.map((id) => {
                        const e = employees[id];
                        return <li key={id}>{e && isVisible(scope, e.siteId) ? `${fullName(e)} · ${e.matricule}` : t("create.duplicateOther")}</li>;
                      })}
                    </ul>
                  </div>
                </div>
              )}
            </div>
          )}
          {step === 1 && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={tc("labels.site")}>
                <Select
                  value={d.siteId}
                  onChange={(e) => {
                    const s = sites[e.target.value];
                    setD((x) => ({ ...x, siteId: e.target.value, departmentId: "", managerEmployeeId: undefined, workScheduleId: s?.settings.workScheduleId ?? x.workScheduleId }));
                  }}
                >
                  {siteOptions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {l(s.name)}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={t("employees.colDepartment")} required error={err(1, "department") ? tc("validation.required") : undefined}>
                <Select value={d.departmentId} onChange={(e) => set("departmentId", e.target.value)}>
                  <option value="">—</option>
                  {deps.map((x) => (
                    <option key={x.id} value={x.id}>
                      {depLabel(x)}
                    </option>
                  ))}
                </Select>
              </Field>
              <div className="sm:col-span-2">
                <LocalizedTextInput label={t("employees.colPosition")} required value={d.position} onChange={(v) => set("position", v)} />
                {err(1, "position") && <p className="mt-1 text-xs font-medium text-rose-600">{tc("validation.required")}</p>}
              </div>
              <Field label={t("employees.manager")}>
                <Select value={d.managerEmployeeId ?? ""} onChange={(e) => set("managerEmployeeId", e.target.value || undefined)}>
                  <option value="">—</option>
                  {managers.map((m) => (
                    <option key={m.id} value={m.id}>
                      {fullName(m)}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={t("employees.schedule")}>
                <Select value={d.workScheduleId} onChange={(e) => set("workScheduleId", e.target.value)}>
                  {Object.values(schedules).map((s) => (
                    <option key={s.id} value={s.id}>
                      {l(s.name)}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={t("employees.hireDate")} required error={err(1, "hireDate") ? tc("validation.required") : undefined}>
                <Input
                  type="date"
                  dir="ltr"
                  value={d.hireDate}
                  onChange={(e) => {
                    const v = e.target.value;
                    setD((x) => ({ ...x, hireDate: v, contract: { ...x.contract, startDate: v } }));
                  }}
                />
              </Field>
            </div>
          )}
          {step === 2 && (
            <>
              <ContractFields value={d.contract} onChange={(v) => set("contract", v)} />
              {(err(2, "salary") || err(2, "endDate")) && <p className="text-sm font-medium text-rose-600">{t("employees.contractInvalid")}</p>}
            </>
          )}
          {step === 3 && (
            <div className="flex flex-col gap-3">
              <p className="text-sm text-ink-500">{t("create.documentsHint")}</p>
              <DocumentPicker label={t("employees.addDocument")} onPick={(doc) => set("documents", [...d.documents, { ...doc, url: "" }])} />
              <ul className="flex flex-col gap-2">
                {d.documents.map((doc, i) => (
                  <li key={`${doc.name}${i}`} className="flex items-center gap-3 rounded-xl bg-ink-50 px-3 py-2 text-sm">
                    <FileText className="size-4 text-ink-500" />
                    <bdi dir="auto" className="flex-1 truncate">{doc.name}</bdi>
                    <span className="text-xs text-ink-500">{t(`employees.docCategory.${docCategory(doc.category)}`)}</span>
                    <Button variant="ghost" size="icon-sm" onClick={() => set("documents", d.documents.filter((_, j) => j !== i))} aria-label={tc("actions.remove")}>
                      <X />
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </CardContent>
        <div className="flex items-center justify-between gap-2 border-t border-ink-100 px-4 py-3 sm:px-5">
          <Button variant="ghost" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0}>
            <ArrowLeft className="rtl:-scale-x-100" />
            {tc("actions.previous")}
          </Button>
          <Button onClick={next}>
            {step < 3 ? tc("actions.next") : t("create.submit")}
            {step < 3 ? <ArrowRight className="rtl:-scale-x-100" /> : <Check />}
          </Button>
        </div>
      </Card>
    </div>
  );
}
