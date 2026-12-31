"use client";

import { ClipboardX, Lock } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Field, Select } from "@/components/ui/input";
import { Avatar, Segmented } from "@/components/ui/primitives";
import { useIsDesktop } from "@/components/ui/sheet";
import { ConfirmSheet, FilterChips } from "@/components/common/controls";
import { EmptyState } from "@/components/common/page";
import { useUser } from "@/data/auth";
import { can } from "@/domain/permissions";
import type { AttendanceStatus, Enrollment, Session, SessionSlot } from "@/domain/types";
import { today } from "@/lib/clock";
import { useEnum, useFmt, useTranslations } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { personName } from "../shared/lib";
import { markAttendance, type SessionData } from "./session-data";

const STATUSES: AttendanceStatus[] = ["present", "late", "absent", "excused"];
const CELL: Record<AttendanceStatus, string> = {
  present: "bg-emerald-500 text-white",
  late: "bg-amber-400 text-white",
  absent: "bg-rose-500 text-white",
  excused: "bg-sky-500 text-white",
};

interface Pending {
  slot: SessionSlot;
  enrollment: Enrollment;
  status: AttendanceStatus;
}

export function AttendanceTab({ session, data }: { session: Session; data: SessionData }) {
  const t = useTranslations("training");
  const te = useEnum();
  const f = useFmt();
  const user = useUser();
  const desktop = useIsDesktop();
  const day = today();
  const slots = data.activeSlots.filter((s) => s.date <= day);
  const learners = data.participants.filter((p) => p.enrollment.status !== "cancelled" && p.enrollment.status !== "pending" && p.enrollment.status !== "waitlisted");
  const [mode, setMode] = useState<"slot" | "learner">("slot");
  const [slotId, setSlotId] = useState<string>(() => slots[slots.length - 1]?.id ?? "");
  const [correction, setCorrection] = useState<Pending | null>(null);
  const canMark = can(user, "attendance.mark", session.siteId);
  const canCorrect = can(user, "attendance.correct", session.siteId);
  const short = (s: AttendanceStatus) => t(`attendance.short.${s}`);

  const recordOf = (slot: SessionSlot, e: Enrollment) => data.attendance.find((a) => a.slotId === slot.id && a.enrollmentId === e.id);
  const locked = (slot: SessionSlot) => !!slot.attendanceClosedAt || session.status === "closed";

  const set = (slot: SessionSlot, enrollment: Enrollment, status: AttendanceStatus) => {
    if (locked(slot)) {
      if (canCorrect) setCorrection({ slot, enrollment, status });
      return;
    }
    if (!canMark) return;
    const r = markAttendance(user, session, slot, enrollment, status);
    if (!r.ok) toast.error(t("attendance.denied"));
  };
  const cycle = (current: AttendanceStatus | undefined): AttendanceStatus => (current ? (STATUSES[(STATUSES.indexOf(current) + 1) % STATUSES.length] ?? "present") : "present");

  if (slots.length === 0 || learners.length === 0) return <EmptyState icon={<ClipboardX />} title={t("attendance.empty")} body={t("attendance.emptyBody")} />;

  const legend = (
    <div className="mb-3 flex flex-wrap items-center gap-3 text-xs text-ink-500">
      {STATUSES.map((s) => (
        <span key={s} className="inline-flex items-center gap-1.5">
          <span className={cn("flex size-5 items-center justify-center rounded-md text-[10px] font-bold", CELL[s])}>{short(s)}</span>
          {te("attendanceStatus", s)}
        </span>
      ))}
      <span className="inline-flex items-center gap-1.5">
        <Lock className="size-3.5" />
        {t("attendance.lockedHint")}
      </span>
    </div>
  );

  const correctionSheet = (
    <ConfirmSheet
      open={!!correction}
      onOpenChange={(o) => !o && setCorrection(null)}
      title={t("attendance.correctTitle")}
      description={correction ? t("attendance.correctBody", { name: personName(data.participants.find((p) => p.enrollment.id === correction.enrollment.id)?.learner), date: f.date(correction.slot.date) }) : undefined}
      requireReason
      onConfirm={(reason) => {
        if (!correction) return;
        const r = markAttendance(user, session, correction.slot, correction.enrollment, correction.status, reason);
        if (r.ok) toast.success(t("attendance.corrected"));
      }}
    >
      {correction && (
        <Field label={t("attendance.newStatus")}>
          <Select value={correction.status} onChange={(e) => setCorrection({ ...correction, status: e.target.value as AttendanceStatus })}>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {te("attendanceStatus", s)}
              </option>
            ))}
          </Select>
        </Field>
      )}
    </ConfirmSheet>
  );

  if (desktop) {
    return (
      <>
        {legend}
        <div className="overflow-x-auto rounded-2xl bg-white shadow-card ring-1 ring-ink-100">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="bg-ink-50/70 text-xs text-ink-500">
                <th className="sticky start-0 z-10 bg-ink-50 px-3 py-2 text-start font-semibold">{t("participants.learner")}</th>
                {slots.map((s) => (
                  <th key={s.id} className="px-1.5 py-2 text-center font-semibold">
                    <span className="block tabular">{f.dateShort(s.date)}</span>
                    <span className="block font-normal tabular" dir="ltr">
                      {s.start}
                    </span>
                    {locked(s) && <Lock className="mx-auto mt-0.5 size-3" />}
                  </th>
                ))}
                <th className="px-3 py-2 text-end font-semibold">{t("kpi.attendance")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-100">
              {learners.map((p) => (
                <tr key={p.enrollment.id} className="hover:bg-ink-50/50">
                  <th scope="row" className="sticky start-0 z-10 bg-white px-3 py-1.5 text-start font-medium text-ink-800">
                    <span className="flex items-center gap-2">
                      <Avatar name={personName(p.learner)} size="xs" />
                      <span className="truncate">{personName(p.learner)}</span>
                    </span>
                  </th>
                  {slots.map((s) => {
                    const rec = recordOf(s, p.enrollment);
                    return (
                      <td key={s.id} className="px-1.5 py-1.5 text-center">
                        <button
                          type="button"
                          onClick={() => set(s, p.enrollment, cycle(rec?.status))}
                          title={rec ? te("attendanceStatus", rec.status) : t("attendance.notMarked")}
                          disabled={locked(s) ? !canCorrect : !canMark}
                          className={cn(
                            "inline-flex size-8 items-center justify-center rounded-lg text-xs font-bold transition hover:scale-105 disabled:cursor-not-allowed disabled:hover:scale-100",
                            rec ? CELL[rec.status] : "bg-ink-50 text-ink-300 ring-1 ring-inset ring-ink-200",
                            rec && rec.corrections.length > 0 && "ring-2 ring-offset-1 ring-violet-400",
                          )}
                        >
                          {rec ? short(rec.status) : "·"}
                        </button>
                      </td>
                    );
                  })}
                  <td className={cn("px-3 py-1.5 text-end font-semibold tabular", p.stats.attendancePct != null && p.stats.attendancePct < 0.8 ? "text-rose-600" : "text-ink-800")}>{f.pct(p.stats.attendancePct)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {correctionSheet}
      </>
    );
  }

  const slot = slots.find((s) => s.id === slotId) ?? slots[slots.length - 1];
  return (
    <>
      <Segmented
        className="mb-3 w-full"
        value={mode}
        onChange={setMode}
        options={[
          { value: "slot", label: t("attendance.bySlot") },
          { value: "learner", label: t("attendance.byLearner") },
        ]}
      />
      {mode === "slot" && slot ? (
        <>
          <FilterChips
            className="mb-3"
            value={slot.id}
            onChange={setSlotId}
            options={slots.map((s) => ({ value: s.id, label: <bdi>{f.dateShort(s.date)} {s.start}</bdi> }))}
          />
          {locked(slot) && (
            <p className="mb-3 flex items-center gap-2 rounded-xl bg-ink-50 px-3 py-2 text-xs text-ink-600">
              <Lock className="size-3.5" />
              {t("attendance.lockedHint")}
            </p>
          )}
          <ul className="flex flex-col gap-2">
            {learners.map((p) => {
              const rec = recordOf(slot, p.enrollment);
              return (
                <li key={p.enrollment.id} className="rounded-2xl bg-white p-3 shadow-card ring-1 ring-ink-100">
                  <p className="mb-2 flex items-center gap-2 font-medium text-ink-900">
                    <Avatar name={personName(p.learner)} size="xs" />
                    {personName(p.learner)}
                  </p>
                  <div className="grid grid-cols-4 gap-1.5">
                    {STATUSES.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => set(slot, p.enrollment, s)}
                        disabled={locked(slot) ? !canCorrect : !canMark}
                        className={cn("h-11 rounded-xl text-xs font-semibold transition disabled:opacity-50", rec?.status === s ? CELL[s] : "bg-ink-50 text-ink-600 ring-1 ring-inset ring-ink-200")}
                      >
                        {te("attendanceStatus", s)}
                      </button>
                    ))}
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      ) : (
        <ul className="flex flex-col gap-2">
          {learners.map((p) => {
            const recs = data.attendance.filter((a) => a.enrollmentId === p.enrollment.id);
            return (
              <li key={p.enrollment.id} className="flex items-center gap-3 rounded-2xl bg-white p-3 shadow-card ring-1 ring-ink-100">
                <Avatar name={personName(p.learner)} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-ink-900">{personName(p.learner)}</p>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {STATUSES.map((s) => {
                      const n = recs.filter((r) => r.status === s).length;
                      return n ? (
                        <span key={s} className={cn("rounded-md px-1.5 text-[11px] font-bold", CELL[s])}>
                          {short(s)} {n}
                        </span>
                      ) : null;
                    })}
                  </div>
                </div>
                <span className={cn("text-lg font-bold tabular", p.stats.attendancePct != null && p.stats.attendancePct < 0.8 ? "text-rose-600" : "text-ink-900")}>{f.pct(p.stats.attendancePct)}</span>
              </li>
            );
          })}
        </ul>
      )}
      {correctionSheet}
    </>
  );
}
