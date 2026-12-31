"use client";

import { AlertCircle, CameraOff, CheckCircle2, Clock, Info, KeyRound, ScanLine, X } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "use-intl";
import { PageHeader } from "@/components/common/page";
import { Button } from "@/components/ui/button";
import { useUser } from "@/data/auth";
import { useDB } from "@/data/store";
import { parseQrPayload } from "@/domain/rules/training";
import type { SessionSlot } from "@/domain/types";
import { qrWindow } from "@/lib/clock";
import { CODE_ALPHABET } from "@/lib/hash";
import { canScanQr, createQrDetector, haptic } from "@/lib/platform";
import { useFmt, useL } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { checkIn } from "../actions";
import { slotContext, validateCheckIn, type CheckInError } from "../logic";

type Outcome = { kind: "ok"; status: "present" | "late"; minutesLate: number; slot: SessionSlot; already: boolean } | { kind: "error"; error: CheckInError | "forbidden" };

const CODE_LEN = 6;

export function LearnCheckinPage() {
  const t = useTranslations("lms.learn.checkin");
  const params = useSearchParams();
  const slotParam = params.get("slot") ?? undefined;
  const db = useDB();
  const user = useUser();
  const l = useL();
  const [code, setCode] = useState("");
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [scanning, setScanning] = useState(false);
  // Pages under (app) render only client-side (auth splash on the server), so reading the browser here is safe.
  const [scanSupported] = useState(canScanQr);
  const target = slotParam ? db.slots[slotParam] : undefined;
  const targetCourse = target ? slotContext(db, target).course : undefined;

  const validate = (raw: string, method: "qr" | "code", slotId?: string) => {
    if (!user.learnerId) return setOutcome({ kind: "error", error: "notEnrolled" });
    const res = validateCheckIn(db, user.learnerId, raw, qrWindow(), slotId);
    if (!res.ok) {
      haptic();
      return setOutcome({ kind: "error", error: res.error });
    }
    if (res.existing && (res.existing.status === "present" || res.existing.status === "late")) {
      return setOutcome({ kind: "ok", status: res.existing.status, minutesLate: res.existing.minutesLate ?? 0, slot: res.slot, already: true });
    }
    const { result, status, minutesLate } = checkIn(user, res, method);
    if (!result.ok) return setOutcome({ kind: "error", error: "forbidden" });
    haptic();
    setOutcome({ kind: "ok", status, minutesLate, slot: res.slot, already: false });
  };

  const onScan = (raw: string) => {
    setScanning(false);
    const p = parseQrPayload(raw);
    if (!p) return setOutcome({ kind: "error", error: "invalidCode" });
    validate(p.code, "qr", p.slotId);
  };

  return (
    <div className="mx-auto max-w-md animate-fade-in">
      <PageHeader backHref="/learn/" title={t("title")} subtitle={target && targetCourse ? `${l(targetCourse.title)} · ${target.start}–${target.end}` : t("subtitle")} />

      {outcome?.kind === "ok" ? (
        <Success outcome={outcome} />
      ) : (
        <div className="flex flex-col gap-4">
          {outcome?.kind === "error" && (
            <div role="alert" className="flex items-start gap-3 rounded-2xl bg-rose-50 p-4 text-sm text-rose-800 ring-1 ring-rose-100 animate-pop">
              <AlertCircle className="mt-0.5 size-5 shrink-0" />
              <div>
                <div className="font-semibold">{t("errorTitle")}</div>
                <div>{t(`error.${outcome.error}`)}</div>
              </div>
            </div>
          )}

          <div className="rounded-3xl bg-white p-5 shadow-card ring-1 ring-ink-100">
            {scanning ? (
              <Scanner onResult={onScan} onCancel={() => setScanning(false)} />
            ) : (
              <button
                type="button"
                onClick={() => setScanning(true)}
                disabled={!scanSupported}
                className="flex w-full flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-brand-200 bg-brand-50/60 px-4 py-8 text-brand-800 transition hover:bg-brand-50 disabled:border-ink-200 disabled:bg-ink-50 disabled:text-ink-400"
              >
                {scanSupported ? <ScanLine className="size-12" /> : <CameraOff className="size-10" />}
                <span className="font-semibold">{scanSupported ? t("scan") : t("scanUnsupported")}</span>
              </button>
            )}

            <div className="my-5 flex items-center gap-3 text-xs font-medium uppercase tracking-wider text-ink-400">
              <span className="h-px flex-1 bg-ink-200" />
              {t("or")}
              <span className="h-px flex-1 bg-ink-200" />
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (code.length === CODE_LEN) validate(code, "code", slotParam);
              }}
              className="flex flex-col gap-3"
            >
              <label htmlFor="checkin-code" className="flex items-center gap-2 text-sm font-medium text-ink-700">
                <KeyRound className="size-4 text-ink-400" />
                {t("codeLabel")}
              </label>
              <div className="relative" dir="ltr">
                <input
                  id="checkin-code"
                  value={code}
                  onChange={(e) => {
                    setOutcome(null);
                    setCode(
                      e.target.value
                        .toUpperCase()
                        .split("")
                        .filter((c) => CODE_ALPHABET.includes(c))
                        .join("")
                        .slice(0, CODE_LEN),
                    );
                  }}
                  autoComplete="one-time-code"
                  autoCapitalize="characters"
                  spellCheck={false}
                  inputMode="text"
                  maxLength={CODE_LEN}
                  className="absolute inset-0 z-10 w-full opacity-0"
                  aria-describedby="checkin-code-hint"
                />
                <div className="grid grid-cols-6 gap-2" aria-hidden>
                  {Array.from({ length: CODE_LEN }, (_, i) => (
                    <span
                      key={i}
                      className={cn(
                        "flex h-14 items-center justify-center rounded-xl font-mono text-2xl font-bold ring-1 transition",
                        code[i] ? "bg-brand-50 text-brand-900 ring-brand-300" : "bg-ink-50 text-ink-300 ring-ink-200",
                        i === code.length && "ring-2 ring-brand-500",
                      )}
                    >
                      {code[i] ?? "·"}
                    </span>
                  ))}
                </div>
              </div>
              <p id="checkin-code-hint" className="text-xs text-ink-500">
                {t("codeHint")}
              </p>
              <Button type="submit" size="lg" block disabled={code.length !== CODE_LEN}>
                {t("validate")}
              </Button>
            </form>
          </div>

          <p className="flex gap-2 rounded-2xl bg-amber-50 p-3 text-xs text-amber-900 ring-1 ring-amber-100">
            <Info className="mt-0.5 size-4 shrink-0" />
            {t("demoNote")}
          </p>
        </div>
      )}
    </div>
  );
}

function Success({ outcome }: { outcome: Extract<Outcome, { kind: "ok" }> }) {
  const t = useTranslations("lms.learn.checkin");
  const db = useDB();
  const l = useL();
  const f = useFmt();
  const { course } = slotContext(db, outcome.slot);
  const late = outcome.status === "late";
  return (
    <div className="flex flex-col items-center gap-4 rounded-3xl bg-white px-6 py-10 text-center shadow-card ring-1 ring-ink-100 animate-pop">
      <span className={cn("flex size-24 items-center justify-center rounded-full", late ? "bg-amber-100 text-amber-600" : "bg-emerald-100 text-emerald-600")}>
        {late ? <Clock className="size-12" /> : <CheckCircle2 className="size-12" />}
      </span>
      <h2 className="text-xl font-bold text-ink-900">{outcome.already ? t("already") : late ? t("lateTitle") : t("okTitle")}</h2>
      <p className="text-sm text-ink-600">{late ? t("lateBody", { n: outcome.minutesLate }) : t("okBody")}</p>
      <div className="rounded-2xl bg-ink-50 px-4 py-3 text-sm">
        <div className="font-semibold text-ink-900">{course ? l(course.title) : "—"}</div>
        <div className="text-ink-500">
          {f.dateLong(outcome.slot.date)} · <bdi dir="ltr">{outcome.slot.start}–{outcome.slot.end}</bdi>
        </div>
      </div>
      <Button asChild size="lg" variant="secondary">
        <Link href="/learn/">{t("backHome")}</Link>
      </Button>
    </div>
  );
}

/** Camera preview + BarcodeDetector loop (platform adapter). */
function Scanner({ onResult, onCancel }: { onResult: (raw: string) => void; onCancel: () => void }) {
  const t = useTranslations("lms.learn.checkin");
  const video = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false);
  const done = useRef(onResult);
  useEffect(() => {
    done.current = onResult;
  }, [onResult]);

  useEffect(() => {
    const detector = createQrDetector();
    if (!detector) return;
    let stream: MediaStream | null = null;
    let timer = 0;
    let stopped = false;
    void navigator.mediaDevices
      .getUserMedia({ video: { facingMode: "environment" }, audio: false })
      .then(async (s) => {
        if (stopped) return s.getTracks().forEach((tr) => tr.stop());
        stream = s;
        const el = video.current;
        if (!el) return;
        el.srcObject = s;
        await el.play();
        const tick = async () => {
          if (stopped) return;
          try {
            const codes = await detector.detect(el);
            const hit = codes[0]?.rawValue;
            if (hit) return done.current(hit);
          } catch {
            // frame not ready: try again on the next tick
          }
          timer = window.setTimeout(() => void tick(), 300);
        };
        void tick();
      })
      .catch(() => setFailed(true));
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      stream?.getTracks().forEach((tr) => tr.stop());
    };
  }, []);

  return (
    <div className="relative overflow-hidden rounded-2xl bg-ink-950">
      {failed ? (
        <div className="flex flex-col items-center gap-2 px-4 py-10 text-center text-sm text-white/80">
          <CameraOff className="size-8" />
          {t("cameraError")}
        </div>
      ) : (
        <>
          <video ref={video} muted playsInline className="aspect-square w-full object-cover" />
          <div className="pointer-events-none absolute inset-8 rounded-3xl border-4 border-white/80 shadow-[0_0_0_999px_rgb(0_0_0/0.35)]" />
          <div className="pointer-events-none absolute inset-x-8 top-1/2 h-0.5 bg-accent-400 shadow-[0_0_12px_2px_rgb(248_121_79/0.7)] animate-pulse" />
        </>
      )}
      <button type="button" onClick={onCancel} className="absolute end-3 top-3 flex size-10 items-center justify-center rounded-full bg-black/50 text-white" aria-label={t("stopScan")}>
        <X className="size-5" />
      </button>
    </div>
  );
}
