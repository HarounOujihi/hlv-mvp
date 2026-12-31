"use client";

import { BellRing, ChevronRight, DatabaseBackup, Flag, Gauge, Newspaper, Palmtree, Pencil, Plus, QrCode, ShieldCheck, Sparkles, Store, Wallet } from "lucide-react";
import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { useTranslations } from "use-intl";
import { LocalizedTextInput } from "@/components/common/controls";
import { EmptyState, PageHeader, Section } from "@/components/common/page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/input";
import { Switch } from "@/components/ui/primitives";
import { Sheet } from "@/components/ui/sheet";
import { commit, newId } from "@/data/actions";
import { useUser } from "@/data/auth";
import { useCollection, useFlags } from "@/data/store";
import { canAccess } from "@/features/nav/routes";
import type { FeatureFlags, KpiDefinition, LeaveType, LocalizedText } from "@/domain/types";
import { useEnum, useFmt, useL } from "@/lib/i18n";
import { cn, groupBy } from "@/lib/utils";
import { DOMAINS, SITE_COLORS } from "./shared";
import { IconTile } from "./ui";

// ───────────── Hub ─────────────
export function SettingsHubPage() {
  const t = useTranslations("org.settings");
  const tn = useTranslations("nav.items");
  const user = useUser();
  const leaveTypes = useCollection("leaveTypes");
  const kpis = useCollection("kpiDefinitions");
  const flags = useFlags();
  const enabled = Object.values(flags).filter(Boolean).length;
  const all: { href: string; icon: ReactNode; tone: "brand" | "violet" | "emerald" | "amber" | "sky"; key: string; title: string; hint: string; meta: string }[] = [
    { href: "/settings/access/", icon: <ShieldCheck />, tone: "violet", key: "access", title: t("hub.access"), hint: t("hub.accessHint"), meta: t("hub.accessMeta") },
    { href: "/settings/leave-types/", icon: <Palmtree />, tone: "emerald", key: "leaveTypes", title: t("hub.leaveTypes"), hint: t("hub.leaveTypesHint"), meta: t("hub.count", { n: Object.keys(leaveTypes).length }) },
    { href: "/settings/kpis/", icon: <Gauge />, tone: "sky", key: "kpis", title: t("hub.kpis"), hint: t("hub.kpisHint"), meta: t("hub.count", { n: Object.keys(kpis).length }) },
    { href: "/settings/flags/", icon: <Flag />, tone: "amber", key: "flags", title: t("hub.flags"), hint: t("hub.flagsHint"), meta: t("hub.flagsMeta", { n: enabled, total: Object.keys(flags).length }) },
    { href: "/settings/demo/", icon: <DatabaseBackup />, tone: "brand", key: "demo", title: t("hub.demo"), hint: t("hub.demoHint"), meta: t("hub.demoMeta") },
    { href: "/settings/notify/", icon: <BellRing />, tone: "violet", key: "notify", title: tn("notifySimulator"), hint: t("hub.notifyHint"), meta: t("hub.notifyMeta") },
    { href: "/news/", icon: <Newspaper />, tone: "emerald", key: "news", title: tn("news"), hint: t("hub.newsHint"), meta: t("hub.newsMeta") },
  ];
  const items = all.filter((it) => canAccess(user, it.href, flags));
  return (
    <div className="animate-fade-in">
      <PageHeader title={t("title")} subtitle={t("subtitle")} />
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {items.map((it) => (
          <li key={it.key}>
            <Link href={it.href} className="group flex h-full items-start gap-4 rounded-2xl bg-white p-4 shadow-card ring-1 ring-ink-100 transition hover:-translate-y-0.5 hover:shadow-float sm:p-5">
              <IconTile tone={it.tone}>{it.icon}</IconTile>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-ink-900">{it.title}</span>
                <span className="mt-0.5 block text-sm text-ink-500">{it.hint}</span>
                <span className="mt-2 block text-xs font-medium text-brand-700">{it.meta}</span>
              </span>
              <ChevronRight className="mt-1 size-5 shrink-0 text-ink-300 transition group-hover:text-brand-600 rtl:-scale-x-100" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ───────────── Feature flags ─────────────
const FLAG_ICONS: Record<keyof FeatureFlags, ReactNode> = { finance: <Wallet />, assistant: <Sparkles />, qrAttendance: <QrCode />, clientPortal: <Store /> };
const FLAG_KEYS: (keyof FeatureFlags)[] = ["finance", "assistant", "qrAttendance", "clientPortal"];

export function SettingsFlagsPage() {
  const t = useTranslations("org.flags");
  const flags = useFlags();
  const user = useUser();
  const toggle = (key: keyof FeatureFlags, on: boolean) => {
    const res = commit(user, { perm: "settings.manage", action: "settings.flag", entityType: "settings", entityId: key, before: { [key]: flags[key] }, after: { [key]: on } }, (d) => {
      d.meta.flags[key] = on;
    });
    if (res.ok) toast.success(on ? t("enabled", { name: t(`items.${key}.title`) }) : t("disabled", { name: t(`items.${key}.title`) }));
  };
  return (
    <div className="mx-auto max-w-3xl animate-fade-in">
      <PageHeader backHref="/settings/" title={t("title")} subtitle={t("subtitle")} />
      <Card className="divide-y divide-ink-100">
        {FLAG_KEYS.map((k) => (
          <label key={k} className="flex cursor-pointer items-start gap-4 p-4 sm:p-5">
            <IconTile tone={flags[k] ? "brand" : "sky"} className={cn(!flags[k] && "bg-ink-100 text-ink-500")}>
              {FLAG_ICONS[k]}
            </IconTile>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2 font-semibold text-ink-900">
                {t(`items.${k}.title`)}
                <Badge tone={flags[k] ? "success" : "neutral"} dot>
                  {flags[k] ? t("on") : t("off")}
                </Badge>
              </span>
              <span className="mt-0.5 block text-sm text-ink-500">{t(`items.${k}.body`)}</span>
            </span>
            <Switch checked={flags[k]} onCheckedChange={(on) => toggle(k, on)} className="mt-1" />
          </label>
        ))}
      </Card>
      <p className="mt-4 text-sm text-ink-500">{t("note")}</p>
    </div>
  );
}

// ───────────── Leave types ─────────────
interface LeaveDraft {
  id: string | null;
  code: string;
  label: LocalizedText;
  paid: boolean;
  countsAgainstBalance: boolean;
  requiresDocument: boolean;
  color: string;
}

export function SettingsLeaveTypesPage() {
  const t = useTranslations("org.leaveTypes");
  const ta = useTranslations("common.actions");
  const tv = useTranslations("common.validation");
  const l = useL();
  const types = useCollection("leaveTypes");
  const requests = useCollection("leaveRequests");
  const user = useUser();
  const [draft, setDraft] = useState<LeaveDraft | null>(null);
  const [touched, setTouched] = useState(false);
  const usage = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of Object.values(requests)) m.set(r.typeId, (m.get(r.typeId) ?? 0) + 1);
    return m;
  }, [requests]);
  const list = Object.values(types).sort((a, b) => a.code.localeCompare(b.code));
  const codeTaken = draft ? list.some((x) => x.id !== draft.id && x.code.toUpperCase() === draft.code.trim().toUpperCase()) : false;
  const errors = draft ? { code: !/^[A-Z0-9]{2,6}$/.test(draft.code.trim()) ? t("codeFormat") : codeTaken ? t("codeTaken") : undefined, label: !draft.label.fr.trim() ? tv("required") : undefined } : {};

  const save = () => {
    setTouched(true);
    if (!draft || errors.code || errors.label) return;
    const fields = { code: draft.code.trim().toUpperCase(), label: draft.label, paid: draft.paid, countsAgainstBalance: draft.countsAgainstBalance, requiresDocument: draft.requiresDocument, color: draft.color };
    const before = draft.id ? types[draft.id] : undefined;
    const id = draft.id ?? newId("lt");
    const after: LeaveType = { id, ...fields };
    const res = commit(user, { perm: "settings.manage", action: before ? "leave_type.update" : "leave_type.create", entityType: "leaveType", entityId: id, before, after }, (d) => {
      d.leaveTypes[id] = after;
    });
    if (res.ok) {
      toast.success(t("saved"));
      setDraft(null);
      setTouched(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl animate-fade-in">
      <PageHeader
        backHref="/settings/"
        title={t("title")}
        subtitle={t("subtitle")}
        actions={
          <Button onClick={() => setDraft({ id: null, code: "", label: { fr: "" }, paid: true, countsAgainstBalance: false, requiresDocument: false, color: SITE_COLORS[list.length % SITE_COLORS.length] ?? "#0f766e" })}>
            <Plus /> {t("new")}
          </Button>
        }
      />
      {list.length === 0 ? (
        <EmptyState icon={<Palmtree />} title={t("empty")} />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {list.map((lt) => (
            <li key={lt.id}>
              <button
                type="button"
                onClick={() => setDraft({ id: lt.id, code: lt.code, label: lt.label, paid: lt.paid, countsAgainstBalance: lt.countsAgainstBalance, requiresDocument: lt.requiresDocument, color: lt.color })}
                className="flex w-full items-start gap-3 rounded-2xl bg-white p-4 text-start shadow-card ring-1 ring-ink-100 transition hover:ring-brand-200"
              >
                <span className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-xl font-mono text-xs font-bold text-white" style={{ background: lt.color }}>
                  <bdi>{lt.code}</bdi>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-start justify-between gap-2">
                    <span className="font-semibold text-ink-900">{l(lt.label)}</span>
                    <Pencil className="size-4 shrink-0 text-ink-300" />
                  </span>
                  <span className="mt-2 flex flex-wrap gap-1">
                    <Badge tone={lt.paid ? "success" : "neutral"}>{lt.paid ? t("paid") : t("unpaid")}</Badge>
                    {lt.countsAgainstBalance && <Badge tone="brand">{t("balance")}</Badge>}
                    {lt.requiresDocument && <Badge tone="warning">{t("document")}</Badge>}
                  </span>
                  <span className="mt-2 block text-xs text-ink-500">{t("usage", { n: usage.get(lt.id) ?? 0 })}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <Sheet
        open={!!draft}
        onOpenChange={(o) => {
          if (!o) {
            setDraft(null);
            setTouched(false);
          }
        }}
        title={draft?.id ? t("editTitle") : t("newTitle")}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDraft(null)}>
              {ta("cancel")}
            </Button>
            <Button onClick={save}>{ta("save")}</Button>
          </>
        }
      >
        {draft && (
          <div className="flex flex-col gap-4">
            <LocalizedTextInput label={t("label")} required value={draft.label} onChange={(label) => setDraft({ ...draft, label })} />
            {touched && errors.label && <p className="-mt-2 text-xs font-medium text-rose-600">{errors.label}</p>}
            <div className="grid grid-cols-2 gap-3">
              <Field label={t("code")} required error={touched ? errors.code : undefined} hint={t("codeHint")}>
                <Input dir="ltr" className="font-mono uppercase" maxLength={6} value={draft.code} onChange={(e) => setDraft({ ...draft, code: e.target.value.toUpperCase() })} />
              </Field>
              <Field label={t("color")}>
                <Input type="color" value={draft.color} onChange={(e) => setDraft({ ...draft, color: e.target.value })} className="h-11 p-1" />
              </Field>
            </div>
            {(
              [
                ["paid", t("paid"), t("paidHint")],
                ["countsAgainstBalance", t("balance"), t("balanceHint")],
                ["requiresDocument", t("document"), t("documentHint")],
              ] as const
            ).map(([key, label, hint]) => (
              <label key={key} className="flex items-center justify-between gap-3 rounded-xl bg-ink-50 p-3">
                <span>
                  <span className="block text-sm font-medium text-ink-800">{label}</span>
                  <span className="block text-xs text-ink-500">{hint}</span>
                </span>
                <Switch checked={draft[key]} onCheckedChange={(v) => setDraft({ ...draft, [key]: v })} />
              </label>
            ))}
          </div>
        )}
      </Sheet>
    </div>
  );
}

// ───────────── KPI definitions ─────────────
type Direction = NonNullable<KpiDefinition["thresholds"]>["direction"];

export function SettingsKpisPage() {
  const t = useTranslations("org.kpis");
  const ta = useTranslations("common.actions");
  const te = useEnum();
  const l = useL();
  const f = useFmt();
  const kpis = useCollection("kpiDefinitions");
  const user = useUser();
  const [editing, setEditing] = useState<{ key: string; warn: string; crit: string; direction: Direction } | null>(null);
  const byDomain = useMemo(() => groupBy(Object.values(kpis), (k) => k.domain), [kpis]);
  const target = editing ? kpis[editing.key] : undefined;
  const warn = editing ? Number(editing.warn) : NaN;
  const crit = editing ? Number(editing.crit) : NaN;
  const orderError = editing && Number.isFinite(warn) && Number.isFinite(crit) ? (editing.direction === "higher_is_better" ? crit > warn : crit < warn) : false;
  const invalid = !editing || editing.warn === "" || editing.crit === "" || !Number.isFinite(warn) || !Number.isFinite(crit) || orderError;

  const save = () => {
    if (!editing || !target || invalid) return;
    const thresholds = { warn, crit, direction: editing.direction };
    const res = commit(user, { perm: "settings.manage", action: "kpi.thresholds", entityType: "kpiDefinition", entityId: target.key, before: { thresholds: target.thresholds }, after: { thresholds } }, (d) => {
      const k = d.kpiDefinitions[target.key];
      if (k) k.thresholds = thresholds;
    });
    if (res.ok) {
      toast.success(t("saved"));
      setEditing(null);
    }
  };

  return (
    <div className="animate-fade-in">
      <PageHeader backHref="/settings/" title={t("title")} subtitle={t("subtitle")} />
      {Object.keys(kpis).length === 0 && <EmptyState icon={<Gauge />} title={t("empty")} />}
      {DOMAINS.filter((d) => byDomain.has(d)).map((d) => (
        <Section key={d} title={te("domain", d)}>
          <ul className="grid gap-3 lg:grid-cols-2">
            {(byDomain.get(d) ?? []).map((k) => (
              <li key={k.key} className="flex flex-col rounded-2xl bg-white p-4 shadow-card ring-1 ring-ink-100">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-ink-900">{l(k.label)}</div>
                    <bdi className="font-mono text-xs text-ink-400">{k.key}</bdi>
                  </div>
                  <Badge tone="info">{te("kpiUnit", k.unit)}</Badge>
                </div>
                <p className="mt-2 text-sm text-ink-600">{l(k.formula)}</p>
                <dl className="mt-3 grid grid-cols-3 gap-2 text-xs">
                  <div>
                    <dt className="text-ink-400">{t("source")}</dt>
                    <dd className="truncate font-medium text-ink-700" dir="auto">{k.source}</dd>
                  </div>
                  <div>
                    <dt className="text-ink-400">{t("frequency")}</dt>
                    <dd className="font-medium text-ink-700">{te("frequency", k.frequency)}</dd>
                  </div>
                  <div>
                    <dt className="text-ink-400">{t("owner")}</dt>
                    <dd className="truncate font-medium text-ink-700">{te("role", k.ownerRole)}</dd>
                  </div>
                </dl>
                <div className="mt-3 flex items-center justify-between gap-2 border-t border-ink-100 pt-3">
                  {k.thresholds ? (
                    <span className="flex flex-wrap items-center gap-1.5 text-xs">
                      <Badge tone="warning" dot>
                        {t("warn")} {f.number(k.thresholds.warn, 2)}
                      </Badge>
                      <Badge tone="danger" dot>
                        {t("crit")} {f.number(k.thresholds.crit, 2)}
                      </Badge>
                      <span className="text-ink-500">{t(k.thresholds.direction === "higher_is_better" ? "higher" : "lower")}</span>
                    </span>
                  ) : (
                    <span className="text-xs text-ink-400">{t("noThresholds")}</span>
                  )}
                  <Button size="sm" variant="ghost" onClick={() => setEditing({ key: k.key, warn: String(k.thresholds?.warn ?? ""), crit: String(k.thresholds?.crit ?? ""), direction: k.thresholds?.direction ?? "higher_is_better" })}>
                    <Pencil /> {ta("edit")}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </Section>
      ))}
      <Sheet
        open={!!editing}
        onOpenChange={(o) => !o && setEditing(null)}
        title={t("editTitle")}
        description={target ? l(target.label) : undefined}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditing(null)}>
              {ta("cancel")}
            </Button>
            <Button onClick={save} disabled={invalid}>
              {ta("save")}
            </Button>
          </>
        }
      >
        {editing && (
          <div className="flex flex-col gap-4">
            <Field label={t("direction")}>
              <Select value={editing.direction} onChange={(e) => setEditing({ ...editing, direction: e.target.value === "lower_is_better" ? "lower_is_better" : "higher_is_better" })}>
                <option value="higher_is_better">{t("higher")}</option>
                <option value="lower_is_better">{t("lower")}</option>
              </Select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label={t("warn")}>
                <Input type="number" step="any" dir="ltr" value={editing.warn} onChange={(e) => setEditing({ ...editing, warn: e.target.value })} />
              </Field>
              <Field label={t("crit")} error={orderError ? t(editing.direction === "higher_is_better" ? "orderHigher" : "orderLower") : undefined}>
                <Input type="number" step="any" dir="ltr" value={editing.crit} onChange={(e) => setEditing({ ...editing, crit: e.target.value })} />
              </Field>
            </div>
            {target?.unit === "pct" && <p className="text-xs text-ink-500">{t("pctHint")}</p>}
          </div>
        )}
      </Sheet>
    </div>
  );
}
