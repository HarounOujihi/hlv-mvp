"use client";

import {
  BookOpenCheck, Check, CheckCheck, CircleDashed, Clock, DoorOpen, Lock, MoreVertical, NotebookPen, Play, Plus, QrCode, ScanLine, Smartphone, Users,
} from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { useTranslations } from "use-intl";
import { ConfirmSheet, SearchInput } from "@/components/common/controls";
import { ForbiddenState, NotFoundState, PageHeader } from "@/components/common/page";
import { SiteChip, StatusBadge, statusTone } from "@/components/common/status";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, Textarea } from "@/components/ui/input";
import { Avatar, Menu, MenuContent, MenuItem, MenuTrigger, Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/primitives";
import { useIsDesktop } from "@/components/ui/sheet";
import { useUser } from "@/data/auth";
import { useScopedList } from "@/data/scoped";
import { useDB, useFlags } from "@/data/store";
import { lessonsOfCourse } from "@/domain/rules/training";
import type { Attendance, AttendanceStatus, Enrollment, Id, Lesson, SessionSlot } from "@/domain/types";
import { today } from "@/lib/clock";
import { haptic } from "@/lib/platform";
import { useEnum, useFmt, useL } from "@/lib/i18n";
import { cn, matches } from "@/lib/utils";
import { addLessonToSlot, closeSlot, coverLesson, markAllPresent, markAttendance, saveSlotNotes, startSlot } from "../actions";
import { attendanceSite, progressSite, useOwnSlot } from "../hooks";
import { rosterOf, slotContext } from "../logic";
import { LessonIcon } from "../ui";
import { QrMode } from "./qr-mode";

const NEXT: Record<AttendanceStatus, AttendanceStatus> = { present: "late", late: "absent", absent: "present", excused: "present" };
const STATUSES: AttendanceStatus[] = ["present", "late", "absent", "excused"];

export function TeachSlotPage() {
  const params = useSearchParams();
  const id = params.get("id");
  const res = useOwnSlot(id);
  if (res.status === "missing") return <NotFoundState backHref="/teach/" />;
  if (res.status === "forbidden") return <ForbiddenState />;
  return <SlotView slot={res.record} initialQr={params.get("qr") === "1"} />;
}

function SlotView({ slot, initialQr }: { slot: SessionSlot; initialQr: boolean }) {
  const t = useTranslations("lms.teach.slot");
  const tc = useTranslations("lms.teach.cta");
  const db = useDB();
  const user = useUser();
  const flags = useFlags();
  const l = useL();
  const f = useFmt();
  const router = useRouter();
  const pathname = usePathname();
  const desktop = useIsDesktop();
  const { course, session, room } = slotContext(db, slot);
  const enrollments = useScopedList("enrollments", "slot.teach");
  const attendance = useScopedList("attendance", "slot.teach", attendanceSite);
  const roster = useMemo(() => rosterOf(enrollments, slot.sessionId), [enrollments, slot.sessionId]);
  const marks = useMemo(() => attendance.filter((a) => a.slotId === slot.id), [attendance, slot.id]);
  const [qrOpen, setQrOpen] = useState(initialQr && slot.status === "in_progress");
  const [closing, setClosing] = useState(false);

  const counts = useMemo(() => {
    const c: Record<AttendanceStatus | "unmarked", number> = { present: 0, late: 0, absent: 0, excused: 0, unmarked: 0 };
    for (const m of marks) c[m.status]++;
    c.unmarked = Math.max(0, roster.length - marks.length);
    return c;
  }, [marks, roster.length]);

  const title = course ? l(course.title) : "—";
  const canStart = slot.status === "scheduled" && slot.date <= today();

  const start = () => {
    const r = startSlot(user, slot);
    if (!r.ok) return toast.error(t("forbidden"));
    haptic();
    toast.success(t("started"));
  };

  const openQr = (open: boolean) => {
    setQrOpen(open);
    if (!open && initialQr) router.replace(`${pathname}?id=${slot.id}`);
  };

  const close = () => {
    const r = closeSlot(user, slot, roster);
    if (!r.ok) return toast.error(t("forbidden"));
    toast.success(t("closed"));
  };

  const rollCall = <RollCall slot={slot} roster={roster} marks={marks} counts={counts} />;
  const side = (
    <div className="flex flex-col gap-4">
      <LessonsCard slot={slot} roster={roster} marks={marks} />
      <NotesCard slot={slot} />
    </div>
  );

  return (
    <div className="animate-fade-in pb-24 lg:pb-0">
      <PageHeader
        backHref="/teach/"
        eyebrow={session?.code}
        title={title}
        subtitle={l(slot.topic)}
        actions={
          <div className="hidden items-center gap-2 lg:flex">
            {slot.status === "in_progress" && flags.qrAttendance && (
              <Button variant="secondary" onClick={() => openQr(true)}>
                <QrCode />
                {t("qrMode")}
              </Button>
            )}
            {slot.status === "scheduled" && (
              <Button onClick={start} disabled={!canStart}>
                <Play />
                {tc("start")}
              </Button>
            )}
            {slot.status === "in_progress" && (
              <Button onClick={() => setClosing(true)}>
                <Lock />
                {tc("close")}
              </Button>
            )}
          </div>
        }
      >
        <div className="flex flex-wrap items-center gap-2 text-sm text-ink-600">
          <StatusBadge group="slotStatus" value={slot.status} size="md" />
          <Badge tone="neutral" size="md">
            <Clock className="size-3.5" />
            {f.dateShort(slot.date)} · <bdi dir="ltr">{slot.start}–{slot.end}</bdi>
          </Badge>
          {room && (
            <Badge tone="neutral" size="md">
              <DoorOpen className="size-3.5" />
              {l(room.name)}
            </Badge>
          )}
          <SiteChip siteId={slot.siteId} />
        </div>
      </PageHeader>

      <StateBanner slot={slot} canStart={canStart} />

      {desktop ? (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <div>{rollCall}</div>
          {side}
        </div>
      ) : (
        <Tabs defaultValue="roll">
          <TabsList>
            <TabsTrigger value="roll">
              <Users />
              {t("tabRoll")}
            </TabsTrigger>
            <TabsTrigger value="content">
              <BookOpenCheck />
              {t("tabContent")}
            </TabsTrigger>
          </TabsList>
          <TabsContent value="roll">{rollCall}</TabsContent>
          <TabsContent value="content">{side}</TabsContent>
        </Tabs>
      )}

      {/* Sticky mobile action bar */}
      {(slot.status === "scheduled" || slot.status === "in_progress") && (
        <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 border-t border-ink-200/70 bg-white/95 px-4 py-3 backdrop-blur lg:hidden">
          <div className="mx-auto flex max-w-xl gap-2">
            {slot.status === "scheduled" ? (
              <Button size="lg" block onClick={start} disabled={!canStart}>
                <Play />
                {tc("start")}
              </Button>
            ) : (
              <>
                {flags.qrAttendance && (
                  <Button size="lg" variant="accent" className="flex-1" onClick={() => openQr(true)}>
                    <QrCode />
                    {t("qrMode")}
                  </Button>
                )}
                <Button size="lg" variant="secondary" className="flex-1" onClick={() => setClosing(true)}>
                  <Lock />
                  {tc("close")}
                </Button>
              </>
            )}
          </div>
        </div>
      )}

      {qrOpen && slot.status === "in_progress" && <QrMode slot={slot} marks={marks} rosterSize={roster.length} title={title} onClose={() => openQr(false)} />}

      <ConfirmSheet open={closing} onOpenChange={setClosing} title={t("closeTitle")} description={t("closeBody")} confirmLabel={tc("close")} onConfirm={close}>
        <div className="mb-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {(["present", "late", "absent", "excused"] as const).map((s) => (
            <div key={s} className="rounded-xl bg-ink-50 px-3 py-2 text-center">
              <div className="text-xl font-bold tabular">{counts[s]}</div>
              <StatusBadge group="attendanceStatus" value={s} />
            </div>
          ))}
        </div>
        {counts.unmarked > 0 && <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">{t("closeUnmarked", { n: counts.unmarked })}</p>}
      </ConfirmSheet>
    </div>
  );
}

function StateBanner({ slot, canStart }: { slot: SessionSlot; canStart: boolean }) {
  const t = useTranslations("lms.teach.slot");
  const f = useFmt();
  if (slot.status === "scheduled")
    return <p className="mb-4 rounded-2xl bg-sky-50 px-4 py-3 text-sm text-sky-800 ring-1 ring-sky-100">{canStart ? t("bannerReady") : t("bannerFuture", { date: f.dateLong(slot.date) })}</p>;
  if (slot.status === "done")
    return (
      <p className="mb-4 flex items-center gap-2 rounded-2xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800 ring-1 ring-emerald-100">
        <Lock className="size-4 shrink-0" />
        {t("bannerClosed", { at: slot.attendanceClosedAt ? f.dateTime(slot.attendanceClosedAt) : "—" })}
      </p>
    );
  if (slot.status === "cancelled") return <p className="mb-4 rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-800 ring-1 ring-rose-100">{t("bannerCancelled", { reason: slot.cancelReason ?? "—" })}</p>;
  return slot.trainerCheckInAt ? (
    <p className="mb-4 flex items-center gap-2 rounded-2xl bg-accent-50 px-4 py-3 text-sm text-accent-800 ring-1 ring-accent-100">
      <span className="size-2 shrink-0 rounded-full bg-accent-500 animate-pulse-ring" />
      {t("bannerRunning", { at: f.time(slot.trainerCheckInAt) })}
    </p>
  ) : null;
}

const METHOD_ICON = { qr: QrCode, code: Smartphone, manual: null } as const;

function RollCall({ slot, roster, marks, counts }: { slot: SessionSlot; roster: Enrollment[]; marks: Attendance[]; counts: Record<AttendanceStatus | "unmarked", number> }) {
  const t = useTranslations("lms.teach.slot");
  const te = useEnum();
  const user = useUser();
  const db = useDB();
  const [q, setQ] = useState("");
  const editable = slot.status === "in_progress" && !slot.attendanceClosedAt;
  const byEnrollment = useMemo(() => new Map(marks.map((m) => [m.enrollmentId, m])), [marks]);
  const rows = useMemo(
    () =>
      roster
        .map((e) => {
          const lr = db.learners[e.learnerId];
          return { e, name: lr ? `${lr.firstName} ${lr.lastName}` : "—", phone: lr?.phone };
        })
        .filter((r) => matches(q, r.name, r.phone))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [roster, db.learners, q],
  );

  const set = (e: Enrollment, status: AttendanceStatus) => {
    const r = markAttendance(user, slot, e, status);
    if (!r.ok) toast.error(t("forbidden"));
    else haptic();
  };

  const allPresent = () => {
    const r = markAllPresent(user, slot, roster);
    if (!r.ok) return toast.error(t("forbidden"));
    toast.success(t("allPresentDone"));
  };

  return (
    <Card>
      <CardHeader className="flex-wrap">
        <div>
          <CardTitle>{t("rollTitle")}</CardTitle>
          <p className="mt-0.5 text-sm text-ink-500">{editable ? t("rollHint") : slot.status === "scheduled" ? t("rollStartFirst") : t("rollLocked")}</p>
        </div>
        {editable && counts.unmarked > 0 && (
          <Button variant="soft" onClick={allPresent}>
            <CheckCheck />
            {t("allPresent")}
          </Button>
        )}
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <div className="scrollbar-none -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          {(["present", "late", "absent", "excused"] as const).map((s) => (
            <Badge key={s} tone={statusTone("attendanceStatus", s)} size="md" dot className="shrink-0">
              {te("attendanceStatus", s)} · <span className="tabular">{counts[s]}</span>
            </Badge>
          ))}
          <Badge tone="neutral" size="md" className="shrink-0">
            <CircleDashed className="size-3.5" />
            {t("unmarked")} · <span className="tabular">{counts.unmarked}</span>
          </Badge>
        </div>
        {roster.length > 6 && <SearchInput value={q} onChange={setQ} placeholder={t("searchLearner")} />}
        {roster.length === 0 ? (
          <p className="py-8 text-center text-sm text-ink-400">{t("noLearners")}</p>
        ) : (
          <ul className="-mx-1 flex flex-col">
            {rows.map(({ e, name }) => {
              const m = byEnrollment.get(e.id);
              const MethodIcon = m ? METHOD_ICON[m.method] : null;
              const tone = m ? statusTone("attendanceStatus", m.status) : "neutral";
              return (
                <li key={e.id} className="flex min-h-16 items-center gap-3 border-b border-ink-100 px-1 py-2 last:border-0">
                  <Avatar name={name} size="md" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium text-ink-900">{name}</div>
                    <div className="flex items-center gap-1.5 text-xs text-ink-500">
                      {MethodIcon && <MethodIcon className="size-3.5 text-brand-600" />}
                      {m ? te("attendanceMethod", m.method) : t("notMarked")}
                      {m?.status === "late" && m.minutesLate ? <span>· {t("minutesLate", { n: m.minutesLate })}</span> : null}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!editable}
                    onClick={() => set(e, m ? NEXT[m.status] : "present")}
                    className={cn(
                      "flex h-12 min-w-[7.5rem] items-center justify-center gap-1.5 rounded-2xl px-3 text-sm font-semibold transition active:scale-95 disabled:opacity-70",
                      !m && "bg-ink-100 text-ink-500 ring-1 ring-inset ring-ink-200",
                      tone === "success" && "bg-emerald-500 text-white",
                      tone === "warning" && "bg-amber-400 text-amber-950",
                      tone === "danger" && "bg-rose-500 text-white",
                      tone === "info" && "bg-sky-500 text-white",
                    )}
                    aria-label={t("toggleFor", { name })}
                  >
                    {m ? (
                      <>
                        {m.status === "present" && <Check className="size-4" />}
                        {te("attendanceStatus", m.status)}
                      </>
                    ) : (
                      t("tapToMark")
                    )}
                  </button>
                  {editable && (
                    <Menu>
                      <MenuTrigger asChild>
                        <Button variant="ghost" size="icon" aria-label={t("moreStatuses")}>
                          <MoreVertical />
                        </Button>
                      </MenuTrigger>
                      <MenuContent>
                        {STATUSES.map((s) => (
                          <MenuItem key={s} onSelect={() => set(e, s)}>
                            <span className={cn("size-2 rounded-full", { present: "bg-emerald-500", late: "bg-amber-500", absent: "bg-rose-500", excused: "bg-sky-500" }[s])} />
                            {te("attendanceStatus", s)}
                          </MenuItem>
                        ))}
                      </MenuContent>
                    </Menu>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {editable && (
          <p className="flex items-center gap-2 rounded-xl bg-ink-50 px-3 py-2 text-xs text-ink-500">
            <ScanLine className="size-4 shrink-0" />
            {t("lateRule", { n: db.sites[slot.siteId]?.settings.attendanceGraceMinutes ?? 10 })}
          </p>
        )}
      </CardContent>
    </Card>
  );
}

function LessonsCard({ slot, roster, marks }: { slot: SessionSlot; roster: Enrollment[]; marks: Attendance[] }) {
  const t = useTranslations("lms.teach.slot");
  const te = useEnum();
  const l = useL();
  const db = useDB();
  const user = useUser();
  const progress = useScopedList("lessonProgress", "slot.teach", progressSite);
  const [adding, setAdding] = useState("");
  const session = db.sessions[slot.sessionId];
  const courseLessons = useMemo(() => (session ? lessonsOfCourse(db, session.courseId) : []), [db, session]);
  const planned = slot.lessonIds.map((id) => db.lessons[id]).filter((x): x is Lesson => !!x);
  const others = courseLessons.filter((x) => !slot.lessonIds.includes(x.id));
  const presentIds = useMemo(() => {
    const rosterIds = new Set(roster.map((e) => e.id));
    return marks.filter((m) => rosterIds.has(m.enrollmentId) && (m.status === "present" || m.status === "late")).map((m) => m.enrollmentId);
  }, [marks, roster]);
  const completed = useMemo(() => new Set(progress.filter((p) => p.status === "completed").map((p) => `${p.enrollmentId}|${p.lessonId}`)), [progress]);
  const isCovered = (lessonId: Id) => presentIds.length > 0 && presentIds.every((e) => completed.has(`${e}|${lessonId}`));
  const canEdit = slot.status === "in_progress" || slot.status === "done";

  const cover = (lesson: Lesson) => {
    const r = coverLesson(user, slot, lesson.id, presentIds);
    if (!r.ok) return toast.error(t("forbidden"));
    toast.success(t("coveredDone", { n: presentIds.length }));
  };

  const add = () => {
    if (!adding) return;
    const r = addLessonToSlot(user, slot, adding);
    if (!r.ok) return toast.error(t("forbidden"));
    setAdding("");
  };

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>{t("lessonsTitle")}</CardTitle>
          <p className="mt-0.5 text-sm text-ink-500">{t("lessonsHint")}</p>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-2 pt-2">
        {planned.length === 0 && <p className="py-3 text-center text-sm text-ink-400">{t("noLessons")}</p>}
        {planned.map((lesson) => {
          const live = lesson.type === "in_person" || lesson.type === "live";
          const covered = live && isCovered(lesson.id);
          return (
            <div key={lesson.id} className={cn("flex items-center gap-3 rounded-2xl p-3 ring-1", covered ? "bg-emerald-50 ring-emerald-100" : "bg-white ring-ink-100")}>
              <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-xl", covered ? "bg-emerald-500 text-white" : "bg-brand-50 text-brand-700")}>
                {covered ? <Check className="size-5" /> : <LessonIcon type={lesson.type} className="size-5" />}
              </span>
              <div className="min-w-0 flex-1">
                <div className="line-clamp-2 text-sm font-medium text-ink-900">{l(lesson.title)}</div>
                <div className="text-xs text-ink-500">{te("lessonType", lesson.type)}</div>
              </div>
              {live ? (
                covered ? (
                  <Badge tone="success">{t("covered")}</Badge>
                ) : (
                  <Button size="sm" variant="soft" disabled={!canEdit || presentIds.length === 0} onClick={() => cover(lesson)} title={presentIds.length === 0 ? t("coverNeedsAttendance") : undefined}>
                    {t("markCovered")}
                  </Button>
                )
              ) : (
                <Badge tone="neutral">{t("selfPaced")}</Badge>
              )}
            </div>
          );
        })}
        {canEdit && presentIds.length === 0 && planned.some((x) => x.type === "in_person" || x.type === "live") && <p className="text-xs text-ink-500">{t("coverNeedsAttendance")}</p>}
        {canEdit && others.length > 0 && (
          <div className="mt-2 flex gap-2">
            <Select value={adding} onChange={(e) => setAdding(e.target.value)} aria-label={t("addLesson")}>
              <option value="">{t("addLessonPlaceholder")}</option>
              {others.map((x) => (
                <option key={x.id} value={x.id}>
                  {l(x.title)} · {te("lessonType", x.type)}
                </option>
              ))}
            </Select>
            <Button variant="secondary" size="icon" onClick={add} disabled={!adding} aria-label={t("addLesson")} className="h-11 w-11 sm:h-10 sm:w-10">
              <Plus />
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function NotesCard({ slot }: { slot: SessionSlot }) {
  const t = useTranslations("lms.teach.slot");
  const user = useUser();
  const [notes, setNotes] = useState(slot.notes ?? "");
  const dirty = notes !== (slot.notes ?? "");
  const save = () => {
    const r = saveSlotNotes(user, slot, notes.trim());
    if (!r.ok) return toast.error(t("forbidden"));
    toast.success(t("notesSaved"));
  };
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <NotebookPen className="size-4 text-ink-400" />
          {t("notesTitle")}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-2 pt-2">
        <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t("notesPlaceholder")} disabled={slot.status === "cancelled"} />
        <Button variant="secondary" onClick={save} disabled={!dirty} className="self-end">
          {t("notesSave")}
        </Button>
      </CardContent>
    </Card>
  );
}
