"use client";

import { CalendarOff, Clock, Lock, Mail, Phone, Plus, Save, Star, Trash2 } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Input, Textarea } from "@/components/ui/input";
import { Avatar, Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/primitives";
import { Sheet } from "@/components/ui/sheet";
import { BarsChart } from "@/components/common/charts";
import { KpiCard } from "@/components/common/kpi";
import { EmptyState, ForbiddenState, InfoList, InfoRow, NotFoundState, PageHeader } from "@/components/common/page";
import { SiteChip, StatusBadge } from "@/components/common/status";
import { appendNotification, commit, newId } from "@/data/actions";
import { useUser } from "@/data/auth";
import { useScopedRecord } from "@/data/scoped";
import { useDB, values } from "@/data/store";
import { can } from "@/domain/permissions";
import type { HHmm, ISODate, Trainer, User } from "@/domain/types";
import { today } from "@/lib/clock";
import { addDays, addMonths, minutesOf, monthOf } from "@/lib/dates";
import { useEnum, useFmt, useL, useTranslations } from "@/lib/i18n";
import { href, personName, slotHours } from "../shared/lib";

export function TrainerPage() {
  const params = useSearchParams();
  const res = useScopedRecord("trainers", params.get("id"), "trainer.read");
  if (res.status === "missing") return <NotFoundState backHref="/training/trainers/" />;
  if (res.status === "forbidden") return <ForbiddenState />;
  return <TrainerView trainer={res.record} />;
}

/** First site of the trainer on which the user may manage trainers (commit checks it). */
function manageSite(user: User, trainer: Trainer): string | undefined {
  return trainer.siteIds.find((s) => can(user, "trainer.manage", s));
}

function TrainerView({ trainer }: { trainer: Trainer }) {
  const t = useTranslations("training");
  const tc = useTranslations("common");
  const te = useEnum();
  const l = useL();
  const db = useDB();
  const user = useUser();
  const site = manageSite(user, trainer);
  return (
    <>
      <PageHeader backHref="/training/trainers/" eyebrow={te("trainerType", trainer.type)} title={personName(trainer)}>
        <div className="flex flex-wrap items-center gap-3">
          <Avatar name={personName(trainer)} color={trainer.avatarColor} size="lg" />
          <div className="flex flex-col gap-1 text-sm text-ink-600">
            <a href={`mailto:${trainer.email}`} className="inline-flex items-center gap-1.5 hover:text-brand-700" dir="ltr">
              <Mail className="size-3.5" />
              {trainer.email}
            </a>
            <a href={`tel:${trainer.phone}`} className="inline-flex items-center gap-1.5 hover:text-brand-700" dir="ltr">
              <Phone className="size-3.5" />
              {trainer.phone}
            </a>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {trainer.siteIds.map((s) => (
              <SiteChip key={s} siteId={s} />
            ))}
          </div>
        </div>
      </PageHeader>
      <Tabs defaultValue="profile">
        <TabsList>
          <TabsTrigger value="profile">{t("trainer.tabs.profile")}</TabsTrigger>
          <TabsTrigger value="availability">{t("trainer.tabs.availability")}</TabsTrigger>
          <TabsTrigger value="upcoming">{t("trainer.tabs.upcoming")}</TabsTrigger>
          <TabsTrigger value="activity">{t("trainer.tabs.activity")}</TabsTrigger>
          <TabsTrigger value="evaluations">{t("trainer.tabs.evaluations")}</TabsTrigger>
        </TabsList>
        <TabsContent value="profile">
          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardContent className="flex flex-col gap-4">
                <p className="whitespace-pre-line text-ink-700">{l(trainer.bio) || "—"}</p>
                <div>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-400">{t("trainers.specialties")}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {trainer.specialtyCategoryIds.map((id) => {
                      const c = db.categories[id];
                      return c ? (
                        <span key={id} className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-medium text-white" style={{ background: c.color }}>
                          {l(c.name)}
                        </span>
                      ) : null;
                    })}
                  </div>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-2">
                <InfoList>
                  <InfoRow label={tc("labels.type")}>{te("trainerType", trainer.type)}</InfoRow>
                  <InfoRow label={t("trainer.maxHours")}>{t("trainer.perWeek", { h: trainer.maxHoursPerWeek })}</InfoRow>
                  {trainer.employeeId && <InfoRow label={t("trainer.employee")}>{db.employees[trainer.employeeId]?.matricule ?? "—"}</InfoRow>}
                  <InfoRow label={t("trainer.documents")}>
                    <span className="text-ink-400">{t("trainer.noDocuments")}</span>
                  </InfoRow>
                </InfoList>
              </CardContent>
            </Card>
          </div>
        </TabsContent>
        <TabsContent value="availability">
          <AvailabilityEditor key={JSON.stringify(trainer.availability) + trainer.unavailability.length} trainer={trainer} siteId={site} />
        </TabsContent>
        <TabsContent value="upcoming">
          <UpcomingSlots trainer={trainer} />
        </TabsContent>
        <TabsContent value="activity">
          <Activity trainer={trainer} />
        </TabsContent>
        <TabsContent value="evaluations">
          <TrainerEvaluations trainer={trainer} />
        </TabsContent>
      </Tabs>
    </>
  );
}

const DAYS = [1, 2, 3, 4, 5, 6, 7];

function AvailabilityEditor({ trainer, siteId }: { trainer: Trainer; siteId: string | undefined }) {
  const t = useTranslations("training");
  const tc = useTranslations("common");
  const f = useFmt();
  const db = useDB();
  const user = useUser();
  const editable = !!siteId;
  const [slots, setSlots] = useState(trainer.availability);
  const [adding, setAdding] = useState(false);
  const dirty = JSON.stringify(slots) !== JSON.stringify(trainer.availability);
  const valid = slots.every((s) => minutesOf(s.end) > minutesOf(s.start));
  const weekly = slots.reduce((h, s) => h + Math.max(0, minutesOf(s.end) - minutesOf(s.start)) / 60, 0);

  const save = () => {
    if (!siteId) return;
    const r = commit(user, { perm: "trainer.manage", action: "trainer.availability", entityType: "trainer", entityId: trainer.id, siteId, before: trainer.availability, after: slots }, (d) => {
      const tr = d.trainers[trainer.id];
      if (tr) tr.availability = [...slots].sort((a, b) => a.weekday - b.weekday || a.start.localeCompare(b.start));
    });
    if (r.ok) toast.success(tc("states.saved"));
  };
  const removeOff = (id: string) => {
    if (!siteId) return;
    commit(user, { perm: "trainer.manage", action: "trainer.availability", entityType: "trainer", entityId: trainer.id, siteId, meta: { removedUnavailability: id } }, (d) => {
      const tr = d.trainers[trainer.id];
      if (tr) tr.unavailability = tr.unavailability.filter((u) => u.id !== id);
    });
  };

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <div>
            <CardTitle>{t("trainer.weekly")}</CardTitle>
            <p className="mt-0.5 text-sm text-ink-500">{t("trainer.weeklyTotal", { h: f.number(weekly, 1) })}</p>
          </div>
          {editable && dirty && (
            <Button size="sm" onClick={save} disabled={!valid}>
              <Save />
              {tc("actions.save")}
            </Button>
          )}
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          {DAYS.map((wd) => {
            const ranges = slots.map((s, i) => ({ s, i })).filter((x) => x.s.weekday === wd);
            return (
              <div key={wd} className="flex min-h-12 flex-wrap items-center gap-2 rounded-xl bg-ink-50 px-3 py-2">
                <span className="w-12 text-sm font-semibold text-ink-700">{f.weekdayShort(addDays("2027-01-04", wd - 1))}</span>
                {ranges.length === 0 && <span className="text-xs text-ink-400">{t("trainer.notAvailable")}</span>}
                {ranges.map(({ s, i }) => (
                  <span key={i} className="inline-flex items-center gap-1 rounded-lg bg-white px-1.5 py-1 ring-1 ring-ink-200">
                    <input type="time" dir="ltr" disabled={!editable} value={s.start} aria-label={t("slot.start")} onChange={(e) => setSlots((x) => x.map((y, j) => (j === i ? { ...y, start: e.target.value as HHmm } : y)))} className="w-[5.5rem] bg-transparent text-sm tabular outline-none" />
                    <span className="text-ink-400">–</span>
                    <input type="time" dir="ltr" disabled={!editable} value={s.end} aria-label={t("slot.end")} onChange={(e) => setSlots((x) => x.map((y, j) => (j === i ? { ...y, end: e.target.value as HHmm } : y)))} className="w-[5.5rem] bg-transparent text-sm tabular outline-none" />
                    {editable && (
                      <button type="button" className="rounded p-1 text-ink-400 hover:text-rose-600" aria-label={tc("actions.remove")} onClick={() => setSlots((x) => x.filter((_, j) => j !== i))}>
                        <Trash2 className="size-3.5" />
                      </button>
                    )}
                  </span>
                ))}
                {editable && (
                  <Button variant="ghost" size="icon-sm" className="ms-auto" aria-label={tc("actions.add")} onClick={() => setSlots((x) => [...x, { weekday: wd, start: "08:00", end: "12:00" }])}>
                    <Plus />
                  </Button>
                )}
              </div>
            );
          })}
          {!editable && (
            <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-ink-500">
              <Lock className="size-3.5" />
              {t("trainer.readOnly")}
            </p>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t("trainer.unavailability")}</CardTitle>
          {editable && (
            <Button size="sm" variant="secondary" onClick={() => setAdding(true)}>
              <Plus />
              {tc("actions.add")}
            </Button>
          )}
        </CardHeader>
        <CardContent>
          {trainer.unavailability.length === 0 ? (
            <p className="text-sm text-ink-500">{t("trainer.noUnavailability")}</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {[...trainer.unavailability]
                .sort((a, b) => b.from.localeCompare(a.from))
                .map((u) => {
                  const clashes = values(db.slots).filter((s) => s.trainerId === trainer.id && s.status === "scheduled" && s.date >= u.from && s.date <= u.to).length;
                  return (
                    <li key={u.id} className="flex items-start gap-3 rounded-xl bg-ink-50 p-3">
                      <CalendarOff className="mt-0.5 size-4 shrink-0 text-accent-600" />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-ink-900">
                          <bdi>
                            {f.date(u.from)} → {f.date(u.to)}
                          </bdi>
                        </p>
                        <p className="text-xs text-ink-600" dir="auto">
                          {u.reason}
                        </p>
                        {clashes > 0 && <Badge tone="danger" className="mt-1">{t("trainer.clashes", { n: clashes })}</Badge>}
                      </div>
                      {editable && (
                        <Button variant="ghost" size="icon-sm" aria-label={tc("actions.remove")} onClick={() => removeOff(u.id)}>
                          <Trash2 />
                        </Button>
                      )}
                    </li>
                  );
                })}
            </ul>
          )}
        </CardContent>
      </Card>
      {adding && siteId && <UnavailabilitySheet trainer={trainer} siteId={siteId} onClose={() => setAdding(false)} />}
    </div>
  );
}

function UnavailabilitySheet({ trainer, siteId, onClose }: { trainer: Trainer; siteId: string; onClose: () => void }) {
  const t = useTranslations("training");
  const tc = useTranslations("common");
  const db = useDB();
  const user = useUser();
  const [from, setFrom] = useState<ISODate>(today());
  const [to, setTo] = useState<ISODate>(today());
  const [reason, setReason] = useState("");
  const clashes = values(db.slots).filter((s) => s.trainerId === trainer.id && s.status === "scheduled" && s.date >= from && s.date <= to);
  const valid = from <= to && reason.trim().length >= 3;
  const save = () => {
    const r = commit(user, { perm: "trainer.manage", action: "trainer.availability", entityType: "trainer", entityId: trainer.id, siteId, after: { from, to }, reason }, (d) => {
      const tr = d.trainers[trainer.id];
      if (!tr) return;
      tr.unavailability.push({ id: newId("una"), from, to, reason: reason.trim() });
      if (tr.userId) appendNotification(d, { userId: tr.userId, type: "trainer.unavailability", title: { key: "training.notif.unavailabilityTitle" }, body: { key: "training.notif.unavailabilityBody", params: { from, to } }, link: "/teach/availability/" });
    });
    if (r.ok) {
      toast.success(clashes.length ? t("trainer.savedWithClashes", { n: clashes.length }) : tc("states.saved"));
      onClose();
    }
  };
  return (
    <Sheet
      open
      onOpenChange={(o) => !o && onClose()}
      title={t("trainer.addUnavailability")}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {tc("actions.cancel")}
          </Button>
          <Button disabled={!valid} onClick={save}>
            {tc("actions.save")}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3">
        <Field label={tc("labels.from")}>
          <Input type="date" dir="ltr" value={from} onChange={(e) => setFrom(e.target.value)} />
        </Field>
        <Field label={tc("labels.to")} error={from > to ? tc("validation.dateOrder") : undefined}>
          <Input type="date" dir="ltr" value={to} onChange={(e) => setTo(e.target.value)} />
        </Field>
        <Field label={tc("labels.reason")} required className="col-span-2">
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
      </div>
      {clashes.length > 0 && (
        <div className="mt-3 rounded-xl bg-rose-50 p-3 text-sm text-rose-800 ring-1 ring-rose-200">
          <p className="font-semibold">{t("trainer.clashes", { n: clashes.length })}</p>
          <p className="text-xs">{t("trainer.clashesHint")}</p>
        </div>
      )}
    </Sheet>
  );
}

function UpcomingSlots({ trainer }: { trainer: Trainer }) {
  const t = useTranslations("training");
  const db = useDB();
  const l = useL();
  const f = useFmt();
  const day = today();
  const slots = values(db.slots)
    .filter((s) => s.trainerId === trainer.id && s.date >= day && s.status !== "cancelled" && s.status !== "done")
    .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))
    .slice(0, 30);
  if (slots.length === 0) return <EmptyState icon={<Clock />} title={t("trainer.noUpcoming")} />;
  return (
    <ul className="grid gap-2 lg:grid-cols-2">
      {slots.map((s) => {
        const session = db.sessions[s.sessionId];
        const course = session ? db.courses[session.courseId] : undefined;
        return (
          <li key={s.id}>
            <Link href={href.session(s.sessionId, "slots")} className="flex items-center gap-3 rounded-2xl bg-white p-3 shadow-card ring-1 ring-ink-100 hover:ring-brand-200">
              <div className="flex size-12 shrink-0 flex-col items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                <span className="text-[10px] uppercase">{f.weekdayShort(s.date)}</span>
                <span className="font-bold tabular">{s.date.slice(8, 10)}</span>
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-ink-900">{l(course?.title)}</p>
                <p className="text-xs text-ink-500">
                  <bdi>
                    {f.dateShort(s.date)} · {s.start}–{s.end}
                  </bdi>{" "}
                  · {s.roomId ? l(db.rooms[s.roomId]?.name) : "—"}
                </p>
              </div>
              <SiteChip siteId={s.siteId} compact />
              <StatusBadge group="slotStatus" value={s.status} />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function Activity({ trainer }: { trainer: Trainer }) {
  const t = useTranslations("training");
  const tc = useTranslations("common");
  const db = useDB();
  const f = useFmt();
  const user = useUser();
  const day = today();
  const months = useMemo(() => Array.from({ length: 6 }, (_, i) => addMonths(monthOf(day), i - 5)), [day]);
  const data = useMemo(() => {
    const done = values(db.slots).filter((s) => s.trainerId === trainer.id && s.status === "done");
    return months.map((m) => ({ month: f.monthShort(m), hours: Math.round(done.filter((s) => monthOf(s.date) === m).reduce((h, s) => h + slotHours(s), 0) * 10) / 10 }));
  }, [db.slots, trainer.id, months, f]);
  const thisMonth = data[data.length - 1]?.hours ?? 0;
  const lastMonth = data[data.length - 2]?.hours ?? 0;
  const sessions = new Set(values(db.slots).filter((s) => s.trainerId === trainer.id && s.status === "done").map((s) => s.sessionId)).size;
  const showCost = trainer.type === "external" && trainer.hourlyRateMillimes != null && trainer.siteIds.some((s) => can(user, "trainer.manage", s));
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="grid grid-cols-2 gap-3 lg:col-span-1 lg:grid-cols-1">
        <KpiCard label={t("trainer.hoursThisMonth")} value={f.hours(thisMonth)} delta={lastMonth ? (thisMonth - lastMonth) / lastMonth : null} deltaLabel={tc("labels.lastMonth")} spark={data.map((d) => d.hours)} icon={<Clock />} />
        <KpiCard label={t("trainer.sessionsDelivered")} value={sessions} tone="violet" />
        {showCost && trainer.hourlyRateMillimes != null && (
          <KpiCard
            label={
              <span className="inline-flex items-center gap-1">
                <Lock className="size-3" />
                {t("trainer.indicativeCost")}
              </span>
            }
            value={f.tnd(thisMonth * trainer.hourlyRateMillimes)}
            deltaLabel={t("trainer.rate", { rate: f.tnd(trainer.hourlyRateMillimes) })}
            info={<p>{t("trainer.costNote")}</p>}
            tone="amber"
            className="col-span-2 lg:col-span-1"
          />
        )}
      </div>
      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle>{t("trainer.hoursChart")}</CardTitle>
        </CardHeader>
        <CardContent>
          <BarsChart data={data} xKey="month" series={[{ key: "hours", label: t("trainer.hoursDelivered") }]} valueFormatter={(v) => f.hours(v)} />
        </CardContent>
      </Card>
    </div>
  );
}

function TrainerEvaluations({ trainer }: { trainer: Trainer }) {
  const t = useTranslations("training");
  const db = useDB();
  const l = useL();
  const f = useFmt();
  const led = values(db.sessions).filter((s) => s.leadTrainerId === trainer.id);
  const rows = led
    .map((s) => {
      const ev = values(db.evaluations).filter((e) => e.sessionId === s.id);
      return { s, n: ev.length, avg: ev.length ? ev.reduce((a, e) => a + e.ratings.trainer, 0) / ev.length : null, comments: ev.filter((e) => e.comment).slice(0, 2) };
    })
    .filter((r) => r.n > 0)
    .sort((a, b) => b.s.endDate.localeCompare(a.s.endDate));
  if (rows.length === 0) return <EmptyState icon={<Star />} title={t("evaluations.empty")} />;
  const all = rows.reduce((a, r) => a + (r.avg ?? 0) * r.n, 0) / rows.reduce((a, r) => a + r.n, 0);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-3 rounded-2xl bg-amber-50 p-4 ring-1 ring-amber-200">
        <Star className="size-8 fill-amber-400 text-amber-400" />
        <div>
          <p className="text-2xl font-bold text-ink-900 tabular">{f.number(all, 2)}/5</p>
          <p className="text-sm text-amber-900">{t("trainer.avgRating", { n: rows.reduce((a, r) => a + r.n, 0) })}</p>
        </div>
      </div>
      {rows.map((r) => (
        <Card key={r.s.id}>
          <CardContent>
            <div className="flex items-center justify-between gap-2">
              <Link href={href.session(r.s.id, "evaluations")} className="min-w-0 truncate font-semibold text-ink-900 hover:text-brand-700">
                {l(db.courses[r.s.courseId]?.title)} <span className="font-mono text-xs text-ink-400" dir="ltr">{r.s.code}</span>
              </Link>
              <span className="inline-flex shrink-0 items-center gap-1 font-semibold tabular">
                <Star className="size-4 fill-amber-400 text-amber-400" />
                {f.number(r.avg ?? 0, 1)} <span className="text-xs font-normal text-ink-400">({r.n})</span>
              </span>
            </div>
            {r.comments.map((e) => (
              <p key={e.id} className="mt-2 rounded-xl bg-sand-100 px-3 py-2 text-sm text-ink-700" dir="auto">
                {e.comment}
              </p>
            ))}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
