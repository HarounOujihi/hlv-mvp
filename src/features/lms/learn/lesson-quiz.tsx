"use client";

import { ArrowLeft, ArrowRight, Check, CheckCircle2, ClipboardCheck, RotateCcw, Timer, Trophy, XCircle } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { useTranslations } from "use-intl";
import { ConfirmSheet } from "@/components/common/controls";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ProgressBar, ProgressRing } from "@/components/ui/primitives";
import { useUser } from "@/data/auth";
import { useScopedList } from "@/data/scoped";
import type { Enrollment, Id, Question, Quiz, QuizAttempt } from "@/domain/types";
import { now, nowISO, useNow } from "@/lib/clock";
import { useFmt, useL } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { submitQuiz } from "../actions";
import { attemptSite } from "../hooks";
import { sameSet } from "../logic";

type Phase = { kind: "intro" } | { kind: "running"; startedAt: string; startedMs: number } | { kind: "result"; attemptId: Id };

export function QuizLesson({ quiz, enrollment, lessonId }: { quiz: Quiz; enrollment: Enrollment; lessonId: Id }) {
  const t = useTranslations("lms.learn.quiz");
  const user = useUser();
  const all = useScopedList("quizAttempts", "lms.learn", attemptSite);
  const attempts = useMemo(() => all.filter((a) => a.enrollmentId === enrollment.id && a.quizId === quiz.id).sort((a, b) => a.submittedAt.localeCompare(b.submittedAt)), [all, enrollment.id, quiz.id]);
  const best = attempts.length ? Math.max(...attempts.map((a) => a.score)) : null;
  const left = Math.max(0, quiz.attemptsAllowed - attempts.length);
  const [phase, setPhase] = useState<Phase>({ kind: "intro" });
  const [answers, setAnswers] = useState<Record<Id, Id[]>>({});
  const [index, setIndex] = useState(0);
  const [confirm, setConfirm] = useState(false);

  const begin = () => {
    setAnswers({});
    setIndex(0);
    setPhase({ kind: "running", startedAt: nowISO(), startedMs: now() });
  };

  const submit = (startedAt: string) => {
    const { result, attempt } = submitQuiz(user, enrollment, quiz, lessonId, answers, startedAt);
    if (!result.ok) return toast.error(t("forbidden"));
    setPhase({ kind: "result", attemptId: attempt.id });
    if (attempt.passed) toast.success(t("passedToast", { score: attempt.score }));
  };

  if (phase.kind === "running")
    return (
      <QuizRunner
        quiz={quiz}
        answers={answers}
        setAnswers={setAnswers}
        index={index}
        setIndex={setIndex}
        startedMs={phase.startedMs}
        onSubmit={() => {
          const unanswered = quiz.questions.filter((q) => !answers[q.id]?.length).length;
          if (unanswered > 0) setConfirm(true);
          else submit(phase.startedAt);
        }}
        onTimeout={() => submit(phase.startedAt)}
        confirm={
          <ConfirmSheet
            open={confirm}
            onOpenChange={setConfirm}
            title={t("confirmTitle")}
            description={t("confirmBody", { n: quiz.questions.filter((q) => !answers[q.id]?.length).length })}
            confirmLabel={t("submit")}
            onConfirm={() => submit(phase.startedAt)}
          />
        }
      />
    );

  const shown = phase.kind === "result" ? attempts.find((a) => a.id === phase.attemptId) : undefined;
  if (shown) return <QuizResult quiz={quiz} attempt={shown} best={best} left={left} onRetry={left > 0 ? begin : undefined} />;

  const last = attempts[attempts.length - 1];
  return (
    <div className="flex flex-col items-center gap-5 rounded-3xl bg-white px-5 py-8 text-center shadow-card ring-1 ring-ink-100">
      <span className="flex size-16 items-center justify-center rounded-3xl bg-violet-50 text-violet-600">
        <ClipboardCheck className="size-8" />
      </span>
      <div className="grid w-full max-w-md grid-cols-2 gap-2 text-sm sm:grid-cols-4">
        <Fact label={t("questions")} value={String(quiz.questions.length)} />
        <Fact label={t("passing")} value={`${quiz.passingScore}%`} />
        <Fact label={t("timeLimit")} value={quiz.timeLimitMin ? t("minutes", { n: quiz.timeLimitMin }) : "—"} />
        <Fact label={t("attemptsLeft")} value={`${left}/${quiz.attemptsAllowed}`} />
      </div>
      {best != null && (
        <Badge tone={best >= quiz.passingScore ? "success" : "warning"} size="md">
          <Trophy className="size-3.5" />
          {t("bestScore", { score: best })}
        </Badge>
      )}
      {left > 0 ? (
        <Button size="lg" onClick={begin} className="min-w-48">
          {attempts.length ? t("retry") : t("start")}
        </Button>
      ) : (
        <p className="text-sm text-ink-500">{t("noAttemptsLeft")}</p>
      )}
      {last && (
        <Button variant="link" onClick={() => setPhase({ kind: "result", attemptId: last.id })}>
          {t("reviewLast")}
        </Button>
      )}
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-ink-50 px-3 py-2">
      <div className="text-lg font-bold text-ink-900 tabular">{value}</div>
      <div className="text-xs text-ink-500">{label}</div>
    </div>
  );
}

function QuizRunner({
  quiz, answers, setAnswers, index, setIndex, startedMs, onSubmit, onTimeout, confirm,
}: {
  quiz: Quiz; answers: Record<Id, Id[]>; setAnswers: (a: Record<Id, Id[]>) => void; index: number; setIndex: (i: number) => void;
  startedMs: number; onSubmit: () => void; onTimeout: () => void; confirm: ReactNode;
}) {
  const t = useTranslations("lms.learn.quiz");
  const l = useL();
  const nowMs = useNow(1000);
  const q = quiz.questions[index];
  const total = quiz.questions.length;
  const remainingMs = quiz.timeLimitMin ? startedMs + quiz.timeLimitMin * 60_000 - nowMs : null;
  const timedOut = remainingMs != null && remainingMs <= 0;
  const fired = useRef(false);
  useEffect(() => {
    if (timedOut && !fired.current) {
      fired.current = true;
      toast.warning(t("timeUp"));
      onTimeout();
    }
  }, [timedOut, onTimeout, t]);
  if (!q) return null;
  const chosen = answers[q.id] ?? [];
  const multiple = q.type === "multiple";
  const toggle = (optId: Id) => {
    const next = multiple ? (chosen.includes(optId) ? chosen.filter((x) => x !== optId) : [...chosen, optId]) : [optId];
    setAnswers({ ...answers, [q.id]: next });
  };
  const answered = quiz.questions.filter((x) => answers[x.id]?.length).length;
  const mm = remainingMs != null ? Math.max(0, Math.floor(remainingMs / 60_000)) : 0;
  const ss = remainingMs != null ? Math.max(0, Math.floor((remainingMs % 60_000) / 1000)) : 0;

  return (
    <div className="flex flex-col gap-4 rounded-3xl bg-white p-4 shadow-card ring-1 ring-ink-100 sm:p-6">
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="font-semibold text-ink-700">{t("questionOf", { n: index + 1, total })}</span>
        {remainingMs != null && (
          <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-semibold tabular", remainingMs < 60_000 ? "bg-rose-50 text-rose-700" : "bg-ink-100 text-ink-700")} dir="ltr" aria-label={t("timeLeft")}>
            <Timer className="size-4" />
            {String(mm).padStart(2, "0")}:{String(ss).padStart(2, "0")}
          </span>
        )}
      </div>
      <ProgressBar value={(index + 1) / total} />
      <div key={q.id} className="animate-slide-up">
        <h3 className="text-lg font-semibold leading-snug text-ink-900">{l(q.prompt)}</h3>
        {multiple && <p className="mt-1 text-xs font-medium text-violet-700">{t("multipleHint")}</p>}
        <div className="mt-4 flex flex-col gap-2.5" role={multiple ? "group" : "radiogroup"}>
          {q.options.map((o) => {
            const on = chosen.includes(o.id);
            return (
              <button
                key={o.id}
                type="button"
                role={multiple ? "checkbox" : "radio"}
                aria-checked={on}
                onClick={() => toggle(o.id)}
                className={cn(
                  "flex min-h-14 items-center gap-3 rounded-2xl px-4 py-3 text-start text-[15px] ring-1 transition active:scale-[0.99]",
                  on ? "bg-brand-50 text-brand-900 ring-2 ring-brand-500" : "bg-white text-ink-800 ring-ink-200 hover:bg-ink-50",
                )}
              >
                <span className={cn("flex size-6 shrink-0 items-center justify-center border-2", multiple ? "rounded-md" : "rounded-full", on ? "border-brand-600 bg-brand-600 text-white" : "border-ink-300")}>
                  {on && <Check className="size-4" strokeWidth={3} />}
                </span>
                {l(o.label)}
              </button>
            );
          })}
        </div>
      </div>
      <div className="flex flex-wrap justify-center gap-1.5 pt-1">
        {quiz.questions.map((x, i) => (
          <button
            key={x.id}
            type="button"
            onClick={() => setIndex(i)}
            aria-label={t("questionOf", { n: i + 1, total })}
            className={cn("size-3 rounded-full transition", i === index ? "w-6 bg-brand-600" : answers[x.id]?.length ? "bg-brand-300" : "bg-ink-200")}
          />
        ))}
      </div>
      <div className="flex items-center gap-2 border-t border-ink-100 pt-4">
        <Button variant="secondary" size="lg" onClick={() => setIndex(index - 1)} disabled={index === 0} aria-label={t("prev")}>
          <ArrowLeft className="rtl:-scale-x-100" />
        </Button>
        <span className="flex-1 text-center text-xs text-ink-500">{t("answered", { n: answered, total })}</span>
        {index < total - 1 ? (
          <Button size="lg" onClick={() => setIndex(index + 1)}>
            {t("next")}
            <ArrowRight className="rtl:-scale-x-100" />
          </Button>
        ) : (
          <Button size="lg" variant="accent" onClick={onSubmit}>
            {t("submit")}
          </Button>
        )}
      </div>
      {confirm}
    </div>
  );
}

function QuizResult({ quiz, attempt, best, left, onRetry }: { quiz: Quiz; attempt: QuizAttempt; best: number | null; left: number; onRetry?: () => void }) {
  const t = useTranslations("lms.learn.quiz");
  const f = useFmt();
  return (
    <div className="flex flex-col gap-4">
      <div className={cn("flex flex-col items-center gap-3 rounded-3xl p-6 text-center ring-1 animate-pop", attempt.passed ? "bg-emerald-50 ring-emerald-100" : "bg-rose-50 ring-rose-100")}>
        <ProgressRing value={attempt.score / 100} size={104} stroke={9} color={attempt.passed ? "var(--color-emerald-500)" : "var(--color-rose-500)"}>
          <span className="text-2xl font-bold">{attempt.score}%</span>
        </ProgressRing>
        <div className={cn("flex items-center gap-2 text-lg font-bold", attempt.passed ? "text-emerald-800" : "text-rose-800")}>
          {attempt.passed ? <CheckCircle2 className="size-6" /> : <XCircle className="size-6" />}
          {attempt.passed ? t("passed") : t("failed", { passing: quiz.passingScore })}
        </div>
        <div className="flex flex-wrap justify-center gap-2 text-sm">
          {best != null && <Badge size="md" tone="brand">{t("bestScore", { score: best })}</Badge>}
          <Badge size="md">{t("attemptsLeftN", { n: left })}</Badge>
          <Badge size="md">{f.dateTime(attempt.submittedAt)}</Badge>
        </div>
        {onRetry && !attempt.passed && (
          <Button variant="secondary" onClick={onRetry}>
            <RotateCcw />
            {t("retry")}
          </Button>
        )}
      </div>
      <h3 className="mt-2 font-semibold text-ink-900">{t("review")}</h3>
      <ol className="flex flex-col gap-3">
        {quiz.questions.map((q, i) => (
          <ReviewItem key={q.id} q={q} index={i} chosen={attempt.answers[q.id] ?? []} />
        ))}
      </ol>
      {onRetry && attempt.passed && (
        <Button variant="ghost" onClick={onRetry} className="self-center">
          <RotateCcw />
          {t("retryImprove")}
        </Button>
      )}
    </div>
  );
}

function ReviewItem({ q, index, chosen }: { q: Question; index: number; chosen: Id[] }) {
  const t = useTranslations("lms.learn.quiz");
  const l = useL();
  const ok = sameSet(chosen, q.correct);
  return (
    <li className={cn("rounded-2xl bg-white p-4 ring-1", ok ? "ring-emerald-100" : "ring-rose-100")}>
      <div className="flex gap-2">
        {ok ? <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-500" /> : <XCircle className="mt-0.5 size-5 shrink-0 text-rose-500" />}
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold text-ink-900">
            {index + 1}. {l(q.prompt)}
          </div>
          <ul className="mt-2 flex flex-col gap-1">
            {q.options.map((o) => {
              const correct = q.correct.includes(o.id);
              const picked = chosen.includes(o.id);
              return (
                <li
                  key={o.id}
                  className={cn(
                    "flex items-center gap-2 rounded-lg px-2 py-1 text-sm",
                    correct ? "bg-emerald-50 font-medium text-emerald-800" : picked ? "bg-rose-50 text-rose-700 line-through" : "text-ink-500",
                  )}
                >
                  {correct ? <Check className="size-3.5 shrink-0" /> : <span className="size-3.5 shrink-0" />}
                  {l(o.label)}
                  {picked && <span className="ms-auto text-[11px] font-semibold uppercase no-underline">{t("yourAnswer")}</span>}
                </li>
              );
            })}
          </ul>
          {q.explanation && <p className="mt-2 rounded-xl bg-sky-50 px-3 py-2 text-sm text-sky-900">{l(q.explanation)}</p>}
        </div>
      </div>
    </li>
  );
}
