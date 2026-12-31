"use client";

import { useEffect, useState } from "react";
import { useDBStore } from "@/data/store";
import { localParts } from "./dates";
import type { HHmm, ISODate } from "@/domain/types";

/**
 * Demo clock. Ticks from the anchor stored in the shared DB, so every tab agrees:
 * now = anchor.demoTime + (real elapsed since anchor.realTime).
 */
export function now(): number {
  const anchor = useDBStore.getState().db?.meta.demoAnchor;
  const real = Date.now(); // the only place reading the real clock (lint-exempt file)
  if (!anchor) return real;
  return anchor.demoTime + (real - anchor.realTime);
}

export function nowISO(): string {
  return new Date(now()).toISOString();
}

export function today(): ISODate {
  return localParts(now()).date;
}

export function nowTime(): HHmm {
  return localParts(now()).time;
}

/** 30-second window shared by trainer and learner tabs for attendance codes. */
export function qrWindow(at: number = now()): number {
  return Math.floor(at / 30_000);
}

/** Re-render every `intervalMs` with the current demo time (ms). */
export function useNow(intervalMs = 30_000): number {
  const [t, setT] = useState(now);
  useEffect(() => {
    const id = window.setInterval(() => setT(now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return t;
}
