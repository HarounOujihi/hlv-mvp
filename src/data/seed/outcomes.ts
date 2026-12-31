import type { Certificate, Enrollment, Evaluation } from "@/domain/types";
import { addDays, toHHmm } from "@/lib/dates";
import { cyrb53, encodeCode } from "@/lib/hash";
import { at, pad, type SeedCtx } from "./ctx";

/** Session whose satisfaction averages ~3.1/5 (assistant insight). */
export const LOW_SATISFACTION_SESSION = "ses_hm_007";

const COMMENTS_GOOD = [
  "Formateur très pédagogue, exercices concrets.",
  "Très utile pour mon poste, merci !",
  "Bonne organisation, supports clairs.",
  "J'aurais aimé plus de pratique, mais contenu de qualité.",
];
const COMMENTS_BAD = [
  "Plusieurs ordinateurs ne fonctionnaient pas.",
  "Rythme trop rapide, peu d'accompagnement.",
  "Salle trop chaude et connexion instable.",
];

export function buildOutcomes(ctx: SeedCtx): void {
  const { db, rng } = ctx;
  const doneSlots = new Map<string, number>();
  for (const s of Object.values(db.slots)) if (s.status === "done") doneSlots.set(s.sessionId, (doneSlots.get(s.sessionId) ?? 0) + 1);
  const attended = new Map<string, number>();
  for (const a of Object.values(db.attendance)) {
    if (a.status === "present" || a.status === "late") attended.set(a.enrollmentId, (attended.get(a.enrollmentId) ?? 0) + 1);
  }

  const toCertify: { e: Enrollment; at: string; site: string }[] = [];
  for (const e of Object.values(db.enrollments)) {
    const session = db.sessions[e.sessionId]!;
    if ((session.status !== "completed" && session.status !== "closed") || e.status !== "in_progress") continue;
    const course = db.courses[session.courseId]!;
    const pct = ((attended.get(e.id) ?? 0) / (doneSlots.get(session.id) ?? 1)) * 100;
    const passed = course.passingScore === undefined || (e.finalScore ?? 0) >= course.passingScore;
    e.status = pct >= course.minAttendancePct && passed ? "completed" : "failed";
    if (e.status === "completed" && session.closedAt) toCertify.push({ e, at: session.closedAt, site: db.sites[session.siteId]!.code });

    if (rng.chance(0.7)) {
      const low = session.id === LOW_SATISFACTION_SESSION;
      const mean = low ? 3.15 : 4.25;
      const r = () => Math.min(5, Math.max(1, Math.round(rng.normal(mean, low ? 0.55 : 0.6))));
      const ratings = { content: r(), trainer: r(), organisation: r(), overall: r() };
      const ev: Evaluation = {
        id: `eval_${e.id.slice(4)}`,
        sessionId: session.id,
        enrollmentId: e.id,
        ratings,
        submittedAt: at(addDays(session.endDate, rng.int(0, 3)), toHHmm(rng.int(10 * 60, 21 * 60))),
      };
      if (rng.chance(0.3)) ev.comment = rng.pick(low ? COMMENTS_BAD : COMMENTS_GOOD);
      db.evaluations[ev.id] = ev;
    }
  }

  toCertify.sort((a, b) => (a.at + a.e.id).localeCompare(b.at + b.e.id));
  const seq = new Map<string, number>();
  for (const { e, at: issuedAt, site } of toCertify) {
    const session = db.sessions[e.sessionId]!;
    const year = issuedAt.slice(0, 4);
    const key = `${site}-${year}`;
    const n = (seq.get(key) ?? 0) + 1;
    seq.set(key, n);
    const number = `HLV-${site}-${year}-${pad(n, 4)}`;
    const cert: Certificate = {
      id: `cert_${site.toLowerCase()}_${year}_${pad(n, 4)}`,
      enrollmentId: e.id,
      number,
      issuedAt,
      issuedBy: session.closedBy!,
      templateId: db.courses[session.courseId]!.certificateTemplateId ?? "ct_training",
      status: "issued",
      verificationCode: encodeCode(cyrb53(number), 8),
    };
    db.certificates[cert.id] = cert;
    e.certificateId = cert.id;
  }
}
