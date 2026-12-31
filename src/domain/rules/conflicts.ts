// Planning conflict engine (plans/06 §C2). Pure: no store, no clock, no i18n.
// Messages are rendered by the UI from `rule` + `params` (ids, dates, numbers).
import type { DB, HHmm, Id, ISODate, Room, Session, SessionSlot, Trainer } from "../types";
import { addDays, minutesOf, startOfWeek, toHHmm, weekday } from "../../lib/dates";

export type ConflictRule =
  | "trainer_overlap"
  | "room_overlap"
  | "trainer_unavailable"
  | "outside_availability"
  | "trainer_travel"
  | "room_capacity"
  | "trainer_overload"
  | "holiday"
  | "outside_session_dates"
  | "learner_overlap";

export type ConflictSeverity = "error" | "warning";

export const CONFLICT_SEVERITY: Record<ConflictRule, ConflictSeverity> = {
  trainer_overlap: "error",
  room_overlap: "error",
  trainer_unavailable: "error",
  outside_availability: "warning",
  trainer_travel: "warning",
  room_capacity: "warning",
  trainer_overload: "warning",
  holiday: "warning",
  outside_session_dates: "error",
  learner_overlap: "warning",
};

export interface SlotSuggestion {
  slotId: Id;
  date: ISODate;
  start: HHmm;
  end: HHmm;
}

export interface Conflict {
  /** Stable key (rule + subject): used for overrides and de-duplication. */
  key: string;
  rule: ConflictRule;
  severity: ConflictSeverity;
  /** Slots involved, chronological. */
  slotIds: Id[];
  params: Record<string, string | number>;
  suggestion?: SlotSuggestion;
}

export type PlannedSlot = Pick<SessionSlot, "id" | "sessionId" | "siteId" | "date" | "start" | "end" | "roomId" | "trainerId" | "status">;
export type SessionInfo = Pick<Session, "id" | "capacity" | "startDate" | "endDate">;

export interface ConflictContext {
  /** Existing slots (any status; cancelled ones are ignored). */
  slots: PlannedSlot[];
  sessions: Record<Id, SessionInfo>;
  trainers: Record<Id, Trainer>;
  rooms: Record<Id, Room>;
  /** National (no siteId) and site-local holidays. */
  holidays: { date: ISODate; siteId?: Id | null; label?: unknown }[];
  /** Minimum gap between two slots of one trainer on different sites. */
  travelMinutes?: number;
  /** Working hours searched by suggestions. */
  workDay?: { start: HHmm; end: HHmm };
  /** Suggestions never propose a date before this one (usually today)… */
  notBefore?: ISODate;
  /** …nor, on that day, a start before this time. */
  nowTime?: HHmm;
}

export const DEFAULT_TRAVEL_MINUTES = 60;

/** Build the context from the whole DB (holidays = national + per-site local days). */
export function contextFromDB(db: DB, opts: Pick<ConflictContext, "travelMinutes" | "notBefore" | "nowTime" | "workDay"> = {}): ConflictContext {
  const holidays: ConflictContext["holidays"] = Object.values(db.holidays).map((h) => ({ date: h.date, siteId: h.siteId ?? null }));
  for (const site of Object.values(db.sites)) for (const date of site.settings.localHolidays) holidays.push({ date, siteId: site.id });
  return { slots: Object.values(db.slots), sessions: db.sessions, trainers: db.trainers, rooms: db.rooms, holidays, ...opts };
}

const active = (s: PlannedSlot) => s.status !== "cancelled";
const isVirtual = (room: Room | undefined) => !room || room.kind === "virtual" || room.siteId === null;
const chrono = (a: PlannedSlot, b: PlannedSlot) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start) || a.id.localeCompare(b.id);
const timeOverlap = (a: PlannedSlot, b: PlannedSlot) =>
  a.date === b.date && minutesOf(a.start) < minutesOf(b.end) && minutesOf(b.start) < minutesOf(a.end);
const hoursOf = (s: Pick<PlannedSlot, "start" | "end">) => Math.max(0, minutesOf(s.end) - minutesOf(s.start)) / 60;

function isHoliday(ctx: ConflictContext, date: ISODate, siteId: Id): boolean {
  return ctx.holidays.some((h) => h.date === date && (h.siteId == null || h.siteId === siteId));
}

function unavailabilityOn(trainer: Trainer | undefined, date: ISODate) {
  return trainer?.unavailability.find((u) => u.from <= date && date <= u.to);
}

function withinAvailability(trainer: Trainer | undefined, slot: Pick<PlannedSlot, "date" | "start" | "end">): boolean {
  if (!trainer || trainer.availability.length === 0) return true;
  const wd = weekday(slot.date);
  return trainer.availability.some((a) => a.weekday === wd && a.start <= slot.start && slot.end <= a.end);
}

/**
 * Conflicts raised by `candidates` against the existing slots and among themselves.
 * Candidates replace existing slots with the same id (reschedule / edit).
 */
export function detectConflicts(candidates: PlannedSlot[], ctx: ConflictContext): Conflict[] {
  const cand = candidates.filter(active);
  const candIds = new Set(cand.map((c) => c.id));
  const universe = [...ctx.slots.filter((s) => active(s) && !candIds.has(s.id)), ...cand];
  const byDate = new Map<ISODate, PlannedSlot[]>();
  for (const s of universe) {
    const list = byDate.get(s.date);
    if (list) list.push(s);
    else byDate.set(s.date, [s]);
  }
  const travel = ctx.travelMinutes ?? DEFAULT_TRAVEL_MINUTES;
  const out = new Map<string, Conflict>();
  const add = (c: Omit<Conflict, "severity">) => {
    if (!out.has(c.key)) out.set(c.key, { ...c, severity: CONFLICT_SEVERITY[c.rule] });
  };

  for (const s of cand) {
    const sameDay = byDate.get(s.date) ?? [];
    for (const o of sameDay) {
      if (o.id === s.id) continue;
      const [a, b] = [s, o].sort(chrono) as [PlannedSlot, PlannedSlot];
      const pair = `${a.id}|${b.id}`;
      if (s.trainerId && s.trainerId === o.trainerId) {
        if (timeOverlap(s, o)) add({ key: `trainer_overlap:${pair}`, rule: "trainer_overlap", slotIds: [a.id, b.id], params: { trainerId: s.trainerId, date: s.date, start: a.start, end: a.end, otherStart: b.start, otherEnd: b.end } });
        if (s.siteId !== o.siteId) {
          const gap = minutesOf(b.start) - minutesOf(a.end);
          if (gap < travel) add({ key: `trainer_travel:${pair}`, rule: "trainer_travel", slotIds: [a.id, b.id], params: { trainerId: s.trainerId, date: s.date, gap: Math.max(0, gap), min: travel, fromSiteId: a.siteId, toSiteId: b.siteId } });
        }
      }
      if (s.roomId && s.roomId === o.roomId && !isVirtual(ctx.rooms[s.roomId]) && timeOverlap(s, o)) {
        add({ key: `room_overlap:${pair}`, rule: "room_overlap", slotIds: [a.id, b.id], params: { roomId: s.roomId, date: s.date, start: a.start, end: a.end, otherStart: b.start, otherEnd: b.end } });
      }
    }

    const trainer = ctx.trainers[s.trainerId];
    const off = unavailabilityOn(trainer, s.date);
    if (off) add({ key: `trainer_unavailable:${s.id}`, rule: "trainer_unavailable", slotIds: [s.id], params: { trainerId: s.trainerId, date: s.date, from: off.from, to: off.to, reason: off.reason } });
    else if (!withinAvailability(trainer, s)) add({ key: `outside_availability:${s.id}`, rule: "outside_availability", slotIds: [s.id], params: { trainerId: s.trainerId, date: s.date, start: s.start, end: s.end } });

    if (isHoliday(ctx, s.date, s.siteId)) add({ key: `holiday:${s.id}`, rule: "holiday", slotIds: [s.id], params: { date: s.date, siteId: s.siteId } });

    const session = ctx.sessions[s.sessionId];
    if (session && (s.date < session.startDate || s.date > session.endDate)) {
      add({ key: `outside_session_dates:${s.id}`, rule: "outside_session_dates", slotIds: [s.id], params: { date: s.date, from: session.startDate, to: session.endDate } });
    }
  }

  // Room capacity: one warning per session × room.
  const capGroups = new Map<string, PlannedSlot[]>();
  for (const s of cand) {
    const room = s.roomId ? ctx.rooms[s.roomId] : undefined;
    const session = ctx.sessions[s.sessionId];
    if (!room || isVirtual(room) || !session || session.capacity <= room.capacity) continue;
    const k = `${s.sessionId}:${room.id}`;
    const list = capGroups.get(k);
    if (list) list.push(s);
    else capGroups.set(k, [s]);
  }
  for (const [k, list] of capGroups) {
    const first = list[0];
    if (!first?.roomId) continue;
    const room = ctx.rooms[first.roomId];
    const session = ctx.sessions[first.sessionId];
    if (!room || !session) continue;
    add({ key: `room_capacity:${k}`, rule: "room_capacity", slotIds: list.sort(chrono).map((s) => s.id), params: { roomId: room.id, sessionId: session.id, capacity: session.capacity, roomCapacity: room.capacity } });
  }

  // Trainer weekly load: one warning per trainer × ISO week touched by a candidate.
  const weeks = new Set(cand.map((s) => `${s.trainerId}|${startOfWeek(s.date)}`));
  for (const w of weeks) {
    const [trainerId, monday] = w.split("|") as [Id, ISODate];
    const trainer = ctx.trainers[trainerId];
    if (!trainer) continue;
    const sunday = addDays(monday, 6);
    const inWeek = universe.filter((s) => s.trainerId === trainerId && s.date >= monday && s.date <= sunday).sort(chrono);
    const hours = inWeek.reduce((h, s) => h + hoursOf(s), 0);
    if (hours > trainer.maxHoursPerWeek) {
      add({ key: `trainer_overload:${trainerId}:${monday}`, rule: "trainer_overload", slotIds: inWeek.map((s) => s.id), params: { trainerId, week: monday, hours: Math.round(hours * 10) / 10, max: trainer.maxHoursPerWeek } });
    }
  }

  const result = [...out.values()];
  for (const c of result) {
    const target = suggestionTarget(c, universe);
    if (target) {
      const free = suggestNextFree(target, ctx, universe);
      if (free) c.suggestion = { slotId: target.id, ...free };
    }
  }
  return result.sort((a, b) => (a.severity === b.severity ? 0 : a.severity === "error" ? -1 : 1) || firstDate(a, universe).localeCompare(firstDate(b, universe)));
}

/** Every conflict among all active slots (global "Conflits" panel). */
export function allConflicts(ctx: ConflictContext, filter?: (slot: PlannedSlot) => boolean): Conflict[] {
  const pool = ctx.slots.filter((s) => active(s) && (!filter || filter(s)));
  return detectConflicts(pool, ctx);
}

function firstDate(c: Conflict, universe: PlannedSlot[]): string {
  const s = universe.find((u) => u.id === c.slotIds[0]);
  return s ? `${s.date}${s.start}` : "";
}

const MOVABLE: Partial<Record<ConflictRule, true>> = {
  trainer_overlap: true, room_overlap: true, trainer_unavailable: true, outside_availability: true, trainer_travel: true, holiday: true,
};

/** The slot a suggestion would move: the later one of a pair. */
function suggestionTarget(c: Conflict, universe: PlannedSlot[]): PlannedSlot | undefined {
  if (!MOVABLE[c.rule]) return undefined;
  const id = c.slotIds[c.slotIds.length - 1];
  return universe.find((s) => s.id === id);
}

/**
 * Next free time for the slot's trainer and room, same duration: same day first, then the
 * following 7 days, then the previous 7, within working hours. Never earlier than `notBefore`/`nowTime`.
 */
export function suggestNextFree(
  slot: PlannedSlot,
  ctx: ConflictContext,
  universe: PlannedSlot[] = ctx.slots.filter(active),
): { date: ISODate; start: HHmm; end: HHmm } | null {
  const duration = minutesOf(slot.end) - minutesOf(slot.start);
  if (duration <= 0) return null;
  const day = ctx.workDay ?? { start: "08:00", end: "18:00" };
  const trainer = ctx.trainers[slot.trainerId];
  const room = slot.roomId ? ctx.rooms[slot.roomId] : undefined;
  const session = ctx.sessions[slot.sessionId];
  const travel = ctx.travelMinutes ?? DEFAULT_TRAVEL_MINUTES;
  const others = universe.filter((s) => s.id !== slot.id && active(s));
  const offsets = [0, 1, 2, 3, 4, 5, 6, 7, -1, -2, -3, -4, -5, -6, -7];

  for (const off of offsets) {
    const date = addDays(slot.date, off);
    if (ctx.notBefore && date < ctx.notBefore) continue;
    if (weekday(date) === 7) continue;
    if (session && (date < session.startDate || date > session.endDate)) continue;
    if (unavailabilityOn(trainer, date) || isHoliday(ctx, date, slot.siteId)) continue;
    const sameDay = others.filter((s) => s.date === date);
    const earliest = Math.max(minutesOf(day.start), ctx.nowTime && date === ctx.notBefore ? minutesOf(ctx.nowTime) : 0);
    for (let m = Math.ceil(earliest / 30) * 30; m + duration <= minutesOf(day.end); m += 30) {
      const cand: PlannedSlot = { ...slot, date, start: toHHmm(m), end: toHHmm(m + duration) };
      if (off === 0 && cand.start === slot.start) continue;
      if (!withinAvailability(trainer, cand)) continue;
      const clash = sameDay.some((o) => {
        if (o.trainerId === slot.trainerId) {
          if (timeOverlap(cand, o)) return true;
          if (o.siteId !== slot.siteId) {
            const [a, b] = [cand, o].sort(chrono) as [PlannedSlot, PlannedSlot];
            if (minutesOf(b.start) - minutesOf(a.end) < travel) return true;
          }
        }
        return !!slot.roomId && o.roomId === slot.roomId && !isVirtual(room) && timeOverlap(cand, o);
      });
      if (!clash) return { date, start: cand.start, end: cand.end };
    }
  }
  return null;
}

/** Learner double-booking: the session's slots against the learner's other enrolled sessions. */
export function learnerOverlaps(sessionSlots: PlannedSlot[], otherSlots: PlannedSlot[], learnerId: Id): Conflict[] {
  const out: Conflict[] = [];
  for (const s of sessionSlots.filter(active)) {
    for (const o of otherSlots.filter(active)) {
      if (o.sessionId === s.sessionId || !timeOverlap(s, o)) continue;
      out.push({
        key: `learner_overlap:${learnerId}:${s.id}|${o.id}`,
        rule: "learner_overlap",
        severity: CONFLICT_SEVERITY.learner_overlap,
        slotIds: [s.id, o.id],
        params: { learnerId, date: s.date, start: s.start, end: s.end, otherSessionId: o.sessionId },
      });
    }
  }
  return out;
}

/** Hours already planned for a trainer in the ISO week of `date` (active slots). */
export function weeklyHours(slots: PlannedSlot[], trainerId: Id, date: ISODate): number {
  const monday = startOfWeek(date);
  const sunday = addDays(monday, 6);
  return slots.filter((s) => active(s) && s.trainerId === trainerId && s.date >= monday && s.date <= sunday).reduce((h, s) => h + hoursOf(s), 0);
}

export function isOverridden(c: Conflict, slots: Record<Id, Pick<SessionSlot, "conflictOverrides">>): boolean {
  return c.severity === "warning" && c.slotIds.some((id) => slots[id]?.conflictOverrides?.includes(c.key));
}
