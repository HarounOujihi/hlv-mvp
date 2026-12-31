"use client";

import type { Draft } from "immer";
import { appendAudit, appendNotification, commit, type CommitResult } from "@/data/actions";
import type { Conflict } from "@/domain/rules/conflicts";
import { SEAT_STATUSES } from "@/domain/rules/training";
import type { DB, Id, MessageRef, SessionSlot, User } from "@/domain/types";

/** Notify every learner holding a seat (or waitlisted) in a session who has an account. */
export function notifyLearners(draft: Draft<DB>, sessionId: Id, msg: { type: string; title: MessageRef; body: MessageRef; link: string; severity?: "info" | "warning" | "critical" }, includeWaitlist = false): void {
  for (const e of Object.values(draft.enrollments)) {
    if (e.sessionId !== sessionId) continue;
    if (!SEAT_STATUSES[e.status] && !(includeWaitlist && (e.status === "waitlisted" || e.status === "pending"))) continue;
    const userId = draft.learners[e.learnerId]?.userId;
    if (userId) appendNotification(draft, { userId, ...msg });
  }
}

export function notifyTrainer(draft: Draft<DB>, trainerId: Id, msg: { type: string; title: MessageRef; body: MessageRef; link: string; severity?: "info" | "warning" | "critical" }): void {
  const userId = draft.trainers[trainerId]?.userId;
  if (userId) appendNotification(draft, { userId, ...msg });
}

/** Store a confirmed warning key on the given slots. */
export function markOverridden(draft: Draft<DB>, slotIds: Id[], key: string): void {
  for (const id of slotIds) {
    const slot = draft.slots[id];
    if (slot && !slot.conflictOverrides?.includes(key)) slot.conflictOverrides = [...(slot.conflictOverrides ?? []), key];
  }
}

/** Confirmed warnings: stored on the slot (`conflictOverrides`) + one audit entry each. */
export function recordOverrides(draft: Draft<DB>, user: User, slotIds: Id[], confirmed: { conflict: Conflict; text: string }[]): void {
  for (const { conflict, text } of confirmed) {
    markOverridden(draft, conflict.slotIds.filter((s) => slotIds.includes(s)), conflict.key);
    const target = conflict.slotIds.find((s) => slotIds.includes(s)) ?? conflict.slotIds[0];
    appendAudit(draft, user, {
      action: "slot.conflict_override",
      entityType: "slot",
      entityId: target,
      siteId: target ? draft.slots[target]?.siteId : undefined,
      reason: text,
      meta: { rule: conflict.rule, key: conflict.key },
    });
  }
}

export type SlotPatch = Partial<Pick<SessionSlot, "date" | "start" | "end" | "roomId" | "trainerId">>;

export function updateSlot(user: User, slot: SessionSlot, patch: SlotPatch, reason: string, confirmed: { conflict: Conflict; text: string }[]): CommitResult {
  const before = { date: slot.date, start: slot.start, end: slot.end, roomId: slot.roomId ?? null, trainerId: slot.trainerId };
  const after = { ...before, ...patch };
  const action = patch.trainerId && patch.trainerId !== slot.trainerId && !patch.date ? "slot.change_trainer" : "slot.reschedule";
  return commit(user, { perm: "slot.manage", action, entityType: "slot", entityId: slot.id, siteId: slot.siteId, before, after, reason }, (d) => {
    const s = d.slots[slot.id];
    if (!s) return;
    Object.assign(s, patch);
    recordOverrides(d, user, [slot.id], confirmed);
    const msg = {
      type: "slot.changed",
      title: { key: "training.notif.slotChangedTitle" },
      body: { key: "training.notif.slotChangedBody", params: { date: after.date, start: after.start, end: after.end } },
      link: "/learn/planning/",
    };
    notifyLearners(d, slot.sessionId, msg);
    notifyTrainer(d, after.trainerId, { ...msg, link: `/teach/slot/?id=${slot.id}` });
    if (after.trainerId !== slot.trainerId) notifyTrainer(d, slot.trainerId, { ...msg, link: "/teach/planning/" });
  });
}

export function cancelSlot(user: User, slot: SessionSlot, reason: string): CommitResult {
  return commit(user, { perm: "slot.manage", action: "slot.cancel", entityType: "slot", entityId: slot.id, siteId: slot.siteId, before: { status: slot.status }, after: { status: "cancelled" }, reason }, (d) => {
    const s = d.slots[slot.id];
    if (!s) return;
    s.status = "cancelled";
    s.cancelReason = reason;
    const msg = {
      type: "slot.cancelled",
      title: { key: "training.notif.slotCancelledTitle" },
      body: { key: "training.notif.slotCancelledBody", params: { date: slot.date, start: slot.start } },
      link: "/learn/planning/",
      severity: "warning" as const,
    };
    notifyLearners(d, slot.sessionId, msg);
    notifyTrainer(d, slot.trainerId, { ...msg, link: "/teach/planning/" });
  });
}
