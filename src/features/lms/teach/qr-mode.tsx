"use client";

import { Info, Users, X } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { createPortal } from "react-dom";
import { useTranslations } from "use-intl";
import { Avatar } from "@/components/ui/primitives";
import { useCollection } from "@/data/store";
import { attendanceCode, qrPayload } from "@/domain/rules/training";
import type { Attendance, SessionSlot } from "@/domain/types";
import { qrWindow, useNow } from "@/lib/clock";
import { useFmt } from "@/lib/i18n";

/**
 * Full-screen rotating QR + 6-char code with a live check-in counter (plans/06 §D2).
 * Portalled to <body>: inside the animated page its z-index would stay under the sticky app header.
 */
export function QrMode({ slot, marks, rosterSize, title, onClose }: { slot: SessionSlot; marks: Attendance[]; rosterSize: number; title: string; onClose: () => void }) {
  const t = useTranslations("lms.teach.qr");
  const f = useFmt();
  const learners = useCollection("learners");
  const nowMs = useNow(1000);
  const secret = slot.attendanceSecret;
  if (!secret) return null;
  const code = attendanceCode(secret, slot.id, qrWindow(nowMs));
  const remaining = 30 - Math.floor((nowMs % 30_000) / 1000);
  const checkIns = marks.filter((a) => a.method === "qr" || a.method === "code").sort((a, b) => b.markedAt.localeCompare(a.markedAt));
  const present = marks.filter((a) => a.status === "present" || a.status === "late").length;
  const r = 20;
  const c = 2 * Math.PI * r;

  return createPortal(
    <div className="fixed inset-0 z-[60] flex flex-col overflow-y-auto bg-hero text-white animate-fade-in" role="dialog" aria-modal aria-label={t("title")}>
      <div className="flex items-center justify-between gap-3 px-4 pb-2 pt-safe sm:px-8">
        <div className="min-w-0 pt-4">
          <div className="text-xs font-semibold uppercase tracking-widest text-brand-200">{t("title")}</div>
          <div className="truncate text-lg font-semibold">{title}</div>
        </div>
        <button type="button" onClick={onClose} className="mt-4 flex size-11 shrink-0 items-center justify-center rounded-full bg-white/10 hover:bg-white/20" aria-label={t("close")}>
          <X className="size-6" />
        </button>
      </div>

      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-center gap-6 px-4 py-4 lg:flex-row lg:items-center lg:justify-center lg:gap-12">
        <div className="flex flex-col items-center gap-4">
          <div className="rounded-[2rem] bg-white p-4 shadow-float sm:p-5">
            <QRCodeSVG value={qrPayload(slot.id, code)} size={260} level="M" marginSize={1} fgColor="#0e1116" className="size-[min(68vw,320px)] h-auto" />
          </div>
          <div className="flex items-center gap-3" dir="ltr">
            <span className="font-mono text-4xl font-bold tracking-[0.3em] sm:text-5xl" aria-label={t("codeLabel")}>
              {code}
            </span>
            <span className="relative flex size-12 items-center justify-center" aria-label={t("renewsIn", { s: remaining })}>
              <svg className="absolute inset-0 -rotate-90" viewBox="0 0 48 48">
                <circle cx="24" cy="24" r={r} stroke="rgb(255 255 255 / 0.15)" strokeWidth="4" fill="none" />
                <circle cx="24" cy="24" r={r} stroke="var(--color-accent-400)" strokeWidth="4" fill="none" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - remaining / 30)} className="transition-[stroke-dashoffset] duration-1000 ease-linear" />
              </svg>
              <span className="text-sm font-bold tabular">{remaining}</span>
            </span>
          </div>
          <p className="text-sm text-white/70">{t("hint")}</p>
        </div>

        <div className="flex w-full max-w-sm flex-col gap-3">
          <div className="flex items-center gap-4 rounded-3xl bg-white/10 p-4 ring-1 ring-white/15">
            <span className="flex size-12 items-center justify-center rounded-2xl bg-accent-500">
              <Users className="size-6" />
            </span>
            <div>
              <div key={present} className="text-4xl font-bold tabular animate-pop" aria-live="polite">
                {present}
                <span className="text-xl text-white/50"> / {rosterSize}</span>
              </div>
              <div className="text-sm text-white/70">{t("counter")}</div>
            </div>
          </div>
          {checkIns.length > 0 && (
            <ul className="flex max-h-56 flex-col gap-1.5 overflow-y-auto">
              {checkIns.slice(0, 8).map((a) => {
                const lr = learners[a.learnerId];
                const name = lr ? `${lr.firstName} ${lr.lastName}` : "—";
                return (
                  <li key={a.id} className="flex items-center gap-2.5 rounded-2xl bg-white/5 px-3 py-2 text-sm animate-slide-up">
                    <Avatar name={name} size="sm" className="ring-0" />
                    <span className="min-w-0 flex-1 truncate">{name}</span>
                    <span className="text-xs text-white/60 tabular" dir="ltr">
                      {f.time(a.markedAt)}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="flex gap-2.5 rounded-2xl bg-amber-400/15 p-3 text-sm text-amber-100 ring-1 ring-amber-300/30">
            <Info className="mt-0.5 size-4 shrink-0" />
            <p>{t("demoNote")}</p>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
