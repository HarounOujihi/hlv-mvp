import type {
  Attendance, AttendanceStatus, Enrollment, HHmm, ISODate, LocalizedText, Session, SessionSlot, SessionStatus,
} from "@/domain/types";
import { addDays, minutesOf, toHHmm, weekday } from "@/lib/dates";
import { cyrb53, encodeCode } from "@/lib/hash";
import { DEMO_TODAY, L, SITE_HM, SITE_SS, U, at, pad, type SeedCtx } from "./ctx";

type SlotPatch = Partial<Pick<SessionSlot, "date" | "start" | "end" | "roomId" | "trainerId">>;

interface SessionSpec {
  id: string;
  course: string;
  status: SessionStatus;
  start: ISODate;
  days: number[];
  time: [HHmm, HHmm];
  n: number;
  cap: number;
  minP?: number;
  room: string;
  trainer: string;
  co?: string[];
  enrolled: number;
  waitlist?: number;
  company?: string;
  b2b?: string;
  title?: LocalizedText;
  cancelReason?: string;
  cancelledAt?: ISODate;
  byDate?: Record<ISODate, SlotPatch>;
  extra?: (Pick<SessionSlot, "date" | "start" | "end"> & SlotPatch)[];
  forced?: string[]; // learner ids that must be enrolled
}

const M = 1, Tu = 2, W = 3, Th = 4, F = 5;
const RAMI = "lrn_hm_001";
const SALMA = "lrn_ss_001";

/** 42 sessions: 18 completed/closed, 9 ongoing, 8 open, 2 full, 3 planned/draft, 2 cancelled. */
const SPECS: SessionSpec[] = [
  // ── Completed / closed (Oct–Dec 2026) ──
  { id: "ses_hm_001", course: "hot101", status: "closed", start: "2026-10-05", days: [M, W, F], time: ["08:30", "12:30"], n: 15, cap: 18, room: "room_hm_resto", trainer: "trn_hm_01", enrolled: 18,
    title: L("Service en salle — fondamentaux (groupe A)", "Restaurant service — fundamentals (group A)", "خدمة القاعة — الأساسيات (المجموعة أ)") },
  { id: "ses_hm_002", course: "cui101", status: "closed", start: "2026-10-06", days: [Tu, Th], time: ["08:30", "14:30"], n: 20, cap: 12, room: "room_hm_cuisine", trainer: "trn_hm_02", enrolled: 12 },
  { id: "ses_hm_003", course: "hyg100", status: "closed", start: "2026-10-13", days: [Tu, Th], time: ["09:00", "12:30"], n: 4, cap: 20, room: "room_hm_a", trainer: "trn_hm_03", enrolled: 20 },
  { id: "ses_hm_004", course: "hyg100", status: "closed", start: "2026-11-03", days: [Tu, Th], time: ["14:00", "17:30"], n: 4, cap: 12, room: "room_hm_a", trainer: "trn_hm_03", enrolled: 10, company: "cmp_orangers", b2b: "b2b_08" },
  { id: "ses_hm_005", course: "sec110", status: "closed", start: "2026-11-16", days: [M, W], time: ["08:30", "12:30"], n: 3, cap: 12, room: "room_hm_b", trainer: "trn_ext_04", enrolled: 10, company: "cmp_orangers", b2b: "b2b_08" },
  { id: "ses_hm_006", course: "mgt200", status: "closed", start: "2026-10-06", days: [Tu, Th], time: ["14:00", "17:30"], n: 8, cap: 16, room: "room_hm_a", trainer: "trn_ext_01", enrolled: 15 },
  { id: "ses_hm_007", course: "bur100", status: "closed", start: "2026-10-19", days: [M, W], time: ["14:00", "17:00"], n: 7, cap: 14, room: "room_hm_info", trainer: "trn_ext_03", enrolled: 14 },
  { id: "ses_hm_008", course: "cui150", status: "closed", start: "2026-10-12", days: [M, W], time: ["08:30", "14:30"], n: 13, cap: 12, room: "room_hm_cuisine", trainer: "trn_ext_02", enrolled: 11 },
  { id: "ses_hm_009", course: "lng110", status: "completed", start: "2026-10-07", days: [M, W], time: ["17:30", "20:30"], n: 16, cap: 16, room: "room_hm_b", trainer: "trn_ext_01", enrolled: 16 },
  // Rami's certified course (closed).
  { id: "ses_hm_010", course: "sof100", status: "closed", start: "2026-11-23", days: [M, W], time: ["09:00", "12:30"], n: 4, cap: 18, room: "room_hm_a", trainer: "trn_hm_01", enrolled: 17, forced: [RAMI] },
  { id: "ses_hm_011", course: "hot210", status: "completed", start: "2026-11-03", days: [Tu, Th], time: ["08:30", "12:30"], n: 10, cap: 12, room: "room_hm_b", trainer: "trn_hm_04", enrolled: 10 },
  { id: "ses_hm_012", course: "hot201", status: "completed", start: "2026-10-12", days: [M, W, F], time: ["12:30", "17:30"], n: 16, cap: 18, room: "room_hm_a", trainer: "trn_hm_04", enrolled: 16 },
  { id: "ses_ss_001", course: "hot101", status: "closed", start: "2026-10-05", days: [M, W, F], time: ["08:30", "12:30"], n: 15, cap: 20, room: "room_ss_1", trainer: "trn_ss_03", enrolled: 19 },
  { id: "ses_ss_002", course: "lng110", status: "closed", start: "2026-10-06", days: [Tu, Th], time: ["09:00", "12:00"], n: 16, cap: 16, room: "room_ss_lang", trainer: "trn_ss_01", enrolled: 16 },
  { id: "ses_ss_003", course: "sof100", status: "completed", start: "2026-11-10", days: [Tu, Th], time: ["14:00", "17:30"], n: 4, cap: 14, room: "room_ss_2", trainer: "trn_ss_03", enrolled: 12, company: "cmp_horizon", b2b: "b2b_07", forced: [SALMA] },
  { id: "ses_ss_004", course: "bur100", status: "closed", start: "2026-10-19", days: [M, W], time: ["14:00", "17:00"], n: 7, cap: 12, room: "room_ss_info", trainer: "trn_ss_02", enrolled: 12 },
  { id: "ses_ss_005", course: "lng120", status: "closed", start: "2026-10-12", days: [M, W], time: ["17:00", "20:00"], n: 14, cap: 24, room: "room_virtual", trainer: "trn_ext_05", enrolled: 22 },
  { id: "ses_ss_006", course: "hyg100", status: "closed", start: "2026-11-30", days: [M, W], time: ["09:00", "12:30"], n: 4, cap: 18, room: "room_ss_2", trainer: "trn_ext_02", enrolled: 18 },
  // ── Ongoing (spanning 15/01/2027) ──
  { id: "ses_hm_013", course: "hot101", status: "ongoing", start: "2026-12-14", days: [M, W, F], time: ["09:00", "12:00"], n: 20, cap: 16, room: "room_hm_resto", trainer: "trn_hm_01", enrolled: 14, forced: [RAMI],
    title: L("Service en salle — fondamentaux (groupe B)", "Restaurant service — fundamentals (group B)", "خدمة القاعة — الأساسيات (المجموعة ب)"),
    byDate: { "2027-01-22": { roomId: "room_hm_b" } } },
  { id: "ses_hm_014", course: "cui101", status: "ongoing", start: "2026-12-15", days: [Tu, Th, F], time: ["09:00", "13:00"], n: 36, cap: 12, room: "room_hm_cuisine", trainer: "trn_hm_02", enrolled: 12 },
  { id: "ses_ss_007", course: "lng110", status: "ongoing", start: "2026-12-07", days: [M, W, F], time: ["10:00", "12:00"], n: 24, cap: 16, room: "room_ss_lang", trainer: "trn_ss_01", enrolled: 16, forced: [SALMA] },
  { id: "ses_ss_008", course: "bur100", status: "ongoing", start: "2027-01-06", days: [W, F], time: ["14:00", "17:00"], n: 7, cap: 14, room: "room_virtual", trainer: "trn_ss_02", enrolled: 12 },
  { id: "ses_hm_015", course: "hyg100", status: "ongoing", start: "2027-01-11", days: [M, W, F], time: ["14:00", "17:00"], n: 5, cap: 14, room: "room_hm_a", trainer: "trn_hm_03", enrolled: 12, company: "cmp_jasmin", b2b: "b2b_06" },
  { id: "ses_ss_009", course: "sof100", status: "ongoing", start: "2027-01-11", days: [M, W, F], time: ["14:00", "16:00"], n: 7, cap: 16, room: "room_ss_2", trainer: "trn_ss_03", co: ["trn_ext_01"], enrolled: 14,
    // C1: Mehdi takes the 20/01 slot at Sousse 15:00 while teaching at Hammamet from 14:00 (also C3: unavailable).
    byDate: { "2027-01-20": { start: "15:00", end: "17:00", trainerId: "trn_ext_01" } } },
  // C1 + C3: Mehdi at Hammamet on 18/01 and 20/01 (declared unavailable 18–22/01).
  // Last slot moved to Mon 01/02 so Mehdi stays free 26–28/01 afternoons (REC-03 creates a SOF-100 session at SS then).
  { id: "ses_hm_016", course: "mgt200", status: "ongoing", start: "2027-01-04", days: [M, W], time: ["14:00", "17:30"], n: 7, cap: 16, room: "room_hm_b", trainer: "trn_ext_01", enrolled: 12,
    extra: [{ date: "2027-02-01", start: "14:00", end: "17:30" }] },
  { id: "ses_ss_010", course: "hot201", status: "ongoing", start: "2026-11-24", days: [Tu, Th], time: ["09:00", "13:00"], n: 30, cap: 18, room: "room_ss_1", trainer: "trn_ss_03", enrolled: 16 },
  // C4: capacity 20 in Salle B (16 seats). C2: catch-up slot of the 14/01 holiday on 22/01 in Salle B, same time as HOT-101 groupe B.
  { id: "ses_hm_017", course: "hyg100", status: "ongoing", start: "2027-01-05", days: [Tu, Th], time: ["09:00", "12:30"], n: 4, cap: 20, room: "room_hm_b", trainer: "trn_hm_03", enrolled: 18, forced: [RAMI],
    extra: [{ date: "2027-01-22", start: "09:00", end: "12:30" }] },
  // ── Open (enrolling) ──
  { id: "ses_hm_018", course: "hot101", status: "open", start: "2027-02-08", days: [M, W, F], time: ["09:00", "12:00"], n: 20, cap: 16, room: "room_hm_resto", trainer: "trn_hm_01", enrolled: 12,
    title: L("Service en salle — fondamentaux (groupe C)", "Restaurant service — fundamentals (group C)", "خدمة القاعة — الأساسيات (المجموعة ج)") },
  { id: "ses_hm_019", course: "hyg100", status: "open", start: "2027-02-16", days: [Tu, Th], time: ["09:00", "12:30"], n: 4, cap: 20, room: "room_hm_a", trainer: "trn_hm_03", enrolled: 16 },
  // Low fill (5/14 ≈ 35 %, below the minimum of 8), starting within 14 days.
  { id: "ses_hm_020", course: "sec110", status: "open", start: "2027-01-25", days: [M, W], time: ["08:30", "12:30"], n: 3, cap: 14, minP: 8, room: "room_hm_b", trainer: "trn_ext_04", enrolled: 5 },
  { id: "ses_hm_021", course: "lng110", status: "open", start: "2027-02-01", days: [M, W], time: ["17:30", "19:30"], n: 24, cap: 16, room: "room_hm_b", trainer: "trn_ext_01", enrolled: 12, forced: [RAMI] },
  { id: "ses_ss_011", course: "sof100", status: "open", start: "2027-02-09", days: [Tu, Th], time: ["14:00", "17:30"], n: 4, cap: 16, room: "room_ss_2", trainer: "trn_ss_03", enrolled: 13 },
  { id: "ses_ss_012", course: "bur100", status: "open", start: "2027-02-17", days: [W, F], time: ["14:00", "17:00"], n: 7, cap: 14, room: "room_virtual", trainer: "trn_ss_02", enrolled: 10 },
  { id: "ses_ss_013", course: "hot101", status: "open", start: "2027-02-15", days: [M, W, F], time: ["09:00", "12:00"], n: 20, cap: 18, room: "room_ss_1", trainer: "trn_ss_03", enrolled: 15 },
  { id: "ses_ss_014", course: "mgt200", status: "open", start: "2027-02-23", days: [Tu, Th], time: ["09:00", "12:30"], n: 8, cap: 14, room: "room_ss_2", trainer: "trn_ext_01", enrolled: 10 },
  // ── Full (waitlist) ──
  { id: "ses_hm_022", course: "cui150", status: "full", start: "2027-02-01", days: [M, W], time: ["08:30", "14:30"], n: 13, cap: 12, room: "room_hm_cuisine", trainer: "trn_ext_02", enrolled: 12, waitlist: 4 },
  { id: "ses_ss_015", course: "lng110", status: "full", start: "2027-02-16", days: [Tu, Th], time: ["10:00", "12:00"], n: 24, cap: 16, room: "room_ss_lang", trainer: "trn_ss_01", enrolled: 16, waitlist: 3 },
  // ── Planned / draft ──
  { id: "ses_ss_016", course: "lng130", status: "planned", start: "2027-02-23", days: [Tu, Th], time: ["14:00", "17:00"], n: 12, cap: 10, room: "room_ss_lang", trainer: "trn_ext_05", enrolled: 7, company: "cmp_kantaoui", b2b: "b2b_05" },
  { id: "ses_hm_023", course: "hot210", status: "planned", start: "2027-03-02", days: [Tu, Th], time: ["08:30", "12:30"], n: 10, cap: 12, room: "room_hm_b", trainer: "trn_hm_04", enrolled: 0 },
  { id: "ses_hm_024", course: "hot201", status: "draft", start: "2027-03-15", days: [M, W, F], time: ["13:30", "17:30"], n: 0, cap: 16, room: "room_hm_a", trainer: "trn_hm_04", enrolled: 0 },
  // ── Cancelled ──
  { id: "ses_ss_017", course: "lng120", status: "cancelled", start: "2027-01-11", days: [M, W], time: ["17:00", "19:00"], n: 4, cap: 20, minP: 8, room: "room_virtual", trainer: "trn_ext_05", enrolled: 3,
    cancelReason: "Effectif insuffisant : 3 inscrits pour un minimum de 8", cancelledAt: "2027-01-04" },
  { id: "ses_hm_025", course: "sof100", status: "cancelled", start: "2027-01-19", days: [Tu, Th], time: ["09:00", "12:30"], n: 3, cap: 16, room: "room_hm_a", trainer: "trn_ext_01", enrolled: 6,
    cancelReason: "Indisponibilité du formateur (Mehdi Chaabane, 18–22/01)", cancelledAt: "2027-01-08" },
];

export type Profile = "good" | "average" | "risk";

export interface TrainingPlan {
  profiles: Map<string, Profile>;
}

/** Enrollments with attendance far below 70 % (no-certificate risk insight). */
const RISK_ENROLLMENTS: Record<string, true> = { enr_hm_013_03: true, enr_ss_007_05: true, enr_ss_010_04: true };

function walk(start: ISODate, days: number[], n: number, holidays: Set<ISODate>): ISODate[] {
  const out: ISODate[] = [];
  for (let d = start; out.length < n; d = addDays(d, 1)) if (days.includes(weekday(d)) && !holidays.has(d)) out.push(d);
  return out;
}

export function buildSessions(ctx: SeedCtx): TrainingPlan {
  const { db, rng, holidays } = ctx;
  const plan: TrainingPlan = { profiles: new Map() };
  const codeSeq = new Map<string, number>();
  const learners = Object.values(db.learners);

  for (const spec of SPECS) {
    const course = db.courses[`crs_${spec.course}`]!;
    const isHM = spec.id.startsWith("ses_hm");
    const siteId = isHM ? SITE_HM : SITE_SS;
    const siteCode = isHM ? "HM" : "SS";
    const sesKey = spec.id.slice(4);
    const manager = isHM ? U.hichem : U.rim;

    const dates = walk(spec.start, spec.days, spec.n, holidays);
    const slotDefs: (Pick<SessionSlot, "date" | "start" | "end"> & SlotPatch)[] = [
      ...dates.map((date) => ({ date, start: spec.time[0], end: spec.time[1], ...spec.byDate?.[date] })),
      ...(spec.extra ?? []),
    ].sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
    const endDate = slotDefs.length ? slotDefs[slotDefs.length - 1]!.date : addDays(spec.start, 30);

    const ym = spec.start.slice(2, 4) + spec.start.slice(5, 7);
    const seqKey = `${course.code}-${siteCode}-${ym}`;
    const seq = (codeSeq.get(seqKey) ?? 0) + 1;
    codeSeq.set(seqKey, seq);

    const room = db.rooms[spec.room]!;
    const session: Session = {
      id: spec.id,
      siteId,
      code: `${seqKey}-${pad(seq, 2)}`,
      courseId: course.id,
      activity: spec.company ? "b2b" : course.activity,
      modality: course.modality,
      startDate: spec.start,
      endDate,
      capacity: spec.cap,
      minParticipants: spec.minP ?? Math.min(6, spec.cap),
      defaultRoomId: room.id,
      leadTrainerId: spec.trainer,
      coTrainerIds: spec.co ?? [],
      status: spec.status,
      enrollmentOpen: spec.status === "open" || spec.status === "full",
      createdAt: at(addDays(spec.start, -45), "10:00"),
    };
    if (room.kind === "virtual") session.onlineUrl = `https://meet.hlv.tn/${course.code.toLowerCase()}-${sesKey.replace("_", "")}`;
    if (spec.title) session.title = spec.title;
    if (spec.company) session.companyId = spec.company;
    if (spec.b2b) session.b2bRequestId = spec.b2b;
    else session.priceMillimes = course.priceMillimes;
    if (spec.cancelReason) session.cancellationReason = spec.cancelReason;
    if (spec.status === "closed") {
      session.closedAt = at(addDays(endDate, 3), "16:00");
      session.closedBy = manager;
    }
    db.sessions[session.id] = session;

    // Slots, with the course lessons spread over them.
    const lessons = Object.values(db.lessons).filter((l) => l.courseId === course.id);
    slotDefs.forEach((def, i) => {
      const a = Math.floor((i * lessons.length) / slotDefs.length);
      const b = Math.max(Math.floor(((i + 1) * lessons.length) / slotDefs.length), a + 1);
      const covered = lessons.slice(a, b);
      const trainerId = def.trainerId ?? spec.trainer;
      const slot: SessionSlot = {
        id: `slot_${sesKey}_${pad(i + 1, 2)}`,
        sessionId: session.id,
        siteId,
        date: def.date,
        start: def.start,
        end: def.end,
        roomId: def.roomId ?? room.id,
        trainerId,
        lessonIds: covered.map((l) => l.id),
        topic: covered[0]?.title ?? course.title,
        status: "scheduled",
      };
      if (spec.status === "cancelled") {
        slot.status = "cancelled";
        slot.cancelReason = spec.cancelReason;
      } else if (def.date < DEMO_TODAY) {
        slot.status = "done";
        slot.trainerCheckInAt = at(def.date, toHHmm(minutesOf(def.start) - rng.int(3, 12)));
        slot.trainerCheckOutAt = at(def.date, toHHmm(minutesOf(def.end) + rng.int(0, 8)));
        slot.attendanceClosedAt = at(def.date, toHHmm(minutesOf(def.start) + rng.int(15, 40)));
      } else if (def.date === DEMO_TODAY && course.code === "CUI-101") {
        slot.status = "in_progress";
        slot.trainerCheckInAt = at(def.date, "08:52");
        slot.attendanceSecret = encodeCode(cyrb53(slot.id), 12);
      }
      db.slots[slot.id] = slot;
    });

    // Enrollments.
    const forced = spec.forced ?? [];
    const pool = rng.shuffle(
      learners.filter(
        (l) =>
          l.siteId === siteId &&
          !forced.includes(l.id) &&
          (spec.company ? l.companyId === spec.company : l.kind !== "b2b" || rng.chance(0.2)),
      ),
    );
    const picked = [...forced, ...pool.map((l) => l.id)];
    const extraCancelled = spec.status === "cancelled" || spec.status === "draft" ? 0 : rng.weighted([[0, 3], [1, 4], [2, 2], [3, 1]] as const);
    const pending = spec.status === "open" ? rng.int(2, 4) : 0;
    const total = spec.enrolled + (spec.waitlist ?? 0) + pending + extraCancelled;
    for (let i = 0; i < total && i < picked.length; i++) {
      const id = `enr_${sesKey}_${pad(i + 1, 2)}`;
      let status: Enrollment["status"];
      if (i < spec.enrolled) {
        status =
          spec.status === "cancelled" ? "cancelled"
            : spec.status === "ongoing" || spec.status === "completed" || spec.status === "closed" ? "in_progress"
            : "validated";
      } else if (i < spec.enrolled + (spec.waitlist ?? 0)) status = "waitlisted";
      else if (i < spec.enrolled + (spec.waitlist ?? 0) + pending) status = "pending";
      else status = "cancelled";
      const requested = addDays(spec.start, -rng.int(10, 40));
      const e: Enrollment = {
        id,
        sessionId: session.id,
        learnerId: picked[i]!,
        siteId,
        source: spec.company ? "b2b" : rng.chance(0.55) ? "online" : "admin",
        status,
        requestedAt: at(requested, toHHmm(rng.int(8 * 60, 19 * 60))),
      };
      if (status !== "pending" && status !== "waitlisted" && !(status === "cancelled" && i >= spec.enrolled)) {
        e.validatedAt = at(addDays(requested, rng.int(1, 3)), toHHmm(rng.int(9 * 60, 17 * 60)));
        e.validatedBy = manager;
      }
      db.enrollments[id] = e;
      const profile: Profile = RISK_ENROLLMENTS[id]
        ? "risk"
        : forced.includes(e.learnerId) ? "good"
        : rng.chance(0.9) ? "good" : "average";
      plan.profiles.set(id, profile);
    }
  }
  return plan;
}

const RATES: Record<Profile, [AttendanceStatus, number][]> = {
  good: [["present", 91.5], ["late", 5], ["excused", 2], ["absent", 1.5]],
  average: [["present", 57], ["late", 5], ["excused", 16], ["absent", 22]],
  risk: [["present", 50], ["late", 5], ["excused", 5], ["absent", 40]],
};

export function buildAttendance(ctx: SeedCtx, plan: TrainingPlan): void {
  const { db, rng } = ctx;
  const enrollmentsBySession = new Map<string, Enrollment[]>();
  for (const e of Object.values(db.enrollments)) {
    if (e.status !== "in_progress") continue;
    enrollmentsBySession.set(e.sessionId, [...(enrollmentsBySession.get(e.sessionId) ?? []), e]);
  }
  const doneCount = new Map<string, number>();
  for (const s of Object.values(db.slots)) if (s.status === "done") doneCount.set(s.sessionId, (doneCount.get(s.sessionId) ?? 0) + 1);
  const misses = new Map<string, number>();
  for (const slot of Object.values(db.slots)) {
    if (slot.status !== "done") continue;
    // Reliable learners never fall below the 80 % certificate threshold.
    const maxMisses = Math.floor((doneCount.get(slot.sessionId) ?? 0) * 0.2);
    const markedBy = db.trainers[slot.trainerId]!.userId;
    const qr = slot.date >= "2026-12-01";
    for (const e of enrollmentsBySession.get(slot.sessionId) ?? []) {
      const profile = plan.profiles.get(e.id) ?? "good";
      let status = rng.weighted(RATES[profile]);
      const missed = status === "absent" || status === "excused";
      // Personas keep a clean record so their certificate and check-in demos are deterministic.
      if (e.learnerId === RAMI || e.learnerId === SALMA) status = "present";
      else if (missed && profile === "good" && (misses.get(e.id) ?? 0) >= maxMisses) status = "present";
      else if (missed) misses.set(e.id, (misses.get(e.id) ?? 0) + 1);
      const a: Attendance = {
        id: `att_${slot.id.slice(5)}_${e.id.slice(-2)}`,
        slotId: slot.id,
        sessionId: slot.sessionId,
        enrollmentId: e.id,
        learnerId: e.learnerId,
        status,
        method: qr && status !== "excused" && status !== "absent" && rng.chance(0.6) ? "qr" : "manual",
        markedBy,
        markedAt: at(slot.date, toHHmm(minutesOf(slot.start) + rng.int(5, 20))),
        corrections: [],
      };
      if (status === "late") a.minutesLate = rng.int(11, 35);
      db.attendance[a.id] = a;
    }
  }
  // Attendance corrected after closure (reason mandatory).
  const corrected = Object.values(db.attendance).find((a) => a.sessionId === "ses_hm_002" && a.status === "absent");
  if (corrected) {
    corrected.status = "excused";
    corrected.corrections.push({
      field: "status",
      before: "absent",
      after: "excused",
      reason: "Certificat médical présenté après la clôture",
      by: U.hichem,
      at: at("2026-12-15", "11:20"),
      status: "approved",
      approvedBy: U.hichem,
    });
  }
}
