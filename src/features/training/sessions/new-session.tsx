"use client";

import { Briefcase, CalendarPlus, Check, ChevronLeft, ChevronRight, MapPin, Plus, Search, Sparkles, Trash2, UserCheck, Wand2 } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/input";
import { Avatar, ProgressBar, Segmented } from "@/components/ui/primitives";
import { SearchInput, Stepper } from "@/components/common/controls";
import { EmptyState, InfoList, InfoRow, PageHeader } from "@/components/common/page";
import { SiteChip } from "@/components/common/status";
import { appendNotification, commit, newId } from "@/data/actions";
import { useScope, useUser } from "@/data/auth";
import { isVisible } from "@/data/scoped";
import { useDB } from "@/data/store";
import { can } from "@/domain/permissions";
import { contextFromDB, detectConflicts, weeklyHours, type PlannedSlot } from "@/domain/rules/conflicts";
import { lessonsOfCourse } from "@/domain/rules/training";
import type { Course, Id, ISODate, LocalizedText, Session, SessionSlot, SessionStatus } from "@/domain/types";
import { nowISO, nowTime, today } from "@/lib/clock";
import { addDays, minutesOf, weekday } from "@/lib/dates";
import { useEnum, useFmt, useL, useTranslations } from "@/lib/i18n";
import { cn, matches } from "@/lib/utils";
import { notifyTrainer, recordOverrides } from "../shared/actions";
import { ConflictChecklist, conflictsCleared, useConflictText } from "../shared/conflicts";
import { href, personName, sessionCode, slotHours } from "../shared/lib";
import { CourseCover } from "../shared/ui";

interface DraftSlot {
  id: Id;
  date: ISODate;
  start: string;
  end: string;
  trainerId: Id;
  lessonIds: Id[];
}

interface Draft {
  courseId: Id;
  companyId: Id;
  b2bRequestId: Id;
  siteId: Id;
  roomId: Id;
  onlineUrl: string;
  capacity: number;
  minParticipants: number;
  leadTrainerId: Id;
  coTrainerIds: Id[];
  rec: { startDate: ISODate; weekdays: number[]; start: string; end: string; mode: "count" | "hours"; count: number };
  slots: DraftSlot[];
}

const WEEKDAYS = [1, 2, 3, 4, 5, 6];

export function NewSessionPage() {
  const t = useTranslations("training");
  const tc = useTranslations("common");
  const db = useDB();
  const user = useUser();
  const router = useRouter();
  const params = useSearchParams();
  const text = useConflictText();
  const scope = useScope("session.manage");
  const [sessionId] = useState(() => newId("ses"));
  const [step, setStep] = useState(0);
  const [confirmed, setConfirmed] = useState<Set<string>>(new Set());

  const [draft, setDraft] = useState<Draft>(() => {
    const req = params.get("b2b") ? db.b2bRequests[params.get("b2b") ?? ""] : undefined;
    const courseId = req?.courseIds[0] ?? params.get("course") ?? "";
    const siteId = req?.siteId ?? (scope === "all" ? "" : ([...scope][0] ?? ""));
    const site = siteId ? db.sites[siteId] : undefined;
    const capacity = req?.headcount ?? site?.settings.defaultSessionCapacity ?? 12;
    const start = req && req.preferredFrom > today() ? req.preferredFrom : addDays(today(), 7);
    return {
      courseId: db.courses[courseId]?.status === "published" ? courseId : "",
      companyId: req?.companyId ?? "",
      b2bRequestId: req?.id ?? "",
      siteId,
      roomId: "",
      onlineUrl: "",
      capacity,
      minParticipants: Math.min(capacity, Math.max(1, Math.round(capacity / 2))),
      leadTrainerId: "",
      coTrainerIds: [],
      rec: { startDate: start, weekdays: [weekday(start) === 7 ? 1 : weekday(start)], start: "14:00", end: "17:00", mode: "count", count: 3 },
      slots: [],
    };
  });
  const patch = (p: Partial<Draft>) => {
    setDraft((d) => ({ ...d, ...p }));
    setConfirmed(new Set());
  };

  const course = db.courses[draft.courseId];
  const site = db.sites[draft.siteId];
  const startDate = draft.slots.reduce((m, s) => (s.date < m ? s.date : m), draft.slots[0]?.date ?? draft.rec.startDate);
  const endDate = draft.slots.reduce((m, s) => (s.date > m ? s.date : m), draft.slots[0]?.date ?? draft.rec.startDate);

  const candidates: PlannedSlot[] = useMemo(
    () => draft.slots.map((s) => ({ ...s, sessionId, siteId: draft.siteId, roomId: draft.roomId || undefined, status: "scheduled" })),
    [draft.slots, draft.siteId, draft.roomId, sessionId],
  );
  const conflicts = useMemo(() => {
    if (step < 4 || candidates.length === 0) return [];
    const ctx = contextFromDB(db, { notBefore: today(), nowTime: nowTime() });
    ctx.sessions = { ...ctx.sessions, [sessionId]: { id: sessionId, capacity: draft.capacity, startDate, endDate } };
    return detectConflicts(candidates, ctx).filter((c) => c.slotIds.some((id) => candidates.some((s) => s.id === id)));
  }, [db, candidates, step, sessionId, draft.capacity, startDate, endDate]);


  const valid = [
    !!course,
    !!site && draft.capacity > 0 && draft.minParticipants >= 0 && draft.minParticipants <= draft.capacity,
    !!draft.leadTrainerId,
    draft.slots.length > 0 && draft.slots.every((s) => minutesOf(s.end) > minutesOf(s.start) && !!s.date),
    conflictsCleared(conflicts, confirmed),
    true,
  ];

  const save = (status: SessionStatus, openEnrolment: boolean) => {
    if (!course || !site) return;
    const code = sessionCode(course.code, site.code, startDate, Object.values(db.sessions).map((s) => s.code));
    const session: Session = {
      id: sessionId,
      siteId: site.id,
      code,
      courseId: course.id,
      activity: draft.companyId ? "b2b" : course.activity,
      modality: course.modality,
      startDate,
      endDate,
      capacity: draft.capacity,
      minParticipants: draft.minParticipants,
      defaultRoomId: draft.roomId || undefined,
      onlineUrl: draft.onlineUrl || undefined,
      leadTrainerId: draft.leadTrainerId,
      coTrainerIds: draft.coTrainerIds,
      status,
      b2bRequestId: draft.b2bRequestId || undefined,
      companyId: draft.companyId || undefined,
      priceMillimes: course.priceMillimes,
      enrollmentOpen: openEnrolment,
      createdAt: nowISO(),
    };
    const lessonTitle = (ids: Id[]): LocalizedText => (ids[0] ? (db.lessons[ids[0]]?.title ?? course.title) : course.title);
    const slots: SessionSlot[] = [...draft.slots]
      .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))
      .map((s) => ({ id: s.id, sessionId, siteId: site.id, date: s.date, start: s.start, end: s.end, roomId: draft.roomId || undefined, trainerId: s.trainerId, lessonIds: s.lessonIds, topic: lessonTitle(s.lessonIds), status: "scheduled" }));
    const warnings = conflicts.filter((c) => c.severity === "warning").map((c) => ({ conflict: c, text: text.detail(c) }));
    const res = commit(user, { perm: "session.manage", action: "session.create", entityType: "session", entityId: sessionId, siteId: site.id, after: { code, status, slots: slots.length } }, (d) => {
      d.sessions[sessionId] = session;
      for (const s of slots) d.slots[s.id] = s;
      recordOverrides(d, user, slots.map((s) => s.id), warnings);
      const req = draft.b2bRequestId ? d.b2bRequests[draft.b2bRequestId] : undefined;
      if (req) {
        req.sessionIds.push(sessionId);
        if (req.status === "accepted" || req.status === "proposal_sent" || req.status === "qualifying" || req.status === "new") {
          req.status = "scheduled";
          req.history.push({ status: "scheduled", at: nowISO(), by: user.id, comment: code });
        }
      }
      for (const trainerId of new Set(slots.map((s) => s.trainerId).concat(draft.coTrainerIds))) {
        notifyTrainer(d, trainerId, {
          type: "session.assigned",
          title: { key: "training.notif.assignedTitle" },
          body: { key: "training.notif.assignedBody", params: { code, date: startDate } },
          link: "/teach/sessions/",
        });
      }
      for (const c of warnings) {
        for (const manager of Object.values(d.users)) {
          if (manager.id !== user.id && manager.active && can(manager, "slot.manage", site.id) && manager.roleAssignments.some((a) => a.role === "training_manager")) {
            appendNotification(d, { userId: manager.id, type: "conflict.confirmed", title: { key: "training.notif.conflictTitle" }, body: { key: "training.notif.conflictBody", params: { code, rule: c.conflict.rule } }, link: href.session(sessionId, "slots"), severity: "warning" });
          }
        }
      }
    });
    if (res.ok) {
      toast.success(t("new.saved", { code }));
      router.push(href.session(sessionId));
    } else toast.error(tc("states.forbiddenTitle"));
  };

  const steps = [t("new.steps.course"), t("new.steps.place"), t("new.steps.trainers"), t("new.steps.planning"), t("new.steps.conflicts"), t("new.steps.summary")];

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title={t("new.title")} subtitle={t("new.subtitle")} backHref="/training/sessions/" />
      <Stepper steps={steps} current={step} className="mb-2" />
      <p className="mb-5 text-sm font-semibold text-brand-700 md:hidden">
        {t("new.stepOf", { n: step + 1, total: steps.length })} · {steps[step]}
      </p>
      {draft.b2bRequestId && (
        <div className="mb-4 flex items-center gap-2 rounded-xl bg-violet-50 px-3 py-2 text-sm text-violet-800 ring-1 ring-violet-200">
          <Briefcase className="size-4" />
          {t("new.fromB2b", { company: db.companies[draft.companyId]?.name ?? "—" })}
        </div>
      )}
      <div className="animate-fade-in" key={step}>
        {step === 0 && <StepCourse draft={draft} onPick={(courseId) => patch({ courseId, slots: [] })} />}
        {step === 1 && <StepPlace draft={draft} course={course} onChange={patch} />}
        {step === 2 && <StepTrainers draft={draft} course={course} onChange={patch} />}
        {step === 3 && course && <StepPlanning draft={draft} course={course} onChange={patch} />}
        {step === 4 && (
          <ConflictChecklist conflicts={conflicts} confirmed={confirmed} onToggle={(k, on) => setConfirmed((s) => { const n = new Set(s); if (on) n.add(k); else n.delete(k); return n; })} />
        )}
        {step === 5 && course && <StepSummary draft={draft} course={course} startDate={startDate} endDate={endDate} warnings={confirmed.size} />}
      </div>

      <div className="sticky bottom-24 z-20 mt-6 flex items-center gap-2 rounded-2xl bg-white/95 p-3 shadow-float ring-1 ring-ink-100 backdrop-blur lg:bottom-4">
        <Button variant="secondary" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0}>
          <ChevronLeft className="rtl:-scale-x-100" />
          {tc("actions.previous")}
        </Button>
        <div className="flex-1" />
        {step < 5 ? (
          <Button onClick={() => setStep((s) => s + 1)} disabled={!valid[step]}>
            {tc("actions.next")}
            <ChevronRight className="rtl:-scale-x-100" />
          </Button>
        ) : (
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="ghost" onClick={() => save("draft", false)}>
              {t("new.saveDraft")}
            </Button>
            <Button variant="secondary" onClick={() => save("planned", false)}>
              {t("new.savePlanned")}
            </Button>
            <Button onClick={() => save("open", true)}>
              <Check />
              {t("new.saveOpen")}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

function OptionCard({ selected, onClick, children, className }: { selected: boolean; onClick: () => void; children: ReactNode; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={cn(
        "relative flex w-full items-start gap-3 rounded-2xl bg-white p-3 text-start shadow-card ring-1 transition active:scale-[0.99]",
        selected ? "ring-2 ring-brand-500" : "ring-ink-100 hover:ring-ink-200",
        className,
      )}
    >
      {children}
      {selected && (
        <span className="absolute end-2 top-2 flex size-6 items-center justify-center rounded-full bg-brand-600 text-white">
          <Check className="size-4" />
        </span>
      )}
    </button>
  );
}

function StepCourse({ draft, onPick }: { draft: Draft; onPick: (id: Id) => void }) {
  const t = useTranslations("training");
  const te = useEnum();
  const db = useDB();
  const l = useL();
  const f = useFmt();
  const [q, setQ] = useState("");
  const courses = Object.values(db.courses)
    .filter((c) => c.status === "published" && matches(q, c.code, c.title.fr, c.title.en, c.title.ar))
    .sort((a, b) => a.code.localeCompare(b.code));
  return (
    <>
      <SearchInput value={q} onChange={setQ} placeholder={t("catalog.search")} className="mb-3" />
      {courses.length === 0 ? (
        <EmptyState icon={<Search />} title={t("new.noCourse")} />
      ) : (
        <div className="grid gap-2.5 sm:grid-cols-2">
          {courses.map((c) => (
            <OptionCard key={c.id} selected={draft.courseId === c.id} onClick={() => onPick(c.id)}>
              <CourseCover course={c} category={db.categories[c.categoryId]} compact className="size-12 shrink-0" />
              <span className="min-w-0 pe-6">
                <span className="line-clamp-2 font-semibold text-ink-900">{l(c.title)}</span>
                <span className="mt-1 flex flex-wrap gap-1.5 text-xs text-ink-500">
                  <span className="font-mono" dir="ltr">
                    {c.code}
                  </span>
                  · {te("modality", c.modality)} · {f.hours(c.durationHours)}
                </span>
              </span>
            </OptionCard>
          ))}
        </div>
      )}
    </>
  );
}

function StepPlace({ draft, course, onChange }: { draft: Draft; course: Course | undefined; onChange: (p: Partial<Draft>) => void }) {
  const t = useTranslations("training");
  const te = useEnum();
  const db = useDB();
  const l = useL();
  const scope = useScope("session.manage");
  const sites = Object.values(db.sites).filter((s) => s.status === "active" && isVisible(scope, s.id));
  const rooms = Object.values(db.rooms).filter((r) => r.active && (r.siteId === draft.siteId || r.siteId === null)).sort((a, b) => b.capacity - a.capacity);
  const remote = course?.modality === "distanciel" || course?.modality === "hybride";
  return (
    <div className="flex flex-col gap-5">
      <div>
        <p className="mb-2 text-sm font-medium text-ink-700">{t("new.site")}</p>
        <div className="grid gap-2.5 sm:grid-cols-2">
          {sites.map((s) => (
            <OptionCard key={s.id} selected={draft.siteId === s.id} onClick={() => onChange({ siteId: s.id, roomId: "", leadTrainerId: "", coTrainerIds: [], slots: [] })}>
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl text-white" style={{ background: s.color }}>
                <MapPin className="size-5" />
              </span>
              <span>
                <span className="block font-semibold text-ink-900">{l(s.name)}</span>
                <span className="text-xs text-ink-500">{l(s.city)}</span>
              </span>
            </OptionCard>
          ))}
        </div>
        {course && draft.siteId && !course.siteIds.includes(draft.siteId) && <p className="mt-2 text-xs font-medium text-amber-700">{t("new.siteNotOffered")}</p>}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("new.capacity")} required>
          <Input type="number" inputMode="numeric" dir="ltr" min={1} value={draft.capacity} onChange={(e) => onChange({ capacity: Math.max(0, Number(e.target.value)) })} />
        </Field>
        <Field label={t("new.minParticipants")} error={draft.minParticipants > draft.capacity ? t("new.minTooHigh") : undefined}>
          <Input type="number" inputMode="numeric" dir="ltr" min={0} value={draft.minParticipants} onChange={(e) => onChange({ minParticipants: Math.max(0, Number(e.target.value)) })} />
        </Field>
      </div>
      {draft.siteId && (
        <div>
          <p className="mb-2 text-sm font-medium text-ink-700">{t("new.room")}</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {rooms.map((r) => {
              const tooSmall = r.kind !== "virtual" && r.capacity < draft.capacity;
              return (
                <OptionCard key={r.id} selected={draft.roomId === r.id} onClick={() => onChange({ roomId: r.id })} className="items-center">
                  <span className="min-w-0 flex-1 pe-6">
                    <span className="block font-medium text-ink-900">{l(r.name)}</span>
                    <span className="text-xs text-ink-500">
                      {te("roomKind", r.kind)} · {t("new.seats", { n: r.capacity })}
                    </span>
                  </span>
                  {tooSmall && <Badge tone="warning">{t("new.roomTooSmall")}</Badge>}
                </OptionCard>
              );
            })}
          </div>
        </div>
      )}
      {remote && (
        <Field label={t("new.onlineUrl")} hint={t("new.onlineUrlHint")}>
          <Input type="url" dir="ltr" placeholder="https://" value={draft.onlineUrl} onChange={(e) => onChange({ onlineUrl: e.target.value })} />
        </Field>
      )}
    </div>
  );
}

function StepTrainers({ draft, course, onChange }: { draft: Draft; course: Course | undefined; onChange: (p: Partial<Draft>) => void }) {
  const t = useTranslations("training");
  const te = useEnum();
  const db = useDB();
  const f = useFmt();
  const from = draft.rec.startDate;
  const to = addDays(from, 28);
  const slots = useMemo(() => Object.values(db.slots), [db.slots]);
  const rows = Object.values(db.trainers)
    .map((tr) => {
      const specialty = !!course && tr.specialtyCategoryIds.includes(course.categoryId);
      const eligible = tr.siteIds.includes(draft.siteId);
      const off = tr.unavailability.filter((u) => u.from <= to && u.to >= from);
      const load = weeklyHours(slots, tr.id, from);
      return { tr, specialty, eligible, off, load, score: (eligible ? 4 : 0) + (specialty ? 2 : 0) + (off.length ? 0 : 1) };
    })
    .sort((a, b) => b.score - a.score || a.load - b.load);

  const toggleCo = (id: Id) => onChange({ coTrainerIds: draft.coTrainerIds.includes(id) ? draft.coTrainerIds.filter((x) => x !== id) : [...draft.coTrainerIds, id] });

  return (
    <div className="flex flex-col gap-2.5">
      <p className="text-sm text-ink-500">{t("new.trainersHint", { from: f.dateShort(from), to: f.dateShort(to) })}</p>
      {rows.map(({ tr, specialty, eligible, off, load }) => {
        const lead = draft.leadTrainerId === tr.id;
        const co = draft.coTrainerIds.includes(tr.id);
        return (
          <Card key={tr.id} className={cn("transition", lead && "ring-2 ring-brand-500", !eligible && "opacity-60")}>
            <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="flex min-w-0 flex-1 items-start gap-3">
                <Avatar name={personName(tr)} color={tr.avatarColor} />
                <div className="min-w-0">
                  <p className="font-semibold text-ink-900">
                    {personName(tr)} <span className="text-xs font-normal text-ink-500">· {te("trainerType", tr.type)}</span>
                  </p>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    <Badge tone={specialty ? "success" : "neutral"}>{specialty ? t("new.specialtyMatch") : t("new.specialtyOther")}</Badge>
                    <Badge tone={eligible ? "brand" : "danger"}>{eligible ? t("new.siteEligible") : t("new.siteNotEligible")}</Badge>
                    {off.length > 0 ? (
                      <Badge tone="warning">{t("new.unavailable", { from: f.dateShort(off[0]?.from ?? from), to: f.dateShort(off[0]?.to ?? to) })}</Badge>
                    ) : (
                      <Badge tone="success">{t("new.available")}</Badge>
                    )}
                  </div>
                  <div className="mt-2 flex items-center gap-2 text-xs text-ink-500">
                    <span className="shrink-0">{t("new.weekLoad")}</span>
                    <ProgressBar value={load / Math.max(1, tr.maxHoursPerWeek)} tone={load > tr.maxHoursPerWeek * 0.8 ? "warning" : "brand"} className="h-1.5 w-24" />
                    <span className="tabular">
                      {f.hours(load)} / {f.hours(tr.maxHoursPerWeek)}
                    </span>
                  </div>
                </div>
              </div>
              <div className="flex shrink-0 gap-2">
                <Button size="sm" variant={lead ? "primary" : "secondary"} disabled={!eligible} onClick={() => onChange({ leadTrainerId: tr.id, coTrainerIds: draft.coTrainerIds.filter((x) => x !== tr.id), slots: draft.slots.map((s) => (s.trainerId === draft.leadTrainerId || !s.trainerId ? { ...s, trainerId: tr.id } : s)) })}>
                  <UserCheck />
                  {t("new.lead")}
                </Button>
                <Button size="sm" variant={co ? "soft" : "ghost"} disabled={!eligible || lead} onClick={() => toggleCo(tr.id)}>
                  {co ? <Check /> : <Plus />}
                  {t("new.coTrainer")}
                </Button>
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}

/** Weekdays × times generator: N slots, or until the course hours are covered. Lessons are spread in module order. */
function generate(draft: Draft, course: Course, lessonIds: Id[]): DraftSlot[] {
  const { startDate, weekdays, start, end, mode, count } = draft.rec;
  const hours = (minutesOf(end) - minutesOf(start)) / 60;
  if (hours <= 0 || weekdays.length === 0) return [];
  const target = mode === "count" ? Math.max(1, Math.min(60, count)) : Math.min(60, Math.ceil(course.durationHours / hours));
  const out: DraftSlot[] = [];
  for (let d = startDate, i = 0; out.length < target && i < 370; d = addDays(d, 1), i++) {
    if (weekdays.includes(weekday(d))) out.push({ id: newId("slt"), date: d, start, end, trainerId: draft.leadTrainerId, lessonIds: [] });
  }
  const per = Math.ceil(lessonIds.length / Math.max(1, out.length));
  out.forEach((s, i) => (s.lessonIds = lessonIds.slice(i * per, (i + 1) * per)));
  return out;
}

function StepPlanning({ draft, course, onChange }: { draft: Draft; course: Course; onChange: (p: Partial<Draft>) => void }) {
  const t = useTranslations("training");
  const tc = useTranslations("common");
  const db = useDB();
  const f = useFmt();
  const l = useL();
  const lessons = useMemo(() => lessonsOfCourse(db, course.id), [db, course.id]);
  const rec = draft.rec;
  const setRec = (p: Partial<Draft["rec"]>) => onChange({ rec: { ...rec, ...p } });
  const trainers = [draft.leadTrainerId, ...draft.coTrainerIds].map((id) => db.trainers[id]).filter((x) => !!x);
  const total = draft.slots.reduce((h, s) => h + slotHours(s), 0);
  const setSlot = (id: Id, p: Partial<DraftSlot>) => onChange({ slots: draft.slots.map((s) => (s.id === id ? { ...s, ...p } : s)) });

  return (
    <div className="flex flex-col gap-5">
      <Card>
        <CardContent className="flex flex-col gap-4">
          <div className="flex items-center gap-2 font-semibold text-ink-900">
            <Wand2 className="size-4 text-brand-600" />
            {t("new.generator")}
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Field label={t("new.startDate")} className="col-span-2 sm:col-span-1">
              <Input type="date" dir="ltr" value={rec.startDate} onChange={(e) => setRec({ startDate: e.target.value })} />
            </Field>
            <Field label={t("slot.start")}>
              <Input type="time" dir="ltr" value={rec.start} onChange={(e) => setRec({ start: e.target.value })} />
            </Field>
            <Field label={t("slot.end")}>
              <Input type="time" dir="ltr" value={rec.end} onChange={(e) => setRec({ end: e.target.value })} />
            </Field>
          </div>
          <div>
            <p className="mb-2 text-sm font-medium text-ink-700">{t("new.weekdays")}</p>
            <div className="flex flex-wrap gap-2">
              {WEEKDAYS.map((w) => {
                const on = rec.weekdays.includes(w);
                return (
                  <button
                    key={w}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setRec({ weekdays: on ? rec.weekdays.filter((x) => x !== w) : [...rec.weekdays, w].sort() })}
                    className={cn("h-11 min-w-12 rounded-xl px-3 text-sm font-semibold transition", on ? "bg-brand-600 text-white shadow-sm" : "bg-white text-ink-600 ring-1 ring-ink-200")}
                  >
                    {f.weekdayShort(addDays("2027-01-04", w - 1))}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <Segmented<"count" | "hours">
              value={rec.mode}
              onChange={(mode) => setRec({ mode })}
              options={[
                { value: "count", label: t("new.modeCount") },
                { value: "hours", label: t("new.modeHours", { h: course.durationHours }) },
              ]}
            />
            {rec.mode === "count" && (
              <Input type="number" inputMode="numeric" dir="ltr" min={1} max={60} value={rec.count} onChange={(e) => setRec({ count: Number(e.target.value) })} className="w-24" aria-label={t("new.modeCount")} />
            )}
            <Button variant="soft" onClick={() => onChange({ slots: generate(draft, course, lessons.map((x) => x.id)) })}>
              <Sparkles />
              {t("new.generate")}
            </Button>
          </div>
        </CardContent>
      </Card>

      <div>
        <div className="mb-2 flex items-center justify-between gap-2">
          <p className="text-sm font-semibold text-ink-800">{t("new.slotsCount", { n: draft.slots.length })}</p>
          <span className={cn("text-xs font-medium", total >= course.durationHours ? "text-emerald-700" : "text-ink-500")}>
            {t("new.hoursCovered", { done: f.number(total, 1), total: course.durationHours })}
          </span>
        </div>
        {draft.slots.length === 0 ? (
          <EmptyState icon={<CalendarPlus />} title={t("new.noSlots")} body={t("new.noSlotsBody")} />
        ) : (
          <ol className="flex flex-col gap-2">
            {draft.slots.map((s, i) => (
              <li key={s.id} className="rounded-2xl bg-white p-3 shadow-card ring-1 ring-ink-100">
                <div className="flex flex-wrap items-end gap-2">
                  <span className="flex size-8 items-center justify-center rounded-full bg-brand-50 text-xs font-bold text-brand-700">{i + 1}</span>
                  <Input type="date" dir="ltr" value={s.date} onChange={(e) => setSlot(s.id, { date: e.target.value })} className="w-40" aria-label={tc("labels.date")} />
                  <Input type="time" dir="ltr" value={s.start} onChange={(e) => setSlot(s.id, { start: e.target.value })} className="w-28" aria-label={t("slot.start")} />
                  <Input type="time" dir="ltr" value={s.end} onChange={(e) => setSlot(s.id, { end: e.target.value })} className="w-28" aria-label={t("slot.end")} />
                  {trainers.length > 1 && (
                    <Select value={s.trainerId} onChange={(e) => setSlot(s.id, { trainerId: e.target.value })} aria-label={t("slot.trainer")}>
                      {trainers.map((tr) => (
                        <option key={tr.id} value={tr.id}>
                          {personName(tr)}
                        </option>
                      ))}
                    </Select>
                  )}
                  <Button variant="ghost" size="icon" onClick={() => onChange({ slots: draft.slots.filter((x) => x.id !== s.id) })} aria-label={tc("actions.remove")} className="ms-auto">
                    <Trash2 />
                  </Button>
                </div>
                {s.lessonIds.length > 0 && (
                  <p className="mt-2 line-clamp-2 text-xs text-ink-500">
                    {s.lessonIds.map((id) => l(db.lessons[id]?.title)).join(" · ")}
                  </p>
                )}
              </li>
            ))}
          </ol>
        )}
        <Button
          variant="secondary"
          className="mt-3"
          onClick={() => {
            const last = draft.slots[draft.slots.length - 1];
            onChange({ slots: [...draft.slots, { id: newId("slt"), date: last ? addDays(last.date, 1) : rec.startDate, start: last?.start ?? rec.start, end: last?.end ?? rec.end, trainerId: draft.leadTrainerId, lessonIds: [] }] });
          }}
        >
          <Plus />
          {t("new.addSlot")}
        </Button>
      </div>
    </div>
  );
}

function StepSummary({ draft, course, startDate, endDate, warnings }: { draft: Draft; course: Course; startDate: ISODate; endDate: ISODate; warnings: number }) {
  const t = useTranslations("training");
  const tc = useTranslations("common");
  const db = useDB();
  const l = useL();
  const f = useFmt();
  const site = db.sites[draft.siteId];
  const code = site ? sessionCode(course.code, site.code, startDate, Object.values(db.sessions).map((s) => s.code)) : "";
  const total = draft.slots.reduce((h, s) => h + slotHours(s), 0);
  return (
    <Card>
      <CardContent>
        <div className="mb-3 flex items-center gap-3">
          <CourseCover course={course} category={db.categories[course.categoryId]} compact className="size-12" />
          <div>
            <p className="font-semibold text-ink-900">{l(course.title)}</p>
            <p className="font-mono text-sm text-brand-700" dir="ltr">
              {code}
            </p>
          </div>
        </div>
        <InfoList>
          <InfoRow label={tc("labels.site")}>
            <SiteChip siteId={draft.siteId} />
          </InfoRow>
          <InfoRow label={t("new.room")}>{draft.roomId ? l(db.rooms[draft.roomId]?.name) : "—"}</InfoRow>
          <InfoRow label={t("new.capacity")}>
            {draft.capacity} ({t("new.minShort", { n: draft.minParticipants })})
          </InfoRow>
          <InfoRow label={t("new.lead")}>{personName(db.trainers[draft.leadTrainerId])}</InfoRow>
          {draft.coTrainerIds.length > 0 && <InfoRow label={t("new.coTrainer")}>{draft.coTrainerIds.map((id) => personName(db.trainers[id])).join(", ")}</InfoRow>}
          <InfoRow label={tc("labels.period")}>
            <bdi>
              {f.date(startDate)} → {f.date(endDate)}
            </bdi>
          </InfoRow>
          <InfoRow label={t("new.slotsLabel")}>
            {draft.slots.length} · {f.hours(total)}
          </InfoRow>
          {draft.companyId && <InfoRow label={t("b2b.company")}>{db.companies[draft.companyId]?.name}</InfoRow>}
          <InfoRow label={t("new.confirmedWarnings")}>{warnings}</InfoRow>
        </InfoList>
      </CardContent>
    </Card>
  );
}
