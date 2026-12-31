"use client";

import { History, ScrollText } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "use-intl";
import { ProgressBar } from "@/components/ui/primitives";

/** Seconds between two position saves while playing. */
const SAVE_EVERY_SEC = 5;
/** Watched ratio that completes a video lesson (plans/06 §E). */
const COMPLETE_AT = 0.9;

const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;

/** HTML5 player resuming at `lastPositionSec`; completes at ≥ 90 % watched. */
export function VideoLesson({
  url, poster, transcript, startAt, done, onComplete, onPosition,
}: {
  url: string; poster?: string; transcript?: string; startAt: number; done: boolean; onComplete: () => void; onPosition: (sec: number) => void;
}) {
  const t = useTranslations("lms.learn.lesson");
  const ref = useRef<HTMLVideoElement>(null);
  const lastSaved = useRef(startAt);
  const completed = useRef(done);
  const [ratio, setRatio] = useState(0);
  const [resumed, setResumed] = useState<number | null>(null);
  const savePos = useRef(onPosition);
  useEffect(() => {
    savePos.current = onPosition;
  }, [onPosition]);

  const save = (sec: number) => {
    const s = Math.floor(sec);
    if (s === lastSaved.current) return;
    lastSaved.current = s;
    savePos.current(s);
  };

  // Save on tab close / reload and on unmount (navigation).
  useEffect(() => {
    const el = ref.current;
    const flush = () => {
      if (el && el.currentTime > 0 && !el.ended) {
        const s = Math.floor(el.currentTime);
        if (s !== lastSaved.current) {
          lastSaved.current = s;
          savePos.current(s);
        }
      }
    };
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, []);

  return (
    <div className="flex flex-col gap-3">
      <div className="overflow-hidden rounded-3xl bg-ink-950 shadow-float ring-1 ring-ink-900">
        <video
          ref={ref}
          src={url}
          poster={poster}
          controls
          playsInline
          preload="metadata"
          className="aspect-video w-full bg-ink-950"
          onLoadedMetadata={(e) => {
            const v = e.currentTarget;
            if (startAt > 0 && startAt < v.duration - 0.5) {
              v.currentTime = startAt;
              setResumed(startAt);
            }
          }}
          onTimeUpdate={(e) => {
            const v = e.currentTarget;
            if (!v.duration) return;
            const r = v.currentTime / v.duration;
            setRatio(r);
            if (!completed.current && r >= COMPLETE_AT) {
              completed.current = true;
              onComplete();
            }
            if (Math.abs(v.currentTime - lastSaved.current) >= SAVE_EVERY_SEC) save(v.currentTime);
          }}
          onPause={(e) => {
            if (!e.currentTarget.ended) save(e.currentTarget.currentTime);
          }}
          onEnded={() => save(0)}
        >
          <track kind="captions" />
        </video>
      </div>
      <div className="flex items-center gap-3 text-xs text-ink-500">
        <ProgressBar value={done ? 1 : ratio} tone={done ? "success" : "accent"} className="h-1.5 flex-1" />
        <span className="shrink-0">{done ? t("videoDone") : t("videoGoal")}</span>
      </div>
      {resumed != null && (
        <p className="inline-flex items-center gap-1.5 self-start rounded-full bg-brand-50 px-3 py-1 text-xs font-medium text-brand-800 animate-fade-in">
          <History className="size-3.5" />
          {t("resumedAt", { time: clock(resumed) })}
        </p>
      )}
      {transcript && (
        <details className="group rounded-2xl bg-white p-4 ring-1 ring-ink-100">
          <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-semibold text-ink-800">
            <ScrollText className="size-4 text-ink-400" />
            {t("transcript")}
          </summary>
          <p className="mt-3 leading-relaxed text-ink-700">{transcript}</p>
        </details>
      )}
    </div>
  );
}
