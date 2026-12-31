"use client";

import { CalendarClock, ChevronLeft, ChevronRight, Eye, FileText, Globe2, Send, Users } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { useTranslations } from "use-intl";
import { LocalizedTextInput, Stepper } from "@/components/common/controls";
import { ForbiddenState, NotFoundState, PageHeader } from "@/components/common/page";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/input";
import { Avatar, Segmented, Switch } from "@/components/ui/primitives";
import { Sheet, useIsDesktop } from "@/components/ui/sheet";
import { commit, newId, recordAudit } from "@/data/actions";
import { useUser } from "@/data/auth";
import { useDB, values } from "@/data/store";
import { primaryRole, sitesFor } from "@/domain/permissions";
import { canManage, canTarget, recipients } from "@/domain/rules/audience";
import type { Announcement, AnnouncementCategory, Audience, DepartmentKind, Id, LocalizedText, RoleKey, User } from "@/domain/types";
import { now, nowISO, useNow } from "@/lib/clock";
import { atLocal, localParts, minutesOf } from "@/lib/dates";
import { useEnum, useFmt, useL } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { publishInDraft } from "@/features/comms/publish";
import { AnnouncementCard } from "./card";
import { CATEGORIES, CATEGORY_STYLE } from "./shared";

const ROLES: RoleKey[] = ["employee", "trainer", "learner", "site_manager", "hr_manager", "training_manager", "finance_manager", "executive", "group_admin", "company_contact"];
const DEPARTMENTS: DepartmentKind[] = ["direction", "rh", "formation", "administration", "restauration", "evenementiel", "technique", "pedagogie", "autre"];

type Mode = "now" | "schedule" | "draft" | "update";
type ErrorKey = "title" | "body" | "sites" | "roles" | "scope" | "event" | "eventTime" | "schedule" | "expiry";

interface FormState {
  title: LocalizedText;
  body: LocalizedText;
  category: AnnouncementCategory;
  priority: Announcement["priority"];
  pinned: boolean;
  requireAck: boolean;
  hasEvent: boolean;
  eventDate: string;
  eventStart: string;
  eventEnd: string;
  eventLocation: LocalizedText;
  hasExpiry: boolean;
  expiryDate: string;
  expiryTime: string;
  sites: Audience["sites"];
  roles: Audience["roles"];
  departmentKinds: DepartmentKind[];
  mode: Mode;
  schedDate: string;
  schedTime: string;
}

const STEP_ERRORS: ErrorKey[][] = [["title", "body", "event", "eventTime"], ["sites", "roles", "scope"], ["schedule", "expiry"]];

function initialState(user: User, ann: Announcement | undefined): FormState {
  const later = localParts(now() + 60 * 60_000);
  const week = localParts(now() + 7 * 86_400_000);
  const scope = sitesFor(user, "announcement.publish");
  const sched = ann?.scheduledFor ? localParts(Date.parse(ann.scheduledFor)) : later;
  const exp = ann?.expiresAt ? localParts(Date.parse(ann.expiresAt)) : week;
  return {
    title: ann?.title ?? { fr: "" },
    body: ann?.body ?? { fr: "" },
    category: ann?.category ?? "info",
    priority: ann?.priority ?? "normal",
    pinned: ann?.pinned ?? false,
    requireAck: ann?.requireAck ?? false,
    hasEvent: !!ann?.event,
    eventDate: ann?.event?.date ?? week.date,
    eventStart: ann?.event?.start ?? "",
    eventEnd: ann?.event?.end ?? "",
    eventLocation: ann?.event?.location ?? { fr: "" },
    hasExpiry: !!ann?.expiresAt,
    expiryDate: exp.date,
    expiryTime: exp.time,
    sites: ann?.audience.sites ?? (scope === "all" ? "all" : [...scope]),
    roles: ann?.audience.roles ?? "all",
    departmentKinds: ann?.audience.departmentKinds ?? [],
    mode: ann?.status === "published" ? "update" : ann?.status === "scheduled" ? "schedule" : "now",
    schedDate: sched.date,
    schedTime: sched.time,
  };
}

export function NewsComposePage() {
  const id = useSearchParams().get("id");
  const db = useDB();
  const user = useUser();
  const ann = id ? db.announcements[id] : undefined;
  const allowed = !ann || canManage(user, ann);
  const audited = useRef(false);

  useEffect(() => {
    if (!ann || allowed || audited.current) return;
    audited.current = true;
    recordAudit(user, { action: "access.denied", entityType: "announcement", entityId: ann.id, siteId: ann.siteId ?? undefined, meta: { attempted: "announcement.update" } });
  }, [ann, allowed, user]);

  if (id && !ann) return <NotFoundState backHref="/news/" />;
  if (!allowed) return <ForbiddenState />;
  return <Composer key={id ?? "new"} existing={ann} user={user} />;
}

function Composer({ existing, user }: { existing: Announcement | undefined; user: User }) {
  const t = useTranslations("news.compose");
  const tn = useTranslations("news");
  const te = useEnum();
  const f = useFmt();
  const l = useL();
  const db = useDB();
  const router = useRouter();
  const desktop = useIsDesktop();
  const nowMs = useNow(15_000);
  const [form, setForm] = useState<FormState>(() => initialState(user, existing));
  const [step, setStep] = useState(0);
  const [touched, setTouched] = useState<boolean[]>([false, false, false]);
  const [listOpen, setListOpen] = useState(false);
  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((s) => ({ ...s, [key]: value }));

  const { scope, sites } = useMemo(() => {
    const sc = sitesFor(user, "announcement.publish");
    return { scope: sc, sites: values(db.sites).filter((s) => s.status === "active" && (sc === "all" || sc.has(s.id))) };
  }, [db.sites, user]);
  const authorId = existing?.authorId ?? user.id;
  const audience: Audience = useMemo(
    () => ({ sites: form.sites, roles: form.roles, ...(form.departmentKinds.length ? { departmentKinds: form.departmentKinds } : {}) }),
    [form.sites, form.roles, form.departmentKinds],
  );
  const reach = useMemo(() => recipients(db, audience).filter((u) => u.id !== authorId), [db, audience, authorId]);

  const errors = useMemo(() => {
    const e = new Set<ErrorKey>();
    if (!form.title.fr.trim()) e.add("title");
    if (!form.body.fr.trim()) e.add("body");
    if (form.hasEvent && (!form.eventDate || !form.eventLocation.fr.trim())) e.add("event");
    if (form.hasEvent && form.eventStart && form.eventEnd && minutesOf(form.eventEnd) <= minutesOf(form.eventStart)) e.add("eventTime");
    if (Array.isArray(form.sites) && form.sites.length === 0) e.add("sites");
    if (Array.isArray(form.roles) && form.roles.length === 0) e.add("roles");
    if (!e.has("sites") && !canTarget(user, audience)) e.add("scope");
    if (form.mode === "schedule" && !(form.schedDate && form.schedTime && Date.parse(atLocal(form.schedDate, form.schedTime)) > nowMs)) e.add("schedule");
    if (form.hasExpiry && !(form.expiryDate && form.expiryTime && Date.parse(atLocal(form.expiryDate, form.expiryTime)) > nowMs)) e.add("expiry");
    return e;
  }, [form, audience, user, nowMs]);
  const stepErrors = (i: number) => (touched[i] ? STEP_ERRORS[i]?.filter((k) => errors.has(k)) ?? [] : []);
  const err = (k: ErrorKey) => (touched.some((v, i) => v && STEP_ERRORS[i]?.includes(k)) && errors.has(k) ? t(`errors.${k}`) : undefined);

  const preview: Announcement = {
    id: "preview",
    title: form.title.fr ? form.title : { fr: t("previewEmptyTitle") },
    body: form.body.fr ? form.body : { fr: t("previewEmptyBody") },
    category: form.category,
    priority: form.priority,
    pinned: form.pinned,
    audience,
    authorId,
    siteId: null,
    status: "published",
    publishedAt: new Date(nowMs).toISOString(),
    requireAck: form.requireAck,
    event: form.hasEvent && form.eventDate ? { date: form.eventDate, start: form.eventStart || undefined, end: form.eventEnd || undefined, location: form.eventLocation } : undefined,
    reads: {},
    acks: {},
    reactions: {},
    createdAt: new Date(nowMs).toISOString(),
  };

  const next = () => {
    setTouched((s) => s.map((v, i) => (i === step ? true : v)));
    if (STEP_ERRORS[step]?.some((k) => errors.has(k))) return;
    setStep((s) => Math.min(2, s + 1));
  };

  const submit = () => {
    setTouched([true, true, true]);
    const failing = STEP_ERRORS.findIndex((keys) => keys.some((k) => errors.has(k)));
    if (failing >= 0) {
      setStep(failing);
      const first = STEP_ERRORS[failing]?.find((k) => errors.has(k));
      if (first) toast.error(t(`errors.${first}`));
      return;
    }
    const at = nowISO();
    const id = existing?.id ?? newId("ann");
    const siteId = form.sites === "all" ? null : (form.sites[0] ?? null);
    const mode = form.mode;
    const record: Announcement = {
      id,
      title: form.title,
      body: form.body,
      category: form.category,
      priority: form.category === "urgent" ? "important" : form.priority,
      pinned: form.pinned,
      audience,
      authorId,
      siteId,
      status: mode === "update" && existing ? existing.status : mode === "schedule" ? "scheduled" : "draft",
      scheduledFor: mode === "schedule" ? new Date(atLocal(form.schedDate, form.schedTime)).toISOString() : undefined,
      publishedAt: existing?.publishedAt,
      expiresAt: form.hasExpiry ? new Date(atLocal(form.expiryDate, form.expiryTime)).toISOString() : undefined,
      requireAck: form.requireAck,
      event: preview.event,
      reads: existing?.reads ?? {},
      acks: existing?.acks ?? {},
      reactions: existing?.reactions ?? {},
      createdAt: existing?.createdAt ?? at,
    };
    const action = mode === "now" ? "announcement.publish" : mode === "schedule" ? "announcement.schedule" : existing ? "announcement.update" : "announcement.create";
    const res = commit(
      user,
      {
        perm: "announcement.publish",
        action,
        entityType: "announcement",
        entityId: id,
        siteId: siteId ?? undefined,
        before: existing ? { status: existing.status, title: existing.title.fr } : undefined,
        after: { status: mode === "now" ? "published" : record.status, title: record.title.fr, audience },
        meta: mode === "now" || mode === "schedule" ? { recipients: reach.length } : undefined,
      },
      (d) => {
        d.announcements[id] = record;
        if (mode === "now") publishInDraft(d, id, at);
      },
    );
    if (!res.ok) {
      toast.error(t("toast.forbidden"));
      return;
    }
    if (mode === "now") toast.success(t("toast.published", { n: reach.length }));
    else if (mode === "schedule" && record.scheduledFor) toast.success(t("toast.scheduled", { date: f.dateTime(record.scheduledFor) }));
    else if (mode === "draft") toast.success(t("toast.draft"));
    else toast.success(t("toast.updated"));
    router.push(`/news/view/?id=${id}`);
  };

  const toggle = <T extends string>(list: "all" | T[], v: T): T[] => {
    const arr = list === "all" ? [] : list;
    return arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v];
  };

  // ───────── Sections ─────────
  const contentSection = (
    <div className="flex flex-col gap-5">
      <div>
        <LocalizedTextInput label={t("fields.title")} required value={form.title} onChange={(v) => set("title", v)} />
        {err("title") && <p className="mt-1 text-xs font-medium text-rose-600">{err("title")}</p>}
      </div>
      <div>
        <LocalizedTextInput label={t("fields.body")} required multiline value={form.body} onChange={(v) => set("body", v)} />
        <p className={cn("mt-1 text-xs", err("body") ? "font-medium text-rose-600" : "text-ink-500")}>{err("body") ?? t("fields.bodyHint")}</p>
      </div>
      <Field label={t("fields.category")}>
        <div className="grid grid-cols-3 gap-2">
          {CATEGORIES.map((c) => {
            const s = CATEGORY_STYLE[c];
            const Icon = s.icon;
            const on = form.category === c;
            return (
              <button
                key={c}
                type="button"
                aria-pressed={on}
                onClick={() => set("category", c)}
                className={cn("flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl p-2 text-xs font-semibold ring-1 ring-inset transition-all", on ? s.chip + " ring-2" : "bg-white text-ink-600 ring-ink-200 hover:bg-ink-50")}
              >
                <Icon className="size-5" />
                {tn(`category.${c}`)}
              </button>
            );
          })}
        </div>
      </Field>
      {form.category !== "urgent" && (
        <Field label={t("fields.priority")}>
          <Segmented<Announcement["priority"]>
            value={form.priority}
            onChange={(v) => set("priority", v)}
            options={[
              { value: "normal", label: tn("priority.normal") },
              { value: "important", label: tn("priority.important") },
            ]}
          />
        </Field>
      )}
      <ToggleRow label={t("fields.pinned")} hint={t("fields.pinnedHint")} checked={form.pinned} onChange={(v) => set("pinned", v)} />
      <ToggleRow label={t("fields.requireAck")} hint={t("fields.requireAckHint")} checked={form.requireAck} onChange={(v) => set("requireAck", v)} />
      <ToggleRow label={t("fields.event")} hint={t("fields.eventHint")} checked={form.hasEvent} onChange={(v) => set("hasEvent", v)}>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <Field label={t("fields.eventDate")} className="col-span-2 sm:col-span-1">
            <Input type="date" dir="ltr" value={form.eventDate} onChange={(e) => set("eventDate", e.target.value)} />
          </Field>
          <Field label={t("fields.eventStart")}>
            <Input type="time" dir="ltr" value={form.eventStart} onChange={(e) => set("eventStart", e.target.value)} />
          </Field>
          <Field label={t("fields.eventEnd")}>
            <Input type="time" dir="ltr" value={form.eventEnd} onChange={(e) => set("eventEnd", e.target.value)} />
          </Field>
        </div>
        <LocalizedTextInput label={t("fields.eventLocation")} required value={form.eventLocation} onChange={(v) => set("eventLocation", v)} />
        {(err("event") ?? err("eventTime")) && <p className="text-xs font-medium text-rose-600">{err("event") ?? err("eventTime")}</p>}
      </ToggleRow>
    </div>
  );

  const chip = (on: boolean) =>
    cn("inline-flex h-10 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium ring-1 ring-inset transition-all", on ? "bg-brand-600 text-white ring-brand-600 shadow-sm" : "bg-white text-ink-700 ring-ink-200 hover:bg-ink-50");

  const audienceSection = (
    <div className="flex flex-col gap-5">
      <Field label={t("audience.sites")} hint={scope === "all" ? undefined : t("audience.scopeHint")} error={err("sites") ?? err("scope")}>
        <div className="flex flex-wrap gap-2">
          {scope === "all" && (
            <button type="button" className={chip(form.sites === "all")} aria-pressed={form.sites === "all"} onClick={() => set("sites", "all")}>
              <Globe2 className="size-4" />
              {t("audience.allGroup")}
            </button>
          )}
          {sites.map((s) => {
            const on = Array.isArray(form.sites) && form.sites.includes(s.id);
            return (
              <button key={s.id} type="button" className={chip(on)} aria-pressed={on} onClick={() => set("sites", toggle(form.sites, s.id))}>
                <span className="size-2.5 rounded-full ring-2 ring-white" style={{ background: s.color }} />
                {l(s.name)}
              </button>
            );
          })}
        </div>
      </Field>
      <Field label={t("audience.roles")} error={err("roles")}>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={chip(form.roles === "all")} aria-pressed={form.roles === "all"} onClick={() => set("roles", "all")}>
            {t("audience.allRoles")}
          </button>
          {ROLES.map((r) => {
            const on = Array.isArray(form.roles) && form.roles.includes(r);
            return (
              <button key={r} type="button" className={chip(on)} aria-pressed={on} onClick={() => set("roles", toggle(form.roles, r))}>
                {te("role", r)}
              </button>
            );
          })}
        </div>
      </Field>
      <Field label={t("audience.departments")} hint={t("audience.departmentsHint")}>
        <div className="flex flex-wrap gap-2">
          {DEPARTMENTS.map((k) => {
            const on = form.departmentKinds.includes(k);
            return (
              <button key={k} type="button" className={chip(on)} aria-pressed={on} onClick={() => set("departmentKinds", toggle(form.departmentKinds, k))}>
                {te("departmentKind", k)}
              </button>
            );
          })}
        </div>
      </Field>
      <RecipientsBox users={reach} onOpen={() => setListOpen(true)} />
    </div>
  );

  const modes: Mode[] = existing?.status === "published" ? ["update"] : ["now", "schedule", "draft"];
  const modeIcons: Record<Mode, ReactNode> = { now: <Send />, schedule: <CalendarClock />, draft: <FileText />, update: <Send /> };
  const publishSection = (
    <div className="flex flex-col gap-5">
      {modes.length > 1 && (
        <Field label={t("publish.mode")}>
          <Segmented<Mode> className="w-full" value={form.mode} onChange={(v) => set("mode", v)} options={modes.map((m) => ({ value: m, label: t(`publish.${m}`), icon: modeIcons[m] }))} />
        </Field>
      )}
      {form.mode === "schedule" ? (
        <div className="flex flex-col gap-2 rounded-xl bg-sky-50/70 p-3 ring-1 ring-inset ring-sky-100">
          <div className="grid grid-cols-2 gap-2">
            <Field label={t("publish.scheduleDate")}>
              <Input type="date" dir="ltr" value={form.schedDate} onChange={(e) => set("schedDate", e.target.value)} />
            </Field>
            <Field label={t("publish.scheduleTime")}>
              <Input type="time" dir="ltr" value={form.schedTime} onChange={(e) => set("schedTime", e.target.value)} />
            </Field>
          </div>
          <p className={cn("text-xs", err("schedule") ? "font-medium text-rose-600" : "text-sky-800")}>{err("schedule") ?? t("publish.scheduleHint", { now: f.dateTime(nowMs) })}</p>
        </div>
      ) : (
        <p className="rounded-xl bg-sand-100 p-3 text-sm text-ink-600">{t(`publish.${form.mode === "now" ? "nowHint" : form.mode === "draft" ? "draftHint" : "updateHint"}`)}</p>
      )}
      <ToggleRow label={t("fields.expiry")} hint={t("fields.expiryHint")} checked={form.hasExpiry} onChange={(v) => set("hasExpiry", v)}>
        <div className="grid grid-cols-2 gap-2">
          <Field label={t("fields.expiresDate")}>
            <Input type="date" dir="ltr" value={form.expiryDate} onChange={(e) => set("expiryDate", e.target.value)} />
          </Field>
          <Field label={t("fields.expiresTime")}>
            <Input type="time" dir="ltr" value={form.expiryTime} onChange={(e) => set("expiryTime", e.target.value)} />
          </Field>
        </div>
        {err("expiry") && <p className="text-xs font-medium text-rose-600">{err("expiry")}</p>}
      </ToggleRow>
      {desktop && <RecipientsBox users={reach} onOpen={() => setListOpen(true)} compact />}
    </div>
  );

  const submitButton = (
    <Button size="lg" variant={form.mode === "now" ? "accent" : "primary"} onClick={submit} className="flex-1 lg:flex-none">
      {modeIcons[form.mode]} {t(`submit.${form.mode}`)}
    </Button>
  );

  const steps = [t("steps.content"), t("steps.audience"), t("steps.publish")];
  const sections = [contentSection, audienceSection, publishSection];

  return (
    <div className="mx-auto max-w-6xl animate-fade-in">
      <PageHeader backHref={existing ? `/news/view/?id=${existing.id}` : "/news/"} title={existing ? t("titleEdit") : t("titleNew")} subtitle={t("subtitle")} />
      {desktop ? (
        <div className="grid grid-cols-[minmax(0,1fr)_24rem] gap-6">
          <div className="flex flex-col gap-4">
            {sections.map((s, i) => (
              <Card key={i}>
                <CardContent className="sm:p-6">
                  <h2 className="mb-4 flex items-center gap-2 text-base font-semibold text-ink-900">
                    <span className="flex size-6 items-center justify-center rounded-full bg-brand-100 text-xs font-bold text-brand-700">{i + 1}</span>
                    {steps[i]}
                  </h2>
                  {s}
                </CardContent>
              </Card>
            ))}
          </div>
          <div className="sticky top-4 flex h-fit flex-col gap-4">
            <PreviewPane preview={preview} userId={user.id} nowMs={nowMs} />
            {submitButton}
            {stepErrors(0).length + stepErrors(1).length + stepErrors(2).length > 0 && (
              <p className="text-center text-xs font-medium text-rose-600">{t(`errors.${[...stepErrors(0), ...stepErrors(1), ...stepErrors(2)][0] ?? "title"}`)}</p>
            )}
          </div>
        </div>
      ) : (
        <>
          <Stepper steps={steps} current={step} className="mb-4" />
          <Card className="mb-4 animate-slide-up" key={step}>
            <CardContent>
              <h2 className="mb-4 text-base font-semibold text-ink-900">{steps[step]}</h2>
              {sections[step]}
            </CardContent>
          </Card>
          {step === 2 && <PreviewPane preview={preview} userId={user.id} nowMs={nowMs} />}
          <div className="sticky bottom-24 z-20 mt-4 flex gap-2 rounded-2xl bg-white/95 p-2 shadow-lg ring-1 ring-ink-100 backdrop-blur">
            {step > 0 && (
              <Button size="lg" variant="secondary" onClick={() => setStep((s) => s - 1)}>
                <ChevronLeft className="rtl:-scale-x-100" />
              </Button>
            )}
            {step < 2 ? (
              <Button size="lg" className="flex-1" onClick={next}>
                {t(step === 0 ? "steps.audience" : "steps.publish")}
                <ChevronRight className="rtl:-scale-x-100" />
              </Button>
            ) : (
              submitButton
            )}
          </div>
        </>
      )}
      <Sheet open={listOpen} onOpenChange={setListOpen} title={t("audience.listTitle")} description={t("audience.recipients", { n: reach.length })}>
        <RecipientList users={reach} />
      </Sheet>
    </div>
  );
}

function ToggleRow({ label, hint, checked, onChange, children }: { label: string; hint: string; checked: boolean; onChange: (v: boolean) => void; children?: ReactNode }) {
  return (
    <div className={cn("rounded-xl ring-1 ring-inset transition-colors", checked ? "bg-brand-50/40 ring-brand-200" : "ring-ink-100")}>
      <label className="flex min-h-14 cursor-pointer items-center justify-between gap-3 p-3">
        <span>
          <span className="block text-sm font-medium text-ink-900">{label}</span>
          <span className="block text-xs text-ink-500">{hint}</span>
        </span>
        <Switch checked={checked} onCheckedChange={onChange} />
      </label>
      {checked && children && <div className="flex flex-col gap-3 border-t border-ink-100 p-3 animate-fade-in">{children}</div>}
    </div>
  );
}

function RecipientsBox({ users, onOpen, compact }: { users: User[]; onOpen: () => void; compact?: boolean }) {
  const t = useTranslations("news.compose.audience");
  const shown = users.slice(0, compact ? 6 : 10);
  return (
    <div className="flex flex-col gap-3 rounded-2xl bg-gradient-to-br from-brand-50 to-white p-4 ring-1 ring-inset ring-brand-100">
      <div className="flex items-center gap-3">
        <span className="flex size-11 items-center justify-center rounded-xl bg-white text-brand-700 shadow-soft">
          <Users className="size-5" />
        </span>
        <div className="min-w-0">
          <div className="text-lg font-bold text-ink-900" aria-live="polite">
            {t("recipients", { n: users.length })}
          </div>
          {!compact && <div className="text-xs text-ink-500">{t("recipientsHint")}</div>}
        </div>
      </div>
      {users.length > 0 && (
        <div className="flex items-center justify-between gap-2">
          <div className="flex -space-x-2 rtl:space-x-reverse">
            {shown.map((u) => (
              <Avatar key={u.id} name={u.fullName} color={u.avatarColor} size="sm" />
            ))}
            {users.length > shown.length && (
              <span className="inline-flex size-8 items-center justify-center rounded-full bg-ink-100 text-[11px] font-semibold text-ink-600 ring-2 ring-white">+{users.length - shown.length}</span>
            )}
          </div>
          <Button variant="link" size="sm" onClick={onOpen}>
            <Eye /> {t("seeList")}
          </Button>
        </div>
      )}
    </div>
  );
}

function RecipientList({ users }: { users: User[] }) {
  const te = useEnum();
  return (
    <ul className="flex flex-col">
      {users.map((u) => (
        <li key={u.id} className="flex items-center gap-3 border-b border-ink-50 py-2 last:border-0">
          <Avatar name={u.fullName} color={u.avatarColor} size="sm" />
          <span className="min-w-0">
            <span className="block truncate text-sm font-medium text-ink-900">{u.fullName}</span>
            <span className="block truncate text-xs text-ink-500">{te("role", primaryRole(u))}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

function PreviewPane({ preview, userId, nowMs }: { preview: Announcement; userId: Id; nowMs: number }) {
  const t = useTranslations("news.compose");
  return (
    <div>
      <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-ink-500">
        <Eye className="size-3.5" />
        {t("preview")}
      </div>
      <div className="pointer-events-none select-none" aria-hidden>
        <AnnouncementCard ann={preview} userId={userId} nowMs={nowMs} />
      </div>
    </div>
  );
}
