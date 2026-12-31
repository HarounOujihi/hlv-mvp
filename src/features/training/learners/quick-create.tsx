"use client";

import { UserRoundSearch } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/input";
import { Avatar } from "@/components/ui/primitives";
import { Sheet } from "@/components/ui/sheet";
import { commit, newId } from "@/data/actions";
import { useScope, useUser } from "@/data/auth";
import { isVisible } from "@/data/scoped";
import { useDB } from "@/data/store";
import type { DB, Id, Learner, User } from "@/domain/types";
import { nowISO } from "@/lib/clock";
import { useEnum, useL, useTranslations } from "@/lib/i18n";
import { personName } from "../shared/lib";

/** Last 8 digits: Tunisian numbers with or without +216 / spaces compare equal. */
export const normPhone = (p: string) => p.replace(/\D/g, "").slice(-8);

/** Possible duplicates (same phone or e-mail) — plans/06 §F "nettoyage des doublons". */
export function findDuplicates(db: DB, probe: { email?: string; phone?: string }, exceptId?: Id): Learner[] {
  const email = probe.email?.trim().toLowerCase();
  const phone = probe.phone ? normPhone(probe.phone) : "";
  return Object.values(db.learners).filter(
    (l) => l.id !== exceptId && ((!!email && l.email.toLowerCase() === email) || (phone.length >= 8 && normPhone(l.phone) === phone)),
  );
}

export interface NewLearnerInput {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  gender: Learner["gender"];
  kind: Learner["kind"];
  siteId: Id;
  companyId?: Id;
}

export function createLearner(user: User, input: NewLearnerInput): Id | null {
  const id = newId("lrn");
  const res = commit(user, { perm: "learner.manage", action: "learner.create", entityType: "learner", entityId: id, siteId: input.siteId, after: { name: `${input.firstName} ${input.lastName}` } }, (d) => {
    d.learners[id] = { id, ...input, email: input.email.trim(), phone: input.phone.trim(), createdAt: nowISO() };
  });
  return res.ok ? id : null;
}

export function QuickCreateLearnerSheet({
  open, onOpenChange, defaultSiteId, companyId, onCreated, onUseExisting,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  defaultSiteId?: Id;
  companyId?: Id;
  onCreated?: (id: Id) => void;
  onUseExisting?: (id: Id) => void;
}) {
  const t = useTranslations("training");
  const tc = useTranslations("common");
  const te = useEnum();
  const l = useL();
  const db = useDB();
  const user = useUser();
  const scope = useScope("learner.manage");
  const sites = Object.values(db.sites).filter((s) => s.status === "active" && isVisible(scope, s.id));
  const [form, setForm] = useState<NewLearnerInput>(() => ({
    firstName: "", lastName: "", email: "", phone: "", gender: "f", kind: companyId ? "b2b" : "individual",
    siteId: defaultSiteId ?? sites[0]?.id ?? "", companyId,
  }));
  const [touched, setTouched] = useState(false);
  const duplicates = useMemo(() => findDuplicates(db, form), [db, form]);
  const emailOk = !form.email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim());
  const valid = form.firstName.trim() && form.lastName.trim() && form.siteId && emailOk && (form.email.trim() || form.phone.trim());
  const set = <K extends keyof NewLearnerInput>(k: K, v: NewLearnerInput[K]) => setForm((f) => ({ ...f, [k]: v }));

  const submit = () => {
    setTouched(true);
    if (!valid) return;
    const id = createLearner(user, { ...form, firstName: form.firstName.trim(), lastName: form.lastName.trim(), companyId: form.kind === "b2b" ? form.companyId : undefined });
    if (id) {
      toast.success(t("learners.created"));
      onCreated?.(id);
      onOpenChange(false);
    } else toast.error(tc("states.forbiddenTitle"));
  };

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={t("learners.quickCreate")}
      description={t("learners.quickCreateHint")}
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            {tc("actions.cancel")}
          </Button>
          <Button onClick={submit}>{duplicates.length ? t("learners.createAnyway") : tc("actions.create")}</Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={tc("labels.firstName")} required error={touched && !form.firstName.trim() ? tc("validation.required") : undefined}>
          <Input dir="auto" value={form.firstName} onChange={(e) => set("firstName", e.target.value)} autoComplete="off" />
        </Field>
        <Field label={tc("labels.lastName")} required error={touched && !form.lastName.trim() ? tc("validation.required") : undefined}>
          <Input dir="auto" value={form.lastName} onChange={(e) => set("lastName", e.target.value)} autoComplete="off" />
        </Field>
        <Field label={tc("labels.phone")} hint={t("learners.contactHint")}>
          <Input type="tel" inputMode="tel" dir="ltr" value={form.phone} onChange={(e) => set("phone", e.target.value)} />
        </Field>
        <Field label={tc("labels.email")} error={!emailOk ? tc("validation.email") : undefined}>
          <Input type="email" dir="ltr" value={form.email} onChange={(e) => set("email", e.target.value)} />
        </Field>
        <Field label={tc("labels.site")} required>
          <Select value={form.siteId} onChange={(e) => set("siteId", e.target.value)}>
            {sites.map((s) => (
              <option key={s.id} value={s.id}>
                {l(s.name)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("learners.kind")}>
          <Select value={form.kind} onChange={(e) => set("kind", e.target.value as Learner["kind"])}>
            {(["individual", "b2b", "initial"] as const).map((k) => (
              <option key={k} value={k}>
                {te("learnerKind", k)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("learners.gender")}>
          <Select value={form.gender} onChange={(e) => set("gender", e.target.value as Learner["gender"])}>
            <option value="f">{te("gender", "f")}</option>
            <option value="m">{te("gender", "m")}</option>
          </Select>
        </Field>
        {form.kind === "b2b" && (
          <Field label={t("b2b.company")}>
            <Select value={form.companyId ?? ""} onChange={(e) => set("companyId", e.target.value || undefined)}>
              <option value="">{tc("labels.none")}</option>
              {Object.values(db.companies)
                .filter((c) => isVisible(scope, c.siteId))
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
            </Select>
          </Field>
        )}
      </div>
      {touched && !form.email.trim() && !form.phone.trim() && <p className="mt-2 text-xs font-medium text-rose-600">{t("learners.contactRequired")}</p>}
      {duplicates.length > 0 && (
        <div className="mt-4 rounded-2xl bg-amber-50 p-3 ring-1 ring-amber-200 animate-fade-in">
          <p className="flex items-center gap-2 text-sm font-semibold text-amber-900">
            <UserRoundSearch className="size-4" />
            {t("learners.duplicatesFound", { n: duplicates.length })}
          </p>
          <ul className="mt-2 flex flex-col gap-2">
            {duplicates.map((d) => (
              <li key={d.id} className="flex items-center gap-3 rounded-xl bg-white p-2 ring-1 ring-amber-100">
                <Avatar name={personName(d)} size="sm" />
                <div className="min-w-0 flex-1 text-sm">
                  <p className="font-medium text-ink-900">{personName(d)}</p>
                  <p className="truncate text-xs text-ink-500" dir="ltr">
                    {d.phone} · {d.email}
                  </p>
                </div>
                {onUseExisting && (
                  <Button
                    size="sm"
                    variant="soft"
                    onClick={() => {
                      onUseExisting(d.id);
                      onOpenChange(false);
                    }}
                  >
                    {t("learners.useExisting")}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </Sheet>
  );
}
