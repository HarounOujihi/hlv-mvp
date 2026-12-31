"use client";

import { Copy, KeyRound, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { useTranslations } from "use-intl";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/input";
import { Segmented } from "@/components/ui/primitives";
import { Sheet } from "@/components/ui/sheet";
import { commit, newId } from "@/data/actions";
import { useUser } from "@/data/auth";
import { useDB } from "@/data/store";
import type { DB, Id, Locale, RoleAssignment, User } from "@/domain/types";
import { hashPassword } from "@/lib/hash";
import { LOCALES } from "@/lib/i18n";
import { assignmentIssues, RoleAssignmentsEditor } from "./role-editor";
import { generatePassword, generateSalt, SITE_COLORS, userAuditView } from "./shared";
import { ScopePreview } from "./ui";

export type AccountSource = "employee" | "trainer" | "learner" | "contact" | "standalone";
const SOURCES: AccountSource[] = ["employee", "trainer", "learner", "contact", "standalone"];

interface Candidate {
  key: string;
  label: string;
  fullName: string;
  email: string;
  phone: string;
  link: Pick<User, "employeeId" | "trainerId" | "learnerId" | "companyId">;
  contact?: { companyId: Id; contactId: Id };
  roles: RoleAssignment[];
}

/** Records of `source` that have no account yet, with prefilled identity and default role. */
function candidatesOf(db: DB, source: AccountSource): Candidate[] {
  const users = Object.values(db.users);
  switch (source) {
    case "employee": {
      const linked = new Set(users.map((u) => u.employeeId).filter(Boolean));
      return Object.values(db.employees)
        .filter((e) => e.status !== "left" && !linked.has(e.id))
        .map((e) => ({ key: e.id, label: `${e.firstName} ${e.lastName} · ${e.matricule}`, fullName: `${e.firstName} ${e.lastName}`, email: e.email, phone: e.phone, link: { employeeId: e.id }, roles: [{ role: "employee", scope: { sites: [e.siteId] } }] }));
    }
    case "trainer":
      return Object.values(db.trainers)
        .filter((tr) => !db.users[tr.userId])
        .map((tr) => ({ key: tr.id, label: `${tr.firstName} ${tr.lastName}`, fullName: `${tr.firstName} ${tr.lastName}`, email: tr.email, phone: tr.phone, link: { trainerId: tr.id, employeeId: tr.employeeId }, roles: [{ role: "trainer", scope: { sites: tr.siteIds } }] }));
    case "learner":
      return Object.values(db.learners)
        .filter((le) => !le.userId || !db.users[le.userId])
        .map((le) => ({ key: le.id, label: `${le.firstName} ${le.lastName}`, fullName: `${le.firstName} ${le.lastName}`, email: le.email, phone: le.phone, link: { learnerId: le.id }, roles: [{ role: "learner", scope: { sites: [le.siteId] } }] }));
    case "contact":
      return Object.values(db.companies).flatMap((c) =>
        c.contacts
          .filter((ct) => !ct.userId || !db.users[ct.userId])
          .map((ct) => ({ key: `${c.id}:${ct.id}`, label: `${ct.name} · ${c.name}`, fullName: ct.name, email: ct.email, phone: ct.phone, link: { companyId: c.id }, contact: { companyId: c.id, contactId: ct.id }, roles: [{ role: "company_contact", scope: { sites: [c.siteId], companyId: c.id } }] })),
      );
    case "standalone":
      return [];
  }
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function CreateAccountSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const t = useTranslations("org.accountNew");
  const ta = useTranslations("common.actions");
  const tv = useTranslations("common.validation");
  const db = useDB();
  const actor = useUser();
  const [source, setSource] = useState<AccountSource>("standalone");
  const [candidateKey, setCandidateKey] = useState("");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [locale, setLocale] = useState<Locale>("fr");
  const [roles, setRoles] = useState<RoleAssignment[]>([]);
  const [touched, setTouched] = useState(false);
  const [created, setCreated] = useState<{ id: Id; password: string } | null>(null);

  const candidates = useMemo(() => candidatesOf(db, source), [db, source]);
  const candidate = candidates.find((c) => c.key === candidateKey);

  const reset = () => {
    setSource("standalone");
    setCandidateKey("");
    setFullName("");
    setEmail("");
    setPhone("");
    setLocale("fr");
    setRoles([]);
    setTouched(false);
    setCreated(null);
  };

  const pick = (key: string) => {
    setCandidateKey(key);
    const c = candidates.find((x) => x.key === key);
    if (!c) return;
    setFullName(c.fullName);
    setEmail(c.email);
    setPhone(c.phone);
    setRoles(c.roles);
  };

  const emailTaken = Object.values(db.users).some((u) => u.email.toLowerCase() === email.trim().toLowerCase());
  const errors = {
    candidate: source !== "standalone" && !candidate ? tv("required") : undefined,
    fullName: fullName.trim().length < 3 ? tv("minLength", { min: 3 }) : undefined,
    email: !EMAIL_RE.test(email.trim()) ? tv("email") : emailTaken ? t("emailTaken") : undefined,
    roles: roles.length === 0 ? t("rolesRequired") : assignmentIssues(roles).size > 0 ? t("rolesInvalid") : undefined,
  };
  const invalid = Object.values(errors).some(Boolean);

  const create = () => {
    setTouched(true);
    if (invalid) return;
    const id = newId("usr");
    const password = generatePassword();
    const salt = generateSalt();
    const user: User = {
      id,
      email: email.trim().toLowerCase(),
      fullName: fullName.trim(),
      phone: phone.trim(),
      avatarColor: SITE_COLORS[Object.keys(db.users).length % SITE_COLORS.length] ?? "#0f766e",
      active: true,
      locale,
      passwordHash: hashPassword(password, salt),
      passwordSalt: salt,
      roleAssignments: roles,
      ...(candidate?.link ?? {}),
    };
    const res = commit(actor, { perm: "user.manage", action: "user.create", entityType: "user", entityId: id, after: userAuditView(user), meta: { source } }, (d) => {
      d.users[id] = user;
      if (user.trainerId) {
        const tr = d.trainers[user.trainerId];
        if (tr) tr.userId = id;
      }
      if (user.learnerId) {
        const le = d.learners[user.learnerId];
        if (le) le.userId = id;
      }
      if (candidate?.contact) {
        const ct = d.companies[candidate.contact.companyId]?.contacts.find((c) => c.id === candidate.contact?.contactId);
        if (ct) ct.userId = id;
      }
    });
    if (!res.ok) {
      toast.error(t("forbidden"));
      return;
    }
    setCreated({ id, password });
  };

  return (
    <Sheet
      open={open}
      onOpenChange={(o) => {
        if (!o) reset();
        onOpenChange(o);
      }}
      title={created ? t("createdTitle") : t("title")}
      description={created ? undefined : t("subtitle")}
      size="lg"
      side="end"
      footer={
        created ? (
          <>
            <Button variant="secondary" onClick={() => { reset(); onOpenChange(false); }}>
              {ta("close")}
            </Button>
            <Button asChild>
              <Link href={`/users/view/?id=${created.id}`}>{t("openAccount")}</Link>
            </Button>
          </>
        ) : (
          <>
            <Button variant="secondary" onClick={() => onOpenChange(false)}>
              {ta("cancel")}
            </Button>
            <Button onClick={create}>{ta("create")}</Button>
          </>
        )
      }
    >
      {created ? (
        <PasswordReveal password={created.password} email={email.trim().toLowerCase()} />
      ) : (
        <div className="flex flex-col gap-5">
          <div className="-mx-1 overflow-x-auto px-1 scrollbar-none">
            <Segmented<AccountSource>
              value={source}
              onChange={(s) => {
                setSource(s);
                setCandidateKey("");
                if (s === "standalone") setRoles([]);
              }}
              options={SOURCES.map((s) => ({ value: s, label: t(`source.${s}`) }))}
              size="sm"
            />
          </div>
          {source !== "standalone" && (
            <Field label={t(`pick.${source}`)} required error={touched ? errors.candidate : undefined} hint={candidates.length === 0 ? t("noCandidates") : t("candidates", { n: candidates.length })}>
              <Select value={candidateKey} onChange={(e) => pick(e.target.value)}>
                <option value="">—</option>
                {candidates.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.label}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("fullName")} required error={touched ? errors.fullName : undefined} className="sm:col-span-2">
              <Input dir="auto" value={fullName} onChange={(e) => setFullName(e.target.value)} />
            </Field>
            <Field label={t("email")} required error={touched ? errors.email : undefined}>
              <Input type="email" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" />
            </Field>
            <Field label={t("phone")}>
              <Input type="tel" dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </Field>
            <Field label={t("locale")}>
              <Select value={locale} onChange={(e) => setLocale(LOCALES.find((x) => x.code === e.target.value)?.code ?? "fr")}>
                {LOCALES.map((x) => (
                  <option key={x.code} value={x.code}>
                    {x.label}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <div>
            <h4 className="mb-2 text-sm font-semibold text-ink-900">{t("roles")}</h4>
            <RoleAssignmentsEditor value={roles} onChange={setRoles} showErrors={touched} />
            {touched && errors.roles && <p className="mt-2 text-xs font-medium text-rose-600">{errors.roles}</p>}
          </div>
          <ScopePreview user={{ fullName, roleAssignments: roles, active: true }} />
        </div>
      )}
    </Sheet>
  );
}

/** One-time display of a generated password. */
export function PasswordReveal({ password, email }: { password: string; email: string }) {
  const t = useTranslations("org.accountNew");
  return (
    <div className="flex flex-col items-center gap-4 py-4 text-center">
      <span className="flex size-14 items-center justify-center rounded-3xl bg-emerald-50 text-emerald-600">
        <ShieldCheck className="size-7" />
      </span>
      <p className="max-w-sm text-sm text-ink-600">{t("passwordOnce")}</p>
      <div className="w-full max-w-sm rounded-2xl bg-ink-900 p-4 text-white">
        <div className="text-xs text-white/60" dir="ltr">
          {email}
        </div>
        <div className="mt-1 flex items-center justify-center gap-2 font-mono text-xl font-bold tracking-wider" dir="ltr">
          <KeyRound className="size-5 text-brand-300" /> {password}
        </div>
      </div>
      <Button
        variant="secondary"
        onClick={() => {
          void navigator.clipboard.writeText(`${email}\n${password}`).then(() => toast.success(t("copied")));
        }}
      >
        <Copy /> {t("copy")}
      </Button>
    </div>
  );
}
