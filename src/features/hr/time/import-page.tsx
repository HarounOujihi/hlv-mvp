"use client";

import { CheckCircle2, Download, FileSpreadsheet, FileUp, History, Wand2, XCircle } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { useLocale, useTranslations } from "use-intl";
import { DataTable, type Column } from "@/components/common/data-table";
import { EmptyState, PageHeader, Section } from "@/components/common/page";
import { SiteChip } from "@/components/common/status";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field, Select, Textarea } from "@/components/ui/input";
import { useScope, useUser } from "@/data/auth";
import { isVisible, useScopedList } from "@/data/scoped";
import { useCollection } from "@/data/store";
import { IMPORT_HEADER, parseTimeCsv, scheduleDay, type ImportRow } from "@/domain/rules/hr";
import type { Id } from "@/domain/types";
import { minutesOf, toHHmm } from "@/lib/dates";
import { cyrb53 } from "@/lib/hash";
import { downloadCsv } from "@/lib/csv";
import { today } from "@/lib/clock";
import { useFmt, useL } from "@/lib/i18n";
import { importTimeRows } from "../actions";
import { fullName } from "../data";
import { useNotifyResult } from "./shared";

export function TimeImportPage() {
  const t = useTranslations("hr");
  const tc = useTranslations("common");
  const f = useFmt();
  const l = useL();
  const locale = useLocale();
  const params = useSearchParams();
  const user = useUser();
  const notify = useNotifyResult();
  const scope = useScope("time.import");
  const sites = useCollection("sites");
  const schedules = useCollection("workSchedules");
  const users = useCollection("users");
  const employees = useScopedList("employees", "time.import");
  const entries = useScopedList("timeEntries", "time.import");
  const batches = useScopedList("timeImports", "time.import");
  const allEmployees = useCollection("employees");
  const siteIds = useMemo(() => Object.values(sites).filter((s) => s.status === "active" && isVisible(scope, s.id)).map((s) => s.id), [sites, scope]);
  const [site, setSite] = useState<Id>(params.get("site") ?? siteIds[0] ?? "");
  const activeSite = siteIds.includes(site) ? site : (siteIds[0] ?? "");
  const gapDate = params.get("date");
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const rows = useMemo<ImportRow[]>(() => {
    if (!text.trim()) return [];
    const byMatricule = new Map(Object.values(allEmployees).map((e) => [e.matricule.toUpperCase(), e]));
    const entryIndex = new Map(entries.map((e) => [`${e.employeeId}|${e.date}`, e]));
    return parseTimeCsv(text, {
      employee: (m) => byMatricule.get(m.trim().toUpperCase()),
      existing: (id, date) => {
        const e = entryIndex.get(`${id}|${date}`);
        return e ? { id: e.id, hasClock: !!(e.clockIn || e.clockOut) } : undefined;
      },
      inScope: (s) => isVisible(scope, s),
      targetSiteId: activeSite,
      today: today(),
    });
  }, [text, allEmployees, entries, scope, activeSite]);

  const valid = rows.filter((r) => r.errors.length === 0);
  // Matricules of other sites are recognised (to say "out of scope") but never named.
  const importName = (r: ImportRow) => {
    const e = r.employeeId && r.siteId && isVisible(scope, r.siteId) ? allEmployees[r.employeeId] : undefined;
    return e ? fullName(e) : "—";
  };
  const errorText = (r: ImportRow) => r.errors.map((e) => t(`import.error.${e.code}`, { value: e.value ?? "" })).join(" · ");

  const loadFile = (file: File | undefined) => {
    if (!file) return;
    setFileName(file.name);
    void file.text().then(setText);
  };

  const downloadTemplate = () => {
    const sample = employees.filter((e) => e.siteId === activeSite && e.status !== "left").slice(0, 2);
    void downloadCsv(
      "modele_pointage.csv",
      [...IMPORT_HEADER],
      sample.map((e) => [e.matricule, today(), "08:00", "17:00"]),
      locale !== "en",
    );
  };

  /** Demo helper: rebuilds the badge-reader file of a missing day from the schedules. */
  const generateGapFile = () => {
    if (!gapDate) return;
    const lines = employees
      .filter((e) => e.siteId === activeSite && e.hireDate <= gapDate && (!e.endDate || e.endDate >= gapDate))
      .flatMap((e) => {
        const slot = scheduleDay(schedules[e.workScheduleId], gapDate);
        const existing = entries.find((x) => x.employeeId === e.id && x.date === gapDate);
        if (!slot || existing?.status === "justified") return [];
        const jitter = (cyrb53(`${e.id}${gapDate}`) % 15) - 9;
        return [`${e.matricule};${gapDate};${toHHmm(minutesOf(slot.start) + jitter)};${toHHmm(minutesOf(slot.end) + Math.abs(jitter))}`];
      });
    setFileName(`pointage_${sites[activeSite]?.code ?? ""}_${gapDate}.csv`);
    setText([IMPORT_HEADER.join(";"), ...lines].join("\n"));
  };

  const submit = () => {
    const res = importTimeRows(user, activeSite, fileName || t("import.pastedName", { date: today() }), rows, errorText);
    if (notify(res, t("import.done", { accepted: valid.length, rejected: rows.length - valid.length }))) {
      setText("");
      setFileName("");
    }
  };

  const columns: Column<ImportRow>[] = [
    { key: "row", header: "#", cell: (r) => <span className="tabular text-ink-400">{r.row}</span> },
    {
      key: "emp",
      header: t("time.colEmployee"),
      cell: (r) => (
        <span className="flex flex-col">
          <bdi dir="ltr" className="font-mono text-xs">{r.matricule}</bdi>
          <span className="text-ink-700">{importName(r)}</span>
        </span>
      ),
    },
    { key: "date", header: tc("labels.date"), cell: (r) => (r.date ? f.date(r.date) : "—") },
    { key: "times", header: t("time.actual"), cell: (r) => <bdi dir="ltr" className="tabular">{`${r.clockIn ?? "?"}–${r.clockOut ?? "--:--"}`}</bdi> },
    {
      key: "status",
      header: tc("labels.status"),
      cell: (r) =>
        r.errors.length === 0 ? (
          <Badge tone="success" dot>
            {r.existingEntryId ? t("import.willComplete") : t("import.valid")}
          </Badge>
        ) : (
          <span className="text-xs font-medium text-rose-700">{errorText(r)}</span>
        ),
    },
  ];

  const siteBatches = batches.filter((b) => b.siteId === activeSite).sort((a, b) => b.importedAt.localeCompare(a.importedAt));

  return (
    <div className="animate-fade-in">
      <PageHeader backHref="/hr/time/" eyebrow={t("time.title")} title={t("import.title")} subtitle={t("import.subtitle")} />
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="flex flex-col gap-4 lg:col-span-2">
          <Card>
            <CardContent className="flex flex-col gap-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={tc("labels.site")}>
                  <Select value={activeSite} onChange={(e) => setSite(e.target.value)}>
                    {siteIds.map((s) => (
                      <option key={s} value={s}>
                        {l(sites[s]?.name)}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label={t("import.file")} hint={fileName || t("import.formatHint")}>
                  <div className="flex gap-2">
                    <input ref={fileRef} type="file" accept=".csv,text/csv,text/plain" className="hidden" onChange={(e) => loadFile(e.target.files?.[0])} />
                    <Button variant="secondary" className="flex-1" onClick={() => fileRef.current?.click()}>
                      <FileUp />
                      {t("import.choose")}
                    </Button>
                    <Button variant="ghost" onClick={downloadTemplate}>
                      <Download />
                      {t("import.template")}
                    </Button>
                  </div>
                </Field>
              </div>
              {gapDate && (
                <div className="flex flex-col gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-inset ring-amber-200 sm:flex-row sm:items-center">
                  <span className="flex-1">{t("import.gapNotice", { date: f.date(gapDate) })}</span>
                  <Button size="sm" variant="secondary" onClick={generateGapFile}>
                    <Wand2 />
                    {t("import.generate")}
                  </Button>
                </div>
              )}
              <Field label={t("import.paste")} hint={<bdi dir="ltr" className="font-mono">{IMPORT_HEADER.join(";")}</bdi>}>
                <Textarea
                  dir="ltr"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder={`${IMPORT_HEADER.join(";")}\nSS-0004;2027-01-12;07:58;17:02`}
                  className="min-h-40 font-mono text-xs"
                />
              </Field>
            </CardContent>
          </Card>

          {rows.length > 0 && (
            <Section
              title={t("import.preview")}
              actions={
                <div className="flex items-center gap-2">
                  <Badge tone="success">
                    <CheckCircle2 className="size-3" />
                    {valid.length}
                  </Badge>
                  <Badge tone="danger">
                    <XCircle className="size-3" />
                    {rows.length - valid.length}
                  </Badge>
                </div>
              }
            >
              <DataTable
                rows={rows}
                columns={columns}
                rowKey={(r) => String(r.row)}
                pageSize={50}
                card={(r) => (
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-medium">
                        <bdi dir="ltr" className="font-mono">{r.matricule}</bdi> · {r.date ? f.date(r.date) : "—"}
                      </div>
                      <bdi dir="ltr" className="text-xs tabular text-ink-500">{`${r.clockIn ?? "?"}–${r.clockOut ?? "--:--"}`}</bdi>
                      {r.errors.length > 0 && <p className="mt-1 text-xs font-medium text-rose-700">{errorText(r)}</p>}
                    </div>
                    {r.errors.length === 0 ? <CheckCircle2 className="size-5 shrink-0 text-emerald-600" /> : <XCircle className="size-5 shrink-0 text-rose-600" />}
                  </div>
                )}
              />
              <div className="sticky bottom-24 mt-4 flex justify-end lg:bottom-4">
                <Button size="lg" disabled={valid.length === 0} onClick={submit} className="shadow-float">
                  <FileSpreadsheet />
                  {t("import.submit", { n: valid.length })}
                </Button>
              </div>
            </Section>
          )}
        </div>

        <Section title={t("import.history")}>
          {siteBatches.length === 0 ? (
            <EmptyState icon={<History />} title={t("import.noHistory")} />
          ) : (
            <div className="flex flex-col gap-2">
              {siteBatches.slice(0, 8).map((b) => (
                <Card key={b.id} className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <bdi dir="ltr" className="block truncate font-mono text-xs font-medium text-ink-900">{b.fileName}</bdi>
                      <div className="text-xs text-ink-500">
                        {f.dateTime(b.importedAt)} · {users[b.importedBy]?.fullName ?? "—"}
                      </div>
                    </div>
                    <SiteChip siteId={b.siteId} compact />
                  </div>
                  <div className="mt-2 flex gap-1.5">
                    <Badge tone="success">{t("import.accepted", { n: b.accepted })}</Badge>
                    {b.rejected > 0 && <Badge tone="danger">{t("import.rejected", { n: b.rejected })}</Badge>}
                  </div>
                  {b.errors.length > 0 && (
                    <ul className="mt-2 flex flex-col gap-1 text-xs text-rose-700">
                      {b.errors.map((e) => (
                        <li key={e.row} dir="auto">
                          {t("import.rowError", { row: e.row })} {e.message}
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
              ))}
            </div>
          )}
        </Section>
      </div>
    </div>
  );
}
