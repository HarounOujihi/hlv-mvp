"use client";

import { Briefcase, Building, GraduationCap, KeyRound, Mail, Phone, Power, RotateCcw, Save, UserCog, UserRound } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { useTranslations } from "use-intl";
import { ConfirmSheet } from "@/components/common/controls";
import { EmptyState, ForbiddenState, InfoList, InfoRow, NotFoundState, PageHeader } from "@/components/common/page";
import { SiteChip } from "@/components/common/status";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/input";
import { Avatar, Segmented, Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/primitives";
import { Sheet } from "@/components/ui/sheet";
import { commit } from "@/data/actions";
import { useUser } from "@/data/auth";
import { useScopedRecord } from "@/data/scoped";
import { useDB } from "@/data/store";
import { rolesOf } from "@/domain/permissions";
import type { Locale, RoleAssignment, User } from "@/domain/types";
import { hashPassword } from "@/lib/hash";
import { LOCALES, useEnum, useFmt, useL } from "@/lib/i18n";
import { PasswordReveal } from "./account-create";
import { assignmentIssues, RoleAssignmentsEditor } from "./role-editor";
import { generatePassword, generateSalt, keepsGroupAdmin, userAuditView, userSites } from "./shared";
import { AuditTimeline, ScopePreview } from "./ui";

export function UserDetailPage() {
  return (
    <Suspense>
      <UserDetail />
    </Suspense>
  );
}

function UserDetail() {
  const id = useSearchParams().get("id");
  const res = useScopedRecord("users", id, "user.manage", userSites);
  if (res.status === "missing") return <NotFoundState backHref="/users/" />;
  if (res.status === "forbidden") return <ForbiddenState />;
  return <UserView account={res.record} />;
}

function UserView({ account }: { account: User }) {
  const t = useTranslations("org.userView");
  const tc = useTranslations("common.labels");
  const te = useEnum();
  const f = useFmt();
  const db = useDB();
  const actor = useUser();
  const [resetOpen, setResetOpen] = useState(false);
  const [revealed, setRevealed] = useState<string | null>(null);
  const [toggleOpen, setToggleOpen] = useState(false);
  const isSelf = actor.id === account.id;

  const resetPassword = () => {
    const password = generatePassword();
    const salt = generateSalt();
    const res = commit(actor, { perm: "user.manage", action: "user.password_reset", entityType: "user", entityId: account.id }, (d) => {
      const u = d.users[account.id];
      if (!u) return;
      u.passwordSalt = salt;
      u.passwordHash = hashPassword(password, salt);
    });
    if (res.ok) setRevealed(password);
  };

  const toggleActive = (reason: string) => {
    if (account.active) {
      if (isSelf) return void toast.error(t("cannotDisableSelf"));
      if (!keepsGroupAdmin(db.users, account.id, { ...account, active: false })) return void toast.error(t("lastAdmin"));
    }
    const res = commit(actor, { perm: "user.manage", action: account.active ? "user.disable" : "user.enable", entityType: "user", entityId: account.id, before: { active: account.active }, after: { active: !account.active }, reason: reason || undefined }, (d) => {
      const u = d.users[account.id];
      if (u) u.active = !account.active;
    });
    if (res.ok) toast.success(account.active ? t("disabledToast") : t("enabledToast"));
  };

  return (
    <div className="animate-fade-in">
      <PageHeader
        backHref="/users/"
        title={
          <span className="flex items-center gap-3">
            <Avatar name={account.fullName} color={account.avatarColor} size="lg" />
            <span className="min-w-0">
              <span className="block truncate">{account.fullName}</span>
              <span className="block truncate text-sm font-normal text-ink-500" dir="ltr">
                {account.email}
              </span>
            </span>
          </span>
        }
        actions={
          <>
            <Button variant="secondary" onClick={() => setResetOpen(true)}>
              <KeyRound /> {t("resetPassword")}
            </Button>
            {account.active ? (
              <Button variant="danger-soft" onClick={() => setToggleOpen(true)} disabled={isSelf}>
                <Power /> {t("disable")}
              </Button>
            ) : (
              <Button variant="soft" onClick={() => setToggleOpen(true)}>
                <RotateCcw /> {t("enable")}
              </Button>
            )}
          </>
        }
      >
        <div className="flex flex-wrap items-center gap-2">
          {account.active ? <Badge tone="success" dot>{t("active")}</Badge> : <Badge tone="danger" dot>{t("disabled")}</Badge>}
          {rolesOf(account).map((r) => (
            <Badge key={r} tone="brand">
              {te("role", r)}
            </Badge>
          ))}
          {account.testAccountCode && <Badge tone="accent">{t("testAccount", { code: account.testAccountCode })}</Badge>}
          <span className="text-xs text-ink-500">{account.lastLoginAt ? t("lastLogin", { when: f.relative(account.lastLoginAt) }) : t("neverLogged")}</span>
        </div>
      </PageHeader>

      <Tabs defaultValue="roles">
        <TabsList>
          <TabsTrigger value="roles">{t("tabs.roles")}</TabsTrigger>
          <TabsTrigger value="profile">{t("tabs.profile")}</TabsTrigger>
          <TabsTrigger value="history">{tc("history")}</TabsTrigger>
        </TabsList>
        <TabsContent value="roles">
          <RolesTab account={account} />
        </TabsContent>
        <TabsContent value="profile">
          <ProfileTab account={account} />
        </TabsContent>
        <TabsContent value="history">
          <HistoryTab account={account} />
        </TabsContent>
      </Tabs>

      <ConfirmSheet open={resetOpen} onOpenChange={setResetOpen} title={t("resetTitle")} description={t("resetBody", { name: account.fullName })} confirmLabel={t("resetPassword")} onConfirm={resetPassword} />
      <Sheet open={!!revealed} onOpenChange={(o) => !o && setRevealed(null)} title={t("newPassword")} size="sm" footer={<Button onClick={() => setRevealed(null)}>{t("done")}</Button>}>
        {revealed && <PasswordReveal password={revealed} email={account.email} />}
      </Sheet>
      <ConfirmSheet
        open={toggleOpen}
        onOpenChange={setToggleOpen}
        title={account.active ? t("disableTitle", { name: account.fullName }) : t("enableTitle", { name: account.fullName })}
        description={account.active ? t("disableBody") : t("enableBody")}
        tone={account.active ? "danger" : "primary"}
        requireReason={account.active}
        confirmLabel={account.active ? t("disable") : t("enable")}
        onConfirm={toggleActive}
      />
    </div>
  );
}

function RolesTab({ account }: { account: User }) {
  const t = useTranslations("org.userView");
  const ta = useTranslations("common.actions");
  const db = useDB();
  const actor = useUser();
  const [draft, setDraft] = useState<RoleAssignment[]>(account.roleAssignments);
  const [touched, setTouched] = useState(false);
  const dirty = JSON.stringify(draft) !== JSON.stringify(account.roleAssignments);

  const save = () => {
    setTouched(true);
    if (assignmentIssues(draft).size > 0) return;
    if (!keepsGroupAdmin(db.users, account.id, { ...account, roleAssignments: draft })) {
      toast.error(t("lastAdmin"));
      return;
    }
    const contact = draft.find((a) => a.role === "company_contact");
    const res = commit(actor, { perm: "user.manage", action: "user.roles_update", entityType: "user", entityId: account.id, before: { roleAssignments: account.roleAssignments }, after: { roleAssignments: draft } }, (d) => {
      const u = d.users[account.id];
      if (!u) return;
      u.roleAssignments = draft;
      if (contact?.scope.companyId) u.companyId = contact.scope.companyId;
    });
    if (res.ok) {
      toast.success(t("rolesSaved"));
      setTouched(false);
    }
  };

  return (
    <div className="grid gap-5 lg:grid-cols-5">
      <div className="lg:col-span-3">
        <RoleAssignmentsEditor value={draft} onChange={setDraft} showErrors={touched} />
      </div>
      <div className="flex flex-col gap-3 lg:col-span-2">
        <div className="lg:sticky lg:top-20">
          <ScopePreview user={{ fullName: account.fullName, roleAssignments: draft, active: account.active }} />
          <div className="mt-3 flex gap-2">
            <Button variant="secondary" disabled={!dirty} onClick={() => setDraft(account.roleAssignments)} className="flex-1">
              {ta("reset")}
            </Button>
            <Button disabled={!dirty} onClick={save} className="flex-1">
              <Save /> {ta("save")}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function ProfileTab({ account }: { account: User }) {
  const t = useTranslations("org.userView");
  const ta = useTranslations("common.actions");
  const tv = useTranslations("common.validation");
  const l = useL();
  const db = useDB();
  const actor = useUser();
  const [fullName, setFullName] = useState(account.fullName);
  const [email, setEmail] = useState(account.email);
  const [phone, setPhone] = useState(account.phone);
  const [locale, setLocale] = useState<Locale>(account.locale);
  const taken = Object.values(db.users).some((u) => u.id !== account.id && u.email.toLowerCase() === email.trim().toLowerCase());
  const emailError = !EMAIL_RE.test(email.trim()) ? tv("email") : taken ? t("emailTaken") : undefined;
  const nameError = fullName.trim().length < 3 ? tv("minLength", { min: 3 }) : undefined;
  const dirty = fullName !== account.fullName || email !== account.email || phone !== account.phone || locale !== account.locale;

  const save = () => {
    if (emailError || nameError) return;
    const after: User = { ...account, fullName: fullName.trim(), email: email.trim().toLowerCase(), phone: phone.trim(), locale };
    const res = commit(actor, { perm: "user.manage", action: "user.update", entityType: "user", entityId: account.id, before: userAuditView(account), after: userAuditView(after) }, (d) => {
      d.users[account.id] = after;
    });
    if (res.ok) toast.success(t("profileSaved"));
  };

  const employee = account.employeeId ? db.employees[account.employeeId] : undefined;
  const trainer = account.trainerId ? db.trainers[account.trainerId] : undefined;
  const learner = account.learnerId ? db.learners[account.learnerId] : undefined;
  const company = account.companyId ? db.companies[account.companyId] : undefined;
  const links: { key: string; icon: ReactNode; label: string; value: ReactNode; href?: string }[] = [];
  if (employee) links.push({ key: "emp", icon: <Briefcase />, label: t("links.employee"), value: <>{`${employee.firstName} ${employee.lastName}`} · <bdi>{employee.matricule}</bdi> · {l(employee.position)}</>, href: `/hr/employees/view/?id=${employee.id}` });
  if (trainer) links.push({ key: "tr", icon: <UserCog />, label: t("links.trainer"), value: `${trainer.firstName} ${trainer.lastName}`, href: `/training/trainer/?id=${trainer.id}` });
  if (learner) links.push({ key: "le", icon: <GraduationCap />, label: t("links.learner"), value: `${learner.firstName} ${learner.lastName}`, href: `/training/learner/?id=${learner.id}` });
  if (company) links.push({ key: "co", icon: <Building />, label: t("links.company"), value: company.name, href: `/training/company/?id=${company.id}` });

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>{t("identity")}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <Field label={t("fullName")} required error={nameError}>
            <Input dir="auto" value={fullName} onChange={(e) => setFullName(e.target.value)} />
          </Field>
          <Field label={t("email")} required error={emailError}>
            <Input type="email" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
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
          <Button className="self-end" disabled={!dirty || !!emailError || !!nameError} onClick={save}>
            <Save /> {ta("save")}
          </Button>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t("linked")}</CardTitle>
        </CardHeader>
        <CardContent>
          {links.length === 0 ? (
            <p className="flex items-center gap-2 text-sm text-ink-500">
              <UserRound className="size-4" /> {t("standalone")}
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {links.map((x) => (
                <li key={x.key}>
                  <Link href={x.href ?? "#"} className="flex items-center gap-3 rounded-xl p-2.5 ring-1 ring-ink-100 transition hover:bg-brand-50/50">
                    <span className="flex size-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600 [&_svg]:size-4">{x.icon}</span>
                    <span className="min-w-0">
                      <span className="block text-xs text-ink-500">{x.label}</span>
                      <span className="block truncate text-sm font-medium text-ink-900">{x.value}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <InfoList className="mt-4">
            <InfoRow label={<Mail className="size-4" />}>
              <bdi>{account.email}</bdi>
            </InfoRow>
            <InfoRow label={<Phone className="size-4" />}>
              <bdi>{account.phone || "—"}</bdi>
            </InfoRow>
            {employee && (
              <InfoRow label={t("site")}>
                <SiteChip siteId={employee.siteId} />
              </InfoRow>
            )}
          </InfoList>
        </CardContent>
      </Card>
    </div>
  );
}

type HistoryMode = "about" | "by";

function HistoryTab({ account }: { account: User }) {
  const t = useTranslations("org.userView");
  const audit = useDB().audit;
  const [mode, setMode] = useState<HistoryMode>("about");
  const entries = useMemo(
    () => Object.values(audit).filter((e) => (mode === "about" ? e.entityType === "user" && e.entityId === account.id : e.actorId === account.id)),
    [audit, account.id, mode],
  );
  return (
    <div className="flex flex-col gap-4">
      <Segmented<HistoryMode> value={mode} onChange={setMode} options={[{ value: "about", label: t("historyAbout") }, { value: "by", label: t("historyBy") }]} className="self-start" />
      {entries.length === 0 ? (
        <EmptyState title={t("noHistory")} />
      ) : (
        <Card>
          <CardContent>
            <AuditTimeline entries={entries.slice(-200)} />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
