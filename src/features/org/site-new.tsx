"use client";

import { ArrowLeft, ArrowRight, Building2, Check } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { useTranslations } from "use-intl";
import { Stepper } from "@/components/common/controls";
import { InfoList, InfoRow, PageHeader } from "@/components/common/page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Switch } from "@/components/ui/primitives";
import { commit, newId } from "@/data/actions";
import { useUser } from "@/data/auth";
import { useDB } from "@/data/store";
import type { Department, DepartmentKind, Site } from "@/domain/types";
import { today } from "@/lib/clock";
import { useEnum, useFmt, useL } from "@/lib/i18n";
import { ActivityPicker, IdentityFields, SettingsFields, useSiteValidation, type SiteDraft, type SiteErrors } from "./site-form";
import { SITE_COLORS, siteCodeError } from "./shared";

const STEP_FIELDS: (keyof SiteErrors)[][] = [["code", "name", "city"], ["activities"], ["capacity", "grace"], []];

export function SiteNewPage() {
  const t = useTranslations("org.siteNew");
  const tf = useTranslations("org.siteForm");
  const ta = useTranslations("common.actions");
  const te = useEnum();
  const l = useL();
  const f = useFmt();
  const db = useDB();
  const user = useUser();
  const router = useRouter();
  const validate = useSiteValidation();

  const [step, setStep] = useState(0);
  const [touched, setTouched] = useState(false);
  const [withDepartments, setWithDepartments] = useState(true);
  const [draft, setDraft] = useState<SiteDraft>(() => {
    const used = new Set(Object.values(db.sites).map((s) => s.color));
    return {
      code: "",
      name: { fr: "" },
      city: { fr: "" },
      address: "",
      phone: "",
      color: SITE_COLORS.find((c) => !used.has(c)) ?? SITE_COLORS[0] ?? "#0f766e",
      openedAt: today(),
      activities: ["formation_pro"],
      settings: { workScheduleId: Object.keys(db.workSchedules)[0] ?? "", defaultSessionCapacity: 16, attendanceGraceMinutes: 10, localHolidays: [] },
    };
  });

  const errors = validate(draft, siteCodeError(draft.code, db.sites));
  const stepErrors = (i: number) => STEP_FIELDS[i]?.filter((k) => errors[k]) ?? [];
  const shown: SiteErrors = touched ? errors : {};

  const departments = useMemo<DepartmentKind[]>(() => {
    const kinds: DepartmentKind[] = ["direction", "administration"];
    if (draft.activities.some((a) => a === "formation_pro" || a === "b2b")) kinds.push("formation");
    if (draft.activities.includes("formation_initiale")) kinds.push("pedagogie");
    if (draft.activities.includes("restauration")) kinds.push("restauration");
    if (draft.activities.includes("evenementiel")) kinds.push("evenementiel");
    return kinds;
  }, [draft.activities]);

  const next = () => {
    setTouched(true);
    if (stepErrors(step).length) return;
    setTouched(false);
    setStep((s) => s + 1);
  };

  const create = () => {
    const firstInvalid = [0, 1, 2].find((i) => stepErrors(i).length > 0);
    if (firstInvalid !== undefined) {
      setTouched(true);
      setStep(firstInvalid);
      return;
    }
    const preferred = `site_${draft.code.toLowerCase()}`;
    const id = db.sites[preferred] ? newId("site") : preferred;
    const site: Site = { id, status: "active", ...draft, name: { ...draft.name, fr: draft.name.fr.trim() } };
    const deps: Department[] = withDepartments ? departments.map((kind) => ({ id: `dep_${id}_${kind}`, siteId: id, kind, active: true })) : [];
    const res = commit(user, { perm: "site.manage", action: "site.create", entityType: "site", entityId: id, siteId: id, after: site, meta: { departments: deps.length } }, (d) => {
      d.sites[id] = site;
      for (const dep of deps) d.departments[dep.id] = dep;
    });
    if (!res.ok) {
      toast.error(t("forbidden"));
      return;
    }
    toast.success(t("created", { name: l(site.name) }));
    router.push(`/sites/view/?id=${id}`);
  };

  const steps = [t("steps.identity"), t("steps.activities"), t("steps.settings"), t("steps.summary")];
  const schedule = db.workSchedules[draft.settings.workScheduleId];

  return (
    <div className="mx-auto max-w-3xl animate-fade-in pb-24 lg:pb-0">
      <PageHeader title={t("title")} subtitle={t("subtitle")} backHref="/sites/" eyebrow={t("eyebrow")} />
      <Stepper steps={steps} current={step} className="mb-5" />
      <Card>
        <CardContent className="py-5">
          <h2 className="mb-1 text-lg font-semibold text-ink-900">{steps[step]}</h2>
          <p className="mb-5 text-sm text-ink-500">{t(`stepHint.${(["identity", "activities", "settings", "summary"] as const)[step] ?? "identity"}`)}</p>
          {step === 0 && <IdentityFields draft={draft} onChange={setDraft} errors={shown} />}
          {step === 1 && <ActivityPicker value={draft.activities} onChange={(activities) => setDraft({ ...draft, activities })} error={shown.activities} />}
          {step === 2 && (
            <div className="flex flex-col gap-6">
              <SettingsFields value={draft.settings} onChange={(settings) => setDraft({ ...draft, settings })} errors={shown} />
              <label className="flex items-start gap-3 rounded-2xl bg-ink-50 p-4">
                <Switch checked={withDepartments} onCheckedChange={setWithDepartments} className="mt-0.5" />
                <span>
                  <span className="block font-medium text-ink-900">{t("baseDepartments")}</span>
                  <span className="mt-1 flex flex-wrap gap-1">
                    {departments.map((k) => (
                      <Badge key={k}>{te("departmentKind", k)}</Badge>
                    ))}
                  </span>
                </span>
              </label>
            </div>
          )}
          {step === 3 && (
            <div className="flex flex-col gap-4">
              <div className="flex items-center gap-4 rounded-2xl p-4 text-white shadow-card" style={{ background: draft.color }}>
                <span className="flex size-14 items-center justify-center rounded-2xl bg-white/20 text-xl font-bold">
                  <bdi>{draft.code}</bdi>
                </span>
                <div className="min-w-0">
                  <div className="truncate text-lg font-bold">{l(draft.name)}</div>
                  <div className="text-sm text-white/80">{l(draft.city)}</div>
                </div>
              </div>
              <InfoList>
                <InfoRow label={tf("address")}>{draft.address || "—"}</InfoRow>
                <InfoRow label={tf("phone")}>
                  <bdi>{draft.phone || "—"}</bdi>
                </InfoRow>
                <InfoRow label={tf("openedAt")}>{f.date(draft.openedAt)}</InfoRow>
                <InfoRow label={t("steps.activities")}>
                  <span className="flex flex-wrap justify-end gap-1">
                    {draft.activities.map((a) => (
                      <Badge key={a} tone="brand">
                        {te("activity", a)}
                      </Badge>
                    ))}
                  </span>
                </InfoRow>
                <InfoRow label={tf("schedule")}>{schedule ? l(schedule.name) : "—"}</InfoRow>
                <InfoRow label={tf("capacity")}>{f.number(draft.settings.defaultSessionCapacity)}</InfoRow>
                <InfoRow label={tf("grace")}>{t("minutes", { n: draft.settings.attendanceGraceMinutes })}</InfoRow>
                <InfoRow label={t("departments")}>{withDepartments ? departments.map((k) => te("departmentKind", k)).join(", ") : "—"}</InfoRow>
              </InfoList>
              <div className="flex gap-3 rounded-2xl bg-brand-50 p-4 text-sm text-brand-900">
                <Building2 className="size-5 shrink-0 text-brand-600" />
                <p>{t("promise")}</p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="fixed inset-x-0 bottom-24 z-30 flex gap-2 border-t border-ink-100 bg-white/95 px-4 py-3 backdrop-blur lg:static lg:mt-5 lg:justify-end lg:border-0 lg:bg-transparent lg:p-0">
        {step > 0 && (
          <Button variant="secondary" size="lg" className="flex-1 lg:flex-none" onClick={() => setStep((s) => s - 1)}>
            <ArrowLeft className="rtl:-scale-x-100" /> {ta("previous")}
          </Button>
        )}
        {step < 3 ? (
          <Button size="lg" className="flex-1 lg:flex-none" onClick={next}>
            {ta("next")} <ArrowRight className="rtl:-scale-x-100" />
          </Button>
        ) : (
          <Button size="lg" className="flex-1 lg:flex-none" onClick={create}>
            <Check /> {t("create")}
          </Button>
        )}
      </div>
    </div>
  );
}
