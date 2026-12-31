"use client";

import { Award, CheckCircle2, Circle, Lock, XCircle } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Avatar, Checkbox } from "@/components/ui/primitives";
import { Sheet } from "@/components/ui/sheet";
import { useUser } from "@/data/auth";
import { can } from "@/domain/permissions";
import type { Session } from "@/domain/types";
import { today } from "@/lib/clock";
import { useFmt, useTranslations } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { personName } from "../shared/lib";
import { closeSession, evaluationWindowEnd, type SessionData } from "./session-data";

/** Close-session checklist (plans/06 §B4). */
export function CloseSessionSheet({ session, data, open, onOpenChange, onClosed }: { session: Session; data: SessionData; open: boolean; onOpenChange: (o: boolean) => void; onClosed: () => void }) {
  const t = useTranslations("training");
  const tc = useTranslations("common");
  const f = useFmt();
  const user = useUser();
  const [confirmEval, setConfirmEval] = useState(false);
  const day = today();
  const pastOpen = data.slots.filter((s) => s.date <= day && (s.status === "scheduled" || s.status === "in_progress"));
  const futureOpen = data.slots.filter((s) => s.date > day && s.status === "scheduled");
  const seated = data.participants.filter((p) => p.eligibility && p.enrollment.status !== "no_show");
  const missing = data.doneSlots.filter((s) => seated.some((p) => !data.attendance.some((a) => a.slotId === s.id && a.enrollmentId === p.enrollment.id)));
  const windowEnd = evaluationWindowEnd(data, session);
  const windowOver = windowEnd < day;
  const issue = can(user, "certificate.issue", session.siteId);
  const eligible = seated.filter((p) => p.eligibility?.eligible);

  const checks = [
    { key: "slots", ok: pastOpen.length === 0 && futureOpen.length === 0, label: t("close.checkSlots"), detail: pastOpen.length + futureOpen.length ? t("close.slotsOpen", { n: pastOpen.length + futureOpen.length }) : undefined, blocking: true },
    { key: "attendance", ok: missing.length === 0, label: t("close.checkAttendance"), detail: missing.length ? t("close.attendanceMissing", { n: missing.length }) : undefined, blocking: true },
    { key: "scores", ok: true, label: t("close.checkScores"), detail: data.quiz ? t("close.scoresQuiz") : t("close.scoresNoQuiz"), blocking: false },
    { key: "evaluation", ok: windowOver || confirmEval, label: t("close.checkEvaluation"), detail: windowOver ? undefined : t("close.evaluationOpen", { date: f.date(windowEnd) }), blocking: false },
  ];
  const ready = checks.every((c) => c.ok);

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={t("close.title")}
      description={t("close.subtitle")}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            {tc("actions.cancel")}
          </Button>
          <Button
            disabled={!ready}
            onClick={() => {
              const r = closeSession(user, session, data);
              if (r.ok) {
                toast.success(t("close.done", { n: issue ? eligible.filter((p) => !p.certificate).length : 0 }));
                onOpenChange(false);
                onClosed();
              } else toast.error(tc("states.forbiddenTitle"));
            }}
          >
            <Lock />
            {t("close.action")}
          </Button>
        </>
      }
    >
      <ol className="flex flex-col gap-2">
        {checks.map((c) => (
          <li key={c.key} className={cn("flex items-start gap-3 rounded-2xl p-3 ring-1", c.ok ? "bg-emerald-50/60 ring-emerald-200" : c.blocking ? "bg-rose-50 ring-rose-200" : "bg-amber-50 ring-amber-200")}>
            {c.ok ? <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-600" /> : c.blocking ? <XCircle className="mt-0.5 size-5 shrink-0 text-rose-600" /> : <Circle className="mt-0.5 size-5 shrink-0 text-amber-600" />}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-ink-900">{c.label}</p>
              {c.detail && <p className="text-xs text-ink-600">{c.detail}</p>}
              {c.key === "evaluation" && !windowOver && (
                <label className="mt-2 flex min-h-11 cursor-pointer items-center gap-2 text-sm font-medium text-amber-900">
                  <Checkbox checked={confirmEval} onCheckedChange={(v) => setConfirmEval(v === true)} />
                  {t("close.confirmEvaluation")}
                </label>
              )}
            </div>
          </li>
        ))}
      </ol>

      <h3 className="mb-2 mt-5 text-sm font-semibold text-ink-900">{t("close.outcome", { ok: eligible.length, ko: seated.length - eligible.length })}</h3>
      {!issue && <p className="mb-2 text-xs text-amber-700">{t("close.noIssueRight")}</p>}
      <ul className="flex flex-col gap-1.5">
        {seated.map((p) => (
          <li key={p.enrollment.id} className="flex items-center gap-3 rounded-xl bg-white px-3 py-2 ring-1 ring-ink-100">
            <Avatar name={personName(p.learner)} size="xs" />
            <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink-800">{personName(p.learner)}</span>
            <span className="hidden text-xs text-ink-500 tabular sm:inline">
              {f.pct(p.stats.attendancePct)} · {p.stats.bestScore ?? "—"}
            </span>
            {p.eligibility?.eligible ? (
              <Badge tone="success">
                <Award className="size-3" />
                {p.certificate ? t("close.alreadyCertified") : t("close.willCertify")}
              </Badge>
            ) : (
              <Badge tone="danger" className="max-w-40">
                {p.eligibility?.reasons.map((r) => t(`participants.reason.${r}`)).join(" · ")}
              </Badge>
            )}
          </li>
        ))}
      </ul>
    </Sheet>
  );
}
