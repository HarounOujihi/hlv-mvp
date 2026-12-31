"use client";

import { CalendarClock, Download, FileJson, RotateCcw, ShieldAlert, Upload } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useTranslations } from "use-intl";
import { ConfirmSheet } from "@/components/common/controls";
import { PageHeader } from "@/components/common/page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { commit, recordAudit } from "@/data/actions";
import { useUser } from "@/data/auth";
import { SEED_VERSION } from "@/data/seed";
import { getDB, replaceDB, resetDB, useDBStore } from "@/data/store";
import { now, useNow } from "@/lib/clock";
import { atLocal, localParts } from "@/lib/dates";
import { useFmt } from "@/lib/i18n";
import { pickFile, saveAndShare } from "@/lib/platform";
import { useOrgLabels } from "./ui";
import { backupFileName, parseBackup, type BackupParse } from "./shared";

type Parsed = Extract<BackupParse, { ok: true }> & { fileName: string };

export function SettingsDemoPage() {
  const t = useTranslations("org.demo");
  const ta = useTranslations("common.actions");
  const f = useFmt();
  const user = useUser();
  const nowMs = useNow(1000);
  const seedVersion = useDBStore((s) => s.db?.meta.seedVersion);
  const parts = localParts(nowMs);
  const [date, setDate] = useState(parts.date);
  const [time, setTime] = useState(parts.time);
  const [resetOpen, setResetOpen] = useState(false);
  const [parsed, setParsed] = useState<Parsed | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const labels = useOrgLabels();

  const applyDate = () => {
    if (!date || !time) return;
    const demoTime = Date.parse(atLocal(date, time));
    if (!Number.isFinite(demoTime)) return;
    const before = new Date(now()).toISOString();
    const res = commit(user, { perm: "settings.manage", action: "demo.date", entityType: "settings", entityId: "demoAnchor", before: { demoTime: before }, after: { demoTime: new Date(demoTime).toISOString() } }, (d) => {
      // eslint-disable-next-line no-restricted-syntax -- the demo-date override re-anchors the demo clock on real time
      d.meta.demoAnchor = { demoTime, realTime: Date.now() };
    });
    if (res.ok) toast.success(t("dateApplied", { date: f.dateTime(demoTime) }));
  };

  const reset = () => {
    resetDB();
    recordAudit(user, { action: "demo.reset", entityType: "settings" });
    toast.success(t("resetDone"));
  };

  const exportBackup = async () => {
    const p = localParts(now());
    const fileName = backupFileName(p.date, p.time);
    recordAudit(user, { action: "backup.export", entityType: "settings", meta: { fileName } });
    const json = JSON.stringify(getDB());
    await saveAndShare(fileName, new Blob([json], { type: "application/json" }));
    toast.success(t("exported", { file: fileName }));
  };

  const importBackup = async () => {
    setImportError(null);
    const file = await pickFile(".json,application/json");
    if (!file) return;
    const res = parseBackup(await file.text(), SEED_VERSION);
    if (!res.ok) {
      setImportError(res.error === "version" ? t("errors.version", { found: res.detail ?? "?", expected: SEED_VERSION }) : res.error === "json" ? t("errors.json") : t("errors.structure", { detail: res.detail ?? "" }));
      return;
    }
    setParsed({ ...res, fileName: file.name });
  };

  const restore = () => {
    if (!parsed) return;
    replaceDB(parsed.db);
    recordAudit(user, { action: "backup.restore", entityType: "settings", meta: { fileName: parsed.fileName, records: parsed.counts.reduce((n, c) => n + c.n, 0), seedVersion: parsed.seedVersion } });
    toast.success(t("restored"));
    setParsed(null);
  };

  return (
    <div className="mx-auto max-w-4xl animate-fade-in">
      <PageHeader backHref="/settings/" title={t("title")} subtitle={t("subtitle")} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="lg:col-span-2">
          <CardHeader>
            <div>
              <CardTitle className="flex items-center gap-2">
                <CalendarClock className="size-5 text-brand-600" /> {t("clockTitle")}
              </CardTitle>
              <CardDescription>{t("clockBody")}</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-end">
            <div className="rounded-2xl bg-brand-900 px-5 py-4 text-white sm:min-w-64">
              <div className="text-xs text-white/60">{t("currentDemoTime")}</div>
              <div className="mt-1 text-lg font-bold">{f.dateLong(nowMs)}</div>
              <div className="font-mono text-2xl tabular" dir="ltr">
                {f.time(nowMs)}
              </div>
            </div>
            <div className="grid flex-1 grid-cols-2 gap-3">
              <Field label={t("date")}>
                <Input type="date" dir="ltr" value={date} onChange={(e) => setDate(e.target.value)} />
              </Field>
              <Field label={t("time")}>
                <Input type="time" dir="ltr" value={time} onChange={(e) => setTime(e.target.value)} />
              </Field>
              <Button variant="secondary" onClick={() => { setDate("2027-01-15"); setTime("09:30"); }}>
                {t("defaultDate")}
              </Button>
              <Button onClick={applyDate}>{t("applyDate")}</Button>
            </div>
          </CardContent>
        </Card>

        <Card className="flex flex-col">
          <CardHeader>
            <div>
              <CardTitle className="flex items-center gap-2">
                <FileJson className="size-5 text-brand-600" /> {t("backupTitle")}
              </CardTitle>
              <CardDescription>{t("backupBody")}</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="flex-1">
            <p className="text-xs text-ink-500">{t("seedVersion", { v: seedVersion ?? "—" })}</p>
            {importError && (
              <p className="mt-3 flex gap-2 rounded-xl bg-rose-50 p-3 text-sm text-rose-800 ring-1 ring-rose-200">
                <ShieldAlert className="size-4 shrink-0" /> {importError}
              </p>
            )}
          </CardContent>
          <CardFooter className="flex-wrap">
            <Button onClick={() => void exportBackup()}>
              <Download /> {t("export")}
            </Button>
            <Button variant="secondary" onClick={() => void importBackup()}>
              <Upload /> {t("import")}
            </Button>
          </CardFooter>
        </Card>

        <Card className="flex flex-col">
          <CardHeader>
            <div>
              <CardTitle className="flex items-center gap-2">
                <RotateCcw className="size-5 text-accent-600" /> {t("resetTitle")}
              </CardTitle>
              <CardDescription>{t("resetBody")}</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="flex-1" />
          <CardFooter>
            <Button variant="danger-soft" onClick={() => setResetOpen(true)}>
              <RotateCcw /> {t("reset")}
            </Button>
          </CardFooter>
        </Card>
      </div>

      <ConfirmSheet open={resetOpen} onOpenChange={setResetOpen} title={t("resetTitle")} description={t("resetConfirm")} tone="danger" confirmLabel={t("reset")} onConfirm={reset} />

      <Sheet
        open={!!parsed}
        onOpenChange={(o) => !o && setParsed(null)}
        title={t("summaryTitle")}
        description={parsed ? t("summaryBody", { file: parsed.fileName }) : undefined}
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setParsed(null)}>
              {ta("cancel")}
            </Button>
            <Button variant="danger" onClick={restore}>
              <Upload /> {t("restore")}
            </Button>
          </>
        }
      >
        {parsed && (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap gap-2">
              <Badge tone="brand">{t("seedVersion", { v: parsed.seedVersion })}</Badge>
              <Badge tone="info">{t("demoDateOf", { date: f.dateTime(parsed.db.meta.demoAnchor.demoTime) })}</Badge>
              <Badge>{t("records", { n: parsed.counts.reduce((n, c) => n + c.n, 0) })}</Badge>
            </div>
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {parsed.counts.map((c) => (
                <li key={c.key} className="flex items-center justify-between gap-2 rounded-xl bg-ink-50 px-3 py-2 text-sm">
                  <span className="truncate text-ink-600">{labels.entity(c.key)}</span>
                  <span className="font-semibold tabular text-ink-900">{f.number(c.n)}</span>
                </li>
              ))}
            </ul>
            <p className="flex gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
              <ShieldAlert className="size-4 shrink-0" /> {t("restoreWarning")}
            </p>
          </div>
        )}
      </Sheet>
    </div>
  );
}
