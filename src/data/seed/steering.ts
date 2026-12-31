import type { Domain, KpiDefinition, KpiUnit, RoleKey } from "@/domain/types";
import { addMonths } from "@/lib/dates";
import { L, SITE_HM, SITE_SS, type SeedCtx } from "./ctx";

type Th = KpiDefinition["thresholds"];
const hi = (warn: number, crit: number): Th => ({ warn, crit, direction: "higher_is_better" });
const lo = (warn: number, crit: number): Th => ({ warn, crit, direction: "lower_is_better" });

// Units: pct as a 0..1 ratio, score on /5, tnd in millimes.
const KPIS: [string, Domain, KpiUnit, KpiDefinition["frequency"], RoleKey, string, [string, string, string], [string, string, string], Th?][] = [
  ["hr.headcount", "hr", "count", "daily", "hr_manager", "Employee",
    ["Effectif actif", "Active headcount", "عدد الموظفين النشطين"],
    ["Nombre de collaborateurs actifs en fin de période", "Number of active employees at period end", "عدد الموظفين النشطين في نهاية الفترة"]],
  ["hr.absence_rate", "hr", "pct", "daily", "hr_manager", "TimeEntry, LeaveRequest",
    ["Taux d'absence", "Absence rate", "نسبة الغياب"],
    ["Heures d'absence / heures prévues", "Absent hours / expected hours", "ساعات الغياب / الساعات المبرمجة"], lo(0.04, 0.06)],
  ["hr.presence_rate", "hr", "pct", "daily", "hr_manager", "TimeEntry",
    ["Taux de présence", "Attendance rate (staff)", "نسبة الحضور"],
    ["Heures prévues travaillées / heures prévues", "Expected hours worked / expected hours", "الساعات المبرمجة المنجزة / الساعات المبرمجة"], hi(0.95, 0.9)],
  ["hr.leave_days", "hr", "days", "monthly", "hr_manager", "LeaveRequest",
    ["Jours de congé pris", "Leave days taken", "أيام العطل المستهلكة"],
    ["Somme des jours de congé approuvés sur la période", "Sum of approved leave days in the period", "مجموع أيام العطل المصادق عليها خلال الفترة"]],
  ["hr.overtime_hours", "hr", "hours", "monthly", "hr_manager", "TimeEntry",
    ["Heures supplémentaires", "Overtime hours", "الساعات الإضافية"],
    ["Somme des heures supplémentaires pointées", "Sum of clocked overtime hours", "مجموع الساعات الإضافية المسجَّلة"], lo(60, 120)],
  ["hr.open_anomalies", "hr", "count", "realtime", "hr_manager", "TimeEntry",
    ["Anomalies de pointage ouvertes", "Open time anomalies", "إخلالات الحضور المفتوحة"],
    ["Nombre d'anomalies de pointage non traitées", "Number of unresolved time anomalies", "عدد إخلالات الحضور غير المعالجة"], lo(5, 10)],
  ["hr.payroll_cost_validated", "finance", "tnd", "monthly", "finance_manager", "PayrollLine",
    ["Coût de paie validé (indicatif)", "Validated payroll cost (indicative)", "كلفة الأجور المصادق عليها (تقديرية)"],
    ["Somme des coûts indicatifs des lignes des périodes validées RH ou au-delà", "Sum of indicative line costs in periods HR-validated or later", "مجموع الكلفة التقديرية لأسطر الفترات المصادق عليها من الموارد البشرية فما بعد"]],
  ["trn.sessions_planned", "training", "count", "daily", "training_manager", "Session",
    ["Sessions prévues", "Planned sessions", "الدورات المبرمجة"],
    ["Sessions non annulées ayant au moins une séance sur la période", "Non-cancelled sessions with at least one slot in the period", "الدورات غير الملغاة التي لها حصة واحدة على الأقل في الفترة"]],
  ["trn.sessions_delivered", "training", "count", "monthly", "training_manager", "Session",
    ["Sessions réalisées", "Sessions delivered", "الدورات المنجزة"],
    ["Sessions terminées ou clôturées sur la période", "Sessions completed or closed in the period", "الدورات المنتهية أو المغلقة خلال الفترة"], hi(4, 2)],
  ["trn.fill_rate", "training", "pct", "daily", "training_manager", "Enrollment, Session",
    ["Taux de remplissage", "Fill rate", "نسبة الامتلاء"],
    ["Inscriptions validées / capacité des sessions démarrant sur la période", "Validated enrolments / capacity of sessions starting in the period", "التسجيلات المصادق عليها / طاقة الدورات التي تنطلق في الفترة"], hi(0.75, 0.5)],
  ["trn.attendance_rate", "training", "pct", "daily", "training_manager", "Attendance",
    ["Taux d'assiduité", "Learner attendance rate", "نسبة المواظبة"],
    ["(Présents + retards) / émargements des séances réalisées", "(Present + late) / attendance records of done slots", "(الحاضرون + المتأخرون) / سجلات الحضور للحصص المنجزة"], hi(0.9, 0.8)],
  ["trn.completion_rate", "training", "pct", "monthly", "training_manager", "Enrollment",
    ["Taux de réussite", "Success rate", "نسبة النجاح"],
    ["Inscriptions terminées / (terminées + échouées)", "Completed / (completed + failed) enrolments", "التسجيلات المكتملة / (المكتملة + الراسبة)"], hi(0.85, 0.7)],
  ["trn.learners_trained", "training", "count", "monthly", "training_manager", "Enrollment",
    ["Apprenants formés", "Learners trained", "المتكوِّنون المكوَّنون"],
    ["Apprenants distincts ayant terminé une formation sur la période", "Distinct learners with a completed enrolment in the period", "عدد المتكوِّنين المختلفين الذين أتمّوا تكوينًا خلال الفترة"], hi(40, 20)],
  ["trn.training_hours", "training", "hours", "monthly", "training_manager", "SessionSlot",
    ["Heures de formation dispensées", "Training hours delivered", "ساعات التكوين المقدَّمة"],
    ["Somme des durées des séances réalisées", "Sum of done slot durations", "مجموع مدد الحصص المنجزة"]],
  ["trn.cancellations", "training", "count", "monthly", "training_manager", "Session, SessionSlot",
    ["Annulations", "Cancellations", "الإلغاءات"],
    ["Sessions annulées + séances annulées", "Cancelled sessions + cancelled slots", "الدورات الملغاة + الحصص الملغاة"], lo(3, 6)],
  ["trn.b2b_sessions", "training", "count", "monthly", "training_manager", "Session",
    ["Formations B2B", "B2B sessions", "دورات الشركات"],
    ["Sessions rattachées à une entreprise", "Sessions linked to a company", "الدورات المرتبطة بشركة"]],
  ["trn.b2b_pipeline", "training", "tnd", "realtime", "training_manager", "B2BRequest",
    ["Pipeline B2B", "B2B pipeline", "طلبات الشركات قيد المعالجة"],
    ["Montant estimé des demandes ouvertes, par statut", "Estimated amount of open requests, by status", "المبلغ التقديري للطلبات المفتوحة حسب الحالة"]],
  ["trn.satisfaction", "training", "score", "monthly", "training_manager", "Evaluation",
    ["Satisfaction", "Satisfaction", "الرضا"],
    ["Moyenne des notes globales des évaluations (sur 5)", "Mean overall rating of evaluations (out of 5)", "معدّل التقييم العام للاستبيانات (من 5)"], hi(4, 3.5)],
  ["trn.lms_progress", "training", "pct", "daily", "training_manager", "LessonProgress",
    ["Progression moyenne LMS", "Average LMS progress", "متوسط التقدّم في منصة التعلّم"],
    ["Moyenne de la progression des inscriptions en cours", "Mean progress of in-progress enrolments", "متوسط تقدّم التسجيلات الجارية"], hi(0.5, 0.3)],
  ["trn.trainer_cost", "finance", "tnd", "monthly", "finance_manager", "SessionSlot, Trainer",
    ["Coût formateurs externes (indicatif)", "External trainer cost (indicative)", "كلفة المكوِّنين الخارجيين (تقديرية)"],
    ["Heures de séances réalisées par des externes × taux horaire", "Done slot hours by external trainers × hourly rate", "ساعات الحصص المنجزة من المكوِّنين الخارجيين × الأجر بالساعة"]],
];

export function buildSteering(ctx: SeedCtx): void {
  const { db, rng } = ctx;
  for (const [key, domain, unit, frequency, ownerRole, source, label, formula, thresholds] of KPIS) {
    const k: KpiDefinition = { key, label: L(...label), domain, formula: L(...formula), unit, source, frequency, ownerRole };
    if (thresholds) k.thresholds = thresholds;
    db.kpiDefinitions[key] = k;
  }

  const perSite: Record<string, Record<string, number>> = {
    [SITE_HM]: { "trn.fill_rate": 0.75, "hr.absence_rate": 0.04, "trn.sessions_delivered": 4, "trn.learners_trained": 45, "trn.satisfaction": 4.0 },
    [SITE_SS]: { "trn.fill_rate": 0.75, "hr.absence_rate": 0.04, "trn.sessions_delivered": 3, "trn.learners_trained": 35, "trn.satisfaction": 4.0 },
  };
  for (const [siteId, targets] of Object.entries(perSite)) {
    const code = db.sites[siteId]!.code.toLowerCase();
    for (let m = 0; m < 6; m++) {
      const month = addMonths("2026-10", m);
      for (const [kpiKey, value] of Object.entries(targets)) {
        const id = `tgt_${code}_${month.replace("-", "")}_${kpiKey.split(".")[1]}`;
        db.targets[id] = { id, siteId, month, kpiKey, value };
      }
    }
    // Indicative budget lines (finance flag, off by default).
    const categories: [string, number][] = [["Formateurs externes", 6_500_000], ["Matières premières pédagogiques", 4_000_000], ["Supports et licences", 1_200_000]];
    for (let m = 0; m < 6; m++) {
      const month = addMonths("2026-10", m);
      for (const [category, planned] of categories) {
        const id = `bud_${code}_${month.replace("-", "")}_${categories.findIndex((c) => c[0] === category) + 1}`;
        const plannedMillimes = siteId === SITE_HM ? planned : Math.round(planned * 0.7);
        db.budgetLines[id] = {
          id, siteId, month, category, plannedMillimes,
          actualMillimes: month < "2027-01" ? Math.round(plannedMillimes * (0.8 + rng.next() * 0.35)) : 0,
        };
      }
    }
  }
}
