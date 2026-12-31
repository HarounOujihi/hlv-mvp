"use client";

import { appendNotification, usersWith } from "@/data/actions";
import { getDB, mutateDB } from "@/data/store";
import { diffDays, localParts, minutesOf } from "@/lib/dates";
import { now, nowISO } from "@/lib/clock";
import { publishInDraft } from "./publish";

const LOCK_KEY = "hlv-scheduler-lock";
const TICK_MS = 15_000;
const tabId = Math.random().toString(36).slice(2);

/** One tab runs the scheduler at a time (lock refreshed every tick, stolen after 2 ticks). */
function holdLock(): boolean {
  const realNow = Date.now(); // lock timing is wall-clock, not business time
  try {
    const lock = JSON.parse(localStorage.getItem(LOCK_KEY) ?? "null") as { tab: string; at: number } | null;
    if (lock && lock.tab !== tabId && realNow - lock.at < TICK_MS * 2) return false;
    localStorage.setItem(LOCK_KEY, JSON.stringify({ tab: tabId, at: realNow }));
    return true;
  } catch {
    return true;
  }
}

/**
 * Time-driven automation on the demo clock (plans/15 §4): publishes due scheduled
 * announcements, reminds trainers 60 min before a slot, nudges approvers after 48 h.
 * Idempotent through `dedupeKey`; writes nothing when there is nothing to do.
 */
export function runScheduler(): void {
  const db = getDB();
  const t = now();
  const { date, minutes } = localParts(t);
  const at = nowISO();
  const existing = new Set(Object.values(db.notifications).map((n) => n.dedupeKey).filter(Boolean));

  const due = Object.values(db.announcements).filter((a) => a.status === "scheduled" && a.scheduledFor && Date.parse(a.scheduledFor) <= t);

  const reminders = Object.values(db.slots).filter((s) => {
    if (s.status !== "scheduled" || s.date !== date || s.attendanceClosedAt) return false;
    const delta = minutesOf(s.start) - minutes;
    return delta > 0 && delta <= 60 && !existing.has(`slot-reminder:${s.id}`);
  });

  const stale = Object.values(db.leaveRequests).filter(
    (l) => (l.status === "submitted" || l.status === "manager_approved") && l.submittedAt && diffDays(date, l.submittedAt.slice(0, 10)) >= 2,
  );
  const staleTargets = stale.flatMap((l) => {
    const perm = l.status === "submitted" ? "leave.approve.site" : "leave.approve.hr";
    return usersWith(perm, l.siteId)
      .map((u) => ({ leave: l, user: u, key: `leave-stale:${l.id}:${l.status}:${u.id}` }))
      .filter((x) => !existing.has(x.key));
  });

  if (!due.length && !reminders.length && !staleTargets.length) return;

  mutateDB((d) => {
    for (const a of due) publishInDraft(d, a.id, at);
    for (const s of reminders) {
      const trainer = d.trainers[s.trainerId];
      const session = d.sessions[s.sessionId];
      const course = session ? d.courses[session.courseId] : undefined;
      const room = s.roomId ? d.rooms[s.roomId] : undefined;
      if (!trainer) continue;
      appendNotification(d, {
        userId: trainer.userId,
        type: "slot.reminder",
        title: { key: "comms.notif.slotReminderTitle", params: { time: s.start } },
        body: { key: "comms.notif.slotReminderBody", params: { course: course ? { ...course.title } : "", room: room ? { ...room.name } : "—" } },
        link: `/teach/slot/?id=${s.id}`,
        severity: "warning",
        dedupeKey: `slot-reminder:${s.id}`,
      });
    }
    for (const { leave, user, key } of staleTargets) {
      const emp = d.employees[leave.employeeId];
      appendNotification(d, {
        userId: user.id,
        type: "leave.stale",
        title: { key: "comms.notif.leaveStaleTitle" },
        body: { key: "comms.notif.leaveStaleBody", params: { employee: emp ? `${emp.firstName} ${emp.lastName}` : "—", from: leave.startDate, to: leave.endDate } },
        link: `/hr/leave/view/?id=${leave.id}`,
        severity: "warning",
        dedupeKey: key,
      });
    }
  });
}

export function installScheduler(): () => void {
  const tick = () => {
    if (holdLock()) runScheduler();
  };
  tick();
  const id = window.setInterval(tick, TICK_MS);
  return () => window.clearInterval(id);
}
