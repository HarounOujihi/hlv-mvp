"use client";

import { BellRing, Check, Copy, Lightbulb, Megaphone, PenLine, Play, RotateCcw, Send, Terminal, Timer } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { useTranslations } from "use-intl";
import { LocalizedTextInput } from "@/components/common/controls";
import { PageHeader } from "@/components/common/page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/input";
import { Avatar, ProgressBar, Segmented, Switch } from "@/components/ui/primitives";
import { useUser } from "@/data/auth";
import { useDB, values } from "@/data/store";
import type { AnnouncementCategory, LocalizedText, Notification, RoleKey } from "@/domain/types";
import { demoAnnounce, NOTIFY_TEMPLATES, resolveTarget, runDemoScenario, sendDemoNotification, type DemoTarget, type TemplateId } from "@/features/comms/demo";
import { useEnum, useL, useMessageRef } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { CATEGORIES, CATEGORY_STYLE } from "./shared";

type TargetKind = "user" | "role" | "site" | "all";
type Delay = "0" | "10" | "30";
type StepKey = "announce" | "leave" | "slot" | "certificate" | "kpi" | "urgent";

const ROLES: RoleKey[] = ["employee", "trainer", "learner", "site_manager", "hr_manager", "training_manager", "finance_manager", "executive", "group_admin", "company_contact"];
const SEVERITY_TONE = { info: "info", warning: "warning", critical: "danger" } as const;
/** Mirrors the timings of `runDemoScenario` (seconds). */
const SCENARIO: { at: number; key: StepKey }[] = [
  { at: 0, key: "announce" },
  { at: 10, key: "leave" },
  { at: 20, key: "slot" },
  { at: 32, key: "certificate" },
  { at: 45, key: "kpi" },
  { at: 58, key: "urgent" },
];
const SCENARIO_SECONDS = 60;
const COMMANDS: { key: "notify" | "announce" | "scenario"; code: string }[] = [
  { key: "notify", code: `hlvDemo.notify({ to: "ines.khelifi@hlv.tn", template: "leaveApproved" })` },
  { key: "notify", code: `hlvDemo.notify({ to: "role:trainer", title: "Demo", body: "Hello", severity: "warning" })` },
  { key: "announce", code: `hlvDemo.announce({ title: "Demo", category: "urgent", sites: ["site_hm"], pinned: true })` },
  { key: "scenario", code: `hlvDemo.scenario("ines.khelifi@hlv.tn")` },
];

export function NotifySimulatorPage() {
  const t = useTranslations("news.sim");
  return (
    <div className="mx-auto max-w-6xl animate-fade-in">
      <PageHeader title={t("title")} subtitle={t("subtitle")} />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="flex min-w-0 flex-col gap-6 lg:col-span-2">
          <SendCard />
          <QuickAnnounceCard />
        </div>
        <div className="flex flex-col gap-6">
          <ScenarioCard />
          <HelpCard />
        </div>
      </div>
    </div>
  );
}

function SendCard() {
  const t = useTranslations("news.sim");
  const te = useEnum();
  const l = useL();
  const msg = useMessageRef();
  const db = useDB();
  const user = useUser();
  const accounts = useMemo(
    () => values(db.users).filter((u) => u.active && u.testAccountCode).sort((a, b) => Number(a.testAccountCode?.slice(1)) - Number(b.testAccountCode?.slice(1))),
    [db.users],
  );
  const sites = useMemo(() => values(db.sites), [db.sites]);
  const [kind, setKind] = useState<TargetKind>("user");
  const [userId, setUserId] = useState(() => accounts.find((u) => u.testAccountCode === "A12")?.id ?? user.id);
  const [role, setRole] = useState<RoleKey>("trainer");
  const [siteId, setSiteId] = useState(() => sites[0]?.id ?? "");
  const [template, setTemplate] = useState<TemplateId>("leaveApproved");
  const [title, setTitle] = useState<LocalizedText>({ fr: "" });
  const [body, setBody] = useState<LocalizedText>({ fr: "" });
  const [link, setLink] = useState("");
  const [severity, setSeverity] = useState<Notification["severity"]>("info");
  const [delay, setDelay] = useState<Delay>("0");
  const [touched, setTouched] = useState(false);

  const target: DemoTarget = kind === "all" ? "all" : kind === "user" ? `user:${userId}` : kind === "role" ? `role:${role}` : `site:${siteId}`;
  const targets = useMemo(() => resolveTarget(db, target), [db, target]);
  const customInvalid = template === "custom" && !title.fr.trim();

  const send = () => {
    setTouched(true);
    if (customInvalid || targets.length === 0) return;
    const input =
      template === "custom" ? { to: target, template, title, body: body.fr ? body : undefined, link: link.trim() || undefined, severity } : { to: target, template };
    const fire = () => toast.success(t("sent", { n: sendDemoNotification(input) }));
    const seconds = Number(delay);
    if (seconds === 0) fire();
    else {
      window.setTimeout(fire, seconds * 1000);
      toast.info(t("queued", { s: seconds }));
    }
  };

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle className="flex items-center gap-2">
            <BellRing className="size-5 text-brand-600" />
            {t("title")}
          </CardTitle>
          <CardDescription>{t("subtitle")}</CardDescription>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        <section className="flex flex-col gap-3">
          <h3 className="text-sm font-semibold text-ink-900">{t("target.title")}</h3>
          <Segmented<TargetKind>
            className="w-full"
            value={kind}
            onChange={setKind}
            options={(["user", "role", "site", "all"] as const).map((k) => ({ value: k, label: t(`target.${k}`) }))}
          />
          {kind === "user" && (
            <Field label={t("target.account")}>
              <Select value={userId} onChange={(e) => setUserId(e.target.value)}>
                {accounts.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.testAccountCode} · {u.fullName} — {u.email}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          {kind === "role" && (
            <Field label={t("target.roleLabel")}>
              <Select value={role} onChange={(e) => setRole(e.target.value as RoleKey)}>
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {te("role", r)}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          {kind === "site" && (
            <Field label={t("target.siteLabel")}>
              <Select value={siteId} onChange={(e) => setSiteId(e.target.value)}>
                {sites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {l(s.name)}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          <div className="flex items-center gap-3 rounded-xl bg-sand-100 px-3 py-2.5">
            <div className="flex -space-x-2 rtl:space-x-reverse">
              {targets.slice(0, 5).map((u) => (
                <Avatar key={u.id} name={u.fullName} color={u.avatarColor} size="xs" />
              ))}
            </div>
            <span className={cn("text-sm font-semibold", targets.length ? "text-ink-900" : "text-rose-600")} aria-live="polite">
              {t("target.count", { n: targets.length })}
            </span>
          </div>
        </section>

        <section className="flex flex-col gap-3">
          <h3 className="text-sm font-semibold text-ink-900">{t("template.title")}</h3>
          <div className="grid gap-2 sm:grid-cols-2">
            {NOTIFY_TEMPLATES.map((tpl) => (
              <TemplateCard key={tpl.id} selected={template === tpl.id} onSelect={() => setTemplate(tpl.id)} label={t(`templates.${tpl.id}`)} preview={msg(tpl.title)} severity={tpl.severity} />
            ))}
            <TemplateCard selected={template === "custom"} onSelect={() => setTemplate("custom")} label={t("template.custom")} preview={t("template.customHint")} icon={<PenLine className="size-4" />} />
          </div>
          {template === "custom" && (
            <div className="flex flex-col gap-3 rounded-xl bg-sand-100/70 p-3 animate-fade-in">
              <div>
                <LocalizedTextInput label={t("custom.title")} required value={title} onChange={setTitle} />
                {touched && customInvalid && <p className="mt-1 text-xs font-medium text-rose-600">{t("customRequired")}</p>}
              </div>
              <LocalizedTextInput label={t("custom.body")} multiline value={body} onChange={setBody} />
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={t("custom.link")}>
                  <Input dir="ltr" value={link} onChange={(e) => setLink(e.target.value)} placeholder="/news/" />
                </Field>
                <Field label={t("custom.severity")}>
                  <Segmented<Notification["severity"]>
                    className="w-full"
                    value={severity}
                    onChange={setSeverity}
                    options={(["info", "warning", "critical"] as const).map((s) => ({ value: s, label: te("severity", s) }))}
                  />
                </Field>
              </div>
            </div>
          )}
        </section>

        <section className="flex flex-col gap-3">
          <h3 className="flex items-center gap-1.5 text-sm font-semibold text-ink-900">
            <Timer className="size-4" />
            {t("delay.title")}
          </h3>
          <Segmented<Delay>
            value={delay}
            onChange={setDelay}
            options={[
              { value: "0", label: t("delay.now") },
              { value: "10", label: t("delay.s10") },
              { value: "30", label: t("delay.s30") },
            ]}
          />
        </section>
        {touched && targets.length === 0 && <p className="text-sm font-medium text-rose-600">{t("noRecipients")}</p>}
      </CardContent>
      <CardFooter className="justify-end">
        <Button size="lg" variant="accent" onClick={send} disabled={targets.length === 0} className="w-full sm:w-auto">
          <Send /> {t("send")}
        </Button>
      </CardFooter>
    </Card>
  );
}

function TemplateCard({ selected, onSelect, label, preview, severity, icon }: { selected: boolean; onSelect: () => void; label: string; preview: string; severity?: Notification["severity"]; icon?: ReactNode }) {
  const te = useEnum();
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={cn(
        "flex min-h-16 flex-col items-start gap-1 rounded-xl p-3 text-start ring-1 ring-inset transition-all active:scale-[0.99]",
        selected ? "bg-brand-50 ring-2 ring-brand-500" : "bg-white ring-ink-200 hover:bg-ink-50",
      )}
    >
      <span className="flex w-full items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-sm font-semibold text-ink-900">
          {icon}
          {label}
        </span>
        {severity && <Badge tone={SEVERITY_TONE[severity]}>{te("severity", severity)}</Badge>}
        {selected && !severity && <Check className="size-4 text-brand-600" />}
      </span>
      <span className="line-clamp-1 text-xs text-ink-500">{preview}</span>
    </button>
  );
}

function QuickAnnounceCard() {
  const t = useTranslations("news.sim.quick");
  const tn = useTranslations("news");
  const tl = useTranslations("news.card");
  const l = useL();
  const router = useRouter();
  const user = useUser();
  const sites = values(useDB().sites);
  const [title, setTitle] = useState<LocalizedText>({ fr: "" });
  const [body, setBody] = useState<LocalizedText>({ fr: "" });
  const [category, setCategory] = useState<AnnouncementCategory>("info");
  const [site, setSite] = useState("all");
  const [pinned, setPinned] = useState(false);
  const [touched, setTouched] = useState(false);
  const invalid = !title.fr.trim();

  const publish = () => {
    setTouched(true);
    if (invalid) return;
    const id = demoAnnounce({ title, body: body.fr ? body : undefined, category, sites: site === "all" ? "all" : [site], pinned, authorId: user.id });
    toast.success(t("done"), { action: { label: t("open"), onClick: () => router.push(`/news/view/?id=${id}`) } });
    setTitle({ fr: "" });
    setBody({ fr: "" });
    setTouched(false);
  };

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle className="flex items-center gap-2">
            <Megaphone className="size-5 text-accent-600" />
            {t("title")}
          </CardTitle>
          <CardDescription>{t("description")}</CardDescription>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div>
          <LocalizedTextInput label={t("titleField")} required value={title} onChange={setTitle} />
          {touched && invalid && <p className="mt-1 text-xs font-medium text-rose-600">{tn("compose.errors.title")}</p>}
        </div>
        <LocalizedTextInput label={t("bodyField")} multiline value={body} onChange={setBody} />
        <Field label={t("category")}>
          <div className="scrollbar-none -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
            {CATEGORIES.map((c) => {
              const s = CATEGORY_STYLE[c];
              const Icon = s.icon;
              const on = category === c;
              return (
                <button
                  key={c}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setCategory(c)}
                  className={cn("inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium ring-1 ring-inset", on ? s.chip + " ring-2" : "bg-white text-ink-600 ring-ink-200")}
                >
                  <Icon className="size-4" />
                  {tn(`category.${c}`)}
                </button>
              );
            })}
          </div>
        </Field>
        <div className="grid gap-3 sm:grid-cols-2 sm:items-end">
          <Field label={t("sites")}>
            <Select value={site} onChange={(e) => setSite(e.target.value)}>
              <option value="all">{tl("allGroup")}</option>
              {sites.map((s) => (
                <option key={s.id} value={s.id}>
                  {l(s.name)}
                </option>
              ))}
            </Select>
          </Field>
          <label className="flex h-11 cursor-pointer items-center justify-between gap-3 rounded-xl px-3 ring-1 ring-inset ring-ink-200">
            <span className="text-sm font-medium text-ink-800">{t("pinned")}</span>
            <Switch checked={pinned} onCheckedChange={setPinned} />
          </label>
        </div>
      </CardContent>
      <CardFooter className="justify-end">
        <Button onClick={publish} className="w-full sm:w-auto">
          <Megaphone /> {t("send")}
        </Button>
      </CardFooter>
    </Card>
  );
}

function ScenarioCard() {
  const t = useTranslations("news.sim.scenario");
  const user = useUser();
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const running = startedAt != null && elapsed < SCENARIO_SECONDS;

  useEffect(() => {
    if (startedAt == null) return;
    const id = window.setInterval(() => {
      const s = (performance.now() - startedAt) / 1000;
      setElapsed(s);
      if (s >= SCENARIO_SECONDS) window.clearInterval(id);
    }, 250);
    return () => window.clearInterval(id);
  }, [startedAt]);

  const run = () => {
    runDemoScenario(user.id);
    setElapsed(0);
    setStartedAt(performance.now());
    toast.info(t("started"));
  };

  return (
    <Card className="overflow-hidden">
      <div className="bg-gradient-to-br from-brand-600 to-brand-800 p-5 text-white">
        <h3 className="flex items-center gap-2 text-lg font-bold">
          <Play className="size-5" />
          {t("title")}
        </h3>
        <p className="mt-1 text-sm text-white/80">{t("description")}</p>
        <Button size="lg" variant="accent" onClick={run} className="mt-4 w-full">
          {startedAt == null ? <Play /> : <RotateCcw />}
          {running ? t("running") : startedAt == null ? t("run") : t("restart")}
        </Button>
      </div>
      <CardContent>
        {startedAt != null && (
          <div className="mb-4 flex items-center gap-3">
            <ProgressBar value={elapsed / SCENARIO_SECONDS} tone={running ? "accent" : "success"} />
            <span className="w-12 shrink-0 text-end text-xs font-semibold tabular text-ink-600" dir="ltr">
              {Math.min(SCENARIO_SECONDS, Math.floor(elapsed))} s
            </span>
          </div>
        )}
        <ol className="relative flex flex-col">
          {SCENARIO.map((s, i) => {
            const done = startedAt != null && elapsed >= s.at;
            const current = done && (SCENARIO[i + 1] ? elapsed < (SCENARIO[i + 1]?.at ?? 0) : running);
            return (
              <li key={s.key} className="relative flex gap-3 pb-4 last:pb-0">
                {i < SCENARIO.length - 1 && <span className={cn("absolute start-[11px] top-6 h-[calc(100%-16px)] w-0.5", done ? "bg-brand-400" : "bg-ink-100")} />}
                <span
                  className={cn(
                    "relative flex size-6 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ring-4 ring-white transition-colors",
                    done ? "bg-brand-600 text-white" : "bg-ink-100 text-ink-500",
                    current && "animate-pulse",
                  )}
                >
                  {done ? <Check className="size-3.5" /> : i + 1}
                </span>
                <span className="flex flex-1 items-center justify-between gap-2 pt-0.5">
                  <span className={cn("text-sm", done ? "font-semibold text-ink-900" : "text-ink-600")}>{t(`steps.${s.key}`)}</span>
                  <span className="text-xs tabular text-ink-400" dir="ltr">
                    +{s.at} s
                  </span>
                </span>
              </li>
            );
          })}
        </ol>
        {startedAt != null && !running && <p className="mt-4 rounded-xl bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-700">{t("done")}</p>}
      </CardContent>
    </Card>
  );
}

function HelpCard() {
  const t = useTranslations("news.sim.help");
  const ta = useTranslations("common.actions");
  const [copied, setCopied] = useState<number | null>(null);
  const copy = (i: number, code: string) => {
    void navigator.clipboard.writeText(code).then(() => {
      setCopied(i);
      toast.success(ta("copied"));
      window.setTimeout(() => setCopied((c) => (c === i ? null : c)), 1500);
    });
  };
  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle className="flex items-center gap-2">
            <Terminal className="size-5 text-ink-700" />
            {t("title")}
          </CardTitle>
          <CardDescription>{t("description")}</CardDescription>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {COMMANDS.map((c, i) => (
          <div key={i}>
            <div className="mb-1 text-xs font-medium text-ink-500">{t(c.key)}</div>
            <div className="flex items-stretch gap-1 overflow-hidden rounded-xl bg-ink-900 ps-3" dir="ltr">
              <code className="scrollbar-thin flex-1 overflow-x-auto whitespace-nowrap py-2.5 font-mono text-xs text-emerald-300">{c.code}</code>
              <button type="button" onClick={() => copy(i, c.code)} aria-label={ta("copy")} className="flex w-11 shrink-0 items-center justify-center text-ink-300 hover:bg-white/10 hover:text-white">
                {copied === i ? <Check className="size-4 text-emerald-400" /> : <Copy className="size-4" />}
              </button>
            </div>
          </div>
        ))}
        <p className="mt-1 flex gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-inset ring-amber-200">
          <Lightbulb className="size-4 shrink-0" />
          {t("tip")}
        </p>
      </CardContent>
    </Card>
  );
}
