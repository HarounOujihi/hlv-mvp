import type { Id, Locale, LocalizedText, RoleAssignment, User } from "@/domain/types";
import { cyrb53, hashPassword } from "@/lib/hash";
import { L, SITE_HM, SITE_SS, U, type SeedCtx } from "./ctx";
import { AVATAR_COLORS } from "./names";

export const TEST_PASSWORD = "Demo@2027";

export type TestAccountFamily =
  | "direction" | "admin" | "sites" | "hr_training" | "finance" | "trainers" | "employees" | "learners" | "clients";

export interface TestAccount {
  code: string; // A1..A17
  userId: Id;
  email: string;
  fullName: string;
  roleAssignments: RoleAssignment[];
  locale: Locale;
  hint: LocalizedText;
  family: TestAccountFamily;
  active: boolean;
  employeeId?: Id;
  trainerId?: Id;
  learnerId?: Id;
  companyId?: Id;
}

const HM = [SITE_HM];
const SS = [SITE_SS];
const BOTH = [SITE_HM, SITE_SS];

/** Single source for the seeded test users and the login screen panel (plans/04 §1a). */
export const TEST_ACCOUNTS: readonly TestAccount[] = [
  {
    code: "A1", userId: U.sami, email: "admin@hlv.tn", fullName: "Sami Ben Salah", family: "admin", locale: "fr", active: true,
    employeeId: "emp_hm_001",
    roleAssignments: [{ role: "group_admin", scope: { sites: "all" } }],
    hint: L(
      "Sites, comptes, rôles, paramètres, audit, sauvegarde. Aucune donnée RH/finance (non délégué).",
      "Sites, accounts, roles, settings, audit, backup. No HR/finance business data (not delegated).",
      "المواقع والحسابات والأدوار والإعدادات وسجل التدقيق والنسخ الاحتياطي. دون بيانات الموارد البشرية أو المالية (غير مفوَّض).",
    ),
  },
  {
    code: "A2", userId: U.leila, email: "dg@hlv.tn", fullName: "Leïla Trabelsi", family: "direction", locale: "fr", active: true,
    employeeId: "emp_hm_002",
    roleAssignments: [{ role: "executive", scope: { sites: "all" } }],
    hint: L(
      "Tableaux de bord consolidés, rapports, exports, assistant ; lecture seule.",
      "Consolidated dashboards, reports, exports, assistant; read-only operations.",
      "لوحات القيادة الموحَّدة والتقارير والتصدير والمساعد؛ قراءة فقط.",
    ),
  },
  {
    code: "A3", userId: U.karim, email: "site.hammamet@hlv.tn", fullName: "Karim Jaziri", family: "sites", locale: "ar", active: true,
    employeeId: "emp_hm_003",
    roleAssignments: [{ role: "site_manager", scope: { sites: HM } }],
    hint: L(
      "Hammamet uniquement ; validations locales ; accès refusé sur Sousse.",
      "Hammamet only; local approvals; denied on Sousse.",
      "موقع الحمامات فقط؛ المصادقات المحلية؛ يُرفض الوصول إلى سوسة.",
    ),
  },
  {
    code: "A4", userId: U.amira, email: "site.sousse@hlv.tn", fullName: "Amira Gharbi", family: "sites", locale: "fr", active: true,
    employeeId: "emp_ss_001",
    roleAssignments: [{ role: "site_manager", scope: { sites: SS } }],
    hint: L(
      "Sousse uniquement ; miroir de A3.",
      "Sousse only; mirror of A3.",
      "موقع سوسة فقط؛ نظير الحساب A3.",
    ),
  },
  {
    code: "A5", userId: U.nadia, email: "rh@hlv.tn", fullName: "Nadia Mansour", family: "hr_training", locale: "fr", active: true,
    employeeId: "emp_hm_004",
    roleAssignments: [{ role: "hr_manager", scope: { sites: "all", domains: ["hr"] } }],
    hint: L(
      "Collaborateurs (champs sensibles), pointage, étape RH des congés, variables de paie.",
      "Employees (sensitive fields), time tracking, HR leave step, payroll variables.",
      "الموظفون (الحقول الحساسة) والحضور ومرحلة الموارد البشرية للإجازات ومتغيرات الأجور.",
    ),
  },
  {
    code: "A6", userId: U.mourad, email: "rh.sousse@hlv.tn", fullName: "Mourad Zouari", family: "hr_training", locale: "fr", active: true,
    employeeId: "emp_ss_002",
    roleAssignments: [{ role: "hr_manager", scope: { sites: SS, domains: ["hr"] } }],
    hint: L(
      "Même rôle que A5 avec un périmètre réduit : ne voit jamais les collaborateurs de Hammamet.",
      "Same role as A5 with a narrower scope: never sees Hammamet employees.",
      "نفس دور A5 بنطاق أضيق: لا يرى أبدًا موظفي الحمامات.",
    ),
  },
  {
    code: "A7", userId: U.hichem, email: "formation@hlv.tn", fullName: "Hichem Bouazizi", family: "hr_training", locale: "fr", active: true,
    employeeId: "emp_hm_005",
    roleAssignments: [{ role: "training_manager", scope: { sites: BOTH, domains: ["training"] } }],
    hint: L(
      "Catalogue, contenus LMS, sessions, planning, conflits, B2B, clôture des sessions.",
      "Catalog, LMS authoring, sessions, planning, conflicts, B2B, session closing.",
      "الفهرس ومحتوى التعلّم الإلكتروني والدورات والتخطيط والتعارضات وخدمات الشركات وإغلاق الدورات.",
    ),
  },
  {
    code: "A8", userId: U.rim, email: "formation.sousse@hlv.tn", fullName: "Rim Ayari", family: "hr_training", locale: "fr", active: true,
    employeeId: "emp_ss_003",
    roleAssignments: [{ role: "training_manager", scope: { sites: SS, domains: ["training"] } }],
    hint: L(
      "Rôle formation limité au site de Sousse.",
      "Training role scoped to Sousse only.",
      "دور التكوين مقتصر على موقع سوسة.",
    ),
  },
  {
    code: "A9", userId: U.olfa, email: "finance@hlv.tn", fullName: "Olfa Riahi", family: "finance", locale: "fr", active: true,
    employeeId: "emp_hm_006",
    roleAssignments: [{ role: "finance_manager", scope: { sites: "all", domains: ["finance"] } }],
    hint: L(
      "Coûts indicatifs, coût de paie en lecture, page finance si le module est activé ; pas de dossiers collaborateurs.",
      "Indicative costs, payroll cost (read), finance page when the flag is on; no employee files.",
      "التكاليف التقديرية وقراءة كلفة الأجور وصفحة المالية عند تفعيلها؛ دون ملفات الموظفين.",
    ),
  },
  {
    code: "A10", userId: U.yosra, email: "yosra.hammami@hlv.tn", fullName: "Yosra Hammami", family: "trainers", locale: "ar", active: true,
    employeeId: "emp_hm_007", trainerId: "trn_hm_01",
    roleAssignments: [
      { role: "trainer", scope: { sites: HM } },
      { role: "employee", scope: { sites: HM } },
    ],
    hint: L(
      "Portail formateur (ses séances uniquement) + libre-service collaborateur ; changement de rôle.",
      "Trainer portal (own slots only) + employee self-service; role switcher.",
      "بوابة المكوِّن (حصصها فقط) والخدمة الذاتية للموظف؛ تبديل الدور.",
    ),
  },
  {
    code: "A11", userId: U.mehdi, email: "mehdi.chaabane@hlv.tn", fullName: "Mehdi Chaabane", family: "trainers", locale: "en", active: true,
    trainerId: "trn_ext_01",
    roleAssignments: [{ role: "trainer", scope: { sites: BOTH } }],
    hint: L(
      "Formateur externe multi-sites, disponibilités, conflits ; pas de libre-service collaborateur.",
      "Multi-site external trainer, availability, conflicts; no employee self-service.",
      "مكوِّن خارجي متعدد المواقع، الإتاحة والتعارضات؛ دون خدمة ذاتية للموظفين.",
    ),
  },
  {
    code: "A12", userId: U.ines, email: "ines.khelifi@hlv.tn", fullName: "Ines Khelifi", family: "employees", locale: "fr", active: true,
    employeeId: "emp_ss_004",
    roleAssignments: [{ role: "employee", scope: { sites: SS } }],
    hint: L(
      "Ses congés et son pointage uniquement ; accès refusé sur /hr/*.",
      "Own leave and time only; denied on /hr/*.",
      "إجازاتها وحضورها فقط؛ يُرفض الوصول إلى ‎/hr/*‎.",
    ),
  },
  {
    code: "A13", userId: U.rami, email: "rami.ferchichi@hlv.tn", fullName: "Rami Ferchichi", family: "learners", locale: "ar", active: true,
    learnerId: "lrn_hm_001",
    roleAssignments: [{ role: "learner", scope: { sites: HM } }],
    hint: L(
      "LMS : cours, quiz, pointage de présence, attestations.",
      "LMS: courses, quiz, attendance check-in, certificates.",
      "منصة التعلّم: الدروس والاختبارات وتسجيل الحضور والشهادات.",
    ),
  },
  {
    code: "A14", userId: U.salma, email: "salma.dridi@hlv.tn", fullName: "Salma Dridi", family: "learners", locale: "en", active: true,
    learnerId: "lrn_ss_001",
    roleAssignments: [{ role: "learner", scope: { sites: SS } }],
    hint: L(
      "Parcours apprenante B2B (Résidence Horizon Bay).",
      "B2B learner journey (Résidence Horizon Bay).",
      "مسار متكوِّنة لحساب شركة (Résidence Horizon Bay).",
    ),
  },
  {
    code: "A15", userId: U.walid, email: "walid.sassi@jasminbleu.tn", fullName: "Walid Sassi", family: "clients", locale: "fr", active: true,
    companyId: "cmp_jasmin",
    roleAssignments: [{ role: "company_contact", scope: { sites: HM, companyId: "cmp_jasmin" } }],
    hint: L(
      "Vue client : demandes, sessions et apprenants de sa société uniquement.",
      "Client view: own company's requests, sessions and learners only.",
      "واجهة الحريف: طلبات شركته ودوراتها ومتكوِّنوها فقط.",
    ),
  },
  {
    code: "A16", userId: U.sonia, email: "ancien.compte@hlv.tn", fullName: "Sonia Mejri", family: "employees", locale: "fr", active: false,
    employeeId: "emp_hm_027",
    roleAssignments: [{ role: "employee", scope: { sites: HM } }],
    hint: L(
      "Compte désactivé : connexion refusée.",
      "Disabled account: login refused.",
      "حساب معطَّل: يُرفض تسجيل الدخول.",
    ),
  },
  {
    code: "A17", userId: U.faten, email: "admin.rh@hlv.tn", fullName: "Faten Lahmar", family: "admin", locale: "fr", active: true,
    employeeId: "emp_hm_008",
    roleAssignments: [{ role: "group_admin", scope: { sites: "all" }, delegatedDomains: ["hr"] }],
    hint: L(
      "Administrateur avec délégation RH explicite : l'accès métier exige une délégation.",
      "Admin with explicit HR delegation: business access requires delegation.",
      "مسؤول مع تفويض صريح للموارد البشرية: الوصول إلى البيانات المهنية يتطلب تفويضًا.",
    ),
  },
];

export function saltFor(id: Id): string {
  return cyrb53(`salt:${id}`).toString(36);
}

export function colorFor(id: Id): string {
  return AVATAR_COLORS[cyrb53(id) % AVATAR_COLORS.length]!;
}

export interface UserInput {
  id: Id;
  email: string;
  fullName: string;
  phone: string;
  locale: Locale;
  roleAssignments: RoleAssignment[];
  active?: boolean;
  employeeId?: Id;
  trainerId?: Id;
  learnerId?: Id;
  companyId?: Id;
  lastLoginAt?: string;
}

export function makeUser(input: UserInput): User {
  const passwordSalt = saltFor(input.id);
  const u: User = {
    id: input.id,
    email: input.email,
    fullName: input.fullName,
    phone: input.phone,
    avatarColor: colorFor(input.id),
    active: input.active ?? true,
    locale: input.locale,
    passwordHash: hashPassword(TEST_PASSWORD, passwordSalt),
    passwordSalt,
    roleAssignments: input.roleAssignments,
  };
  if (input.employeeId) u.employeeId = input.employeeId;
  if (input.trainerId) u.trainerId = input.trainerId;
  if (input.learnerId) u.learnerId = input.learnerId;
  if (input.companyId) u.companyId = input.companyId;
  if (input.lastLoginAt) u.lastLoginAt = input.lastLoginAt;
  return u;
}

export function buildTestUsers(ctx: SeedCtx): void {
  const { db, rng } = ctx;
  for (const a of TEST_ACCOUNTS) {
    const u = makeUser({
      id: a.userId,
      email: a.email,
      fullName: a.fullName,
      phone: `+216 ${rng.pick(["2", "5", "9"])}${rng.int(0, 9)} ${rng.int(100, 999)} ${rng.int(100, 999)}`,
      locale: a.locale,
      roleAssignments: a.roleAssignments,
      active: a.active,
      employeeId: a.employeeId,
      trainerId: a.trainerId,
      learnerId: a.learnerId,
      companyId: a.companyId,
      lastLoginAt: a.active ? `2027-01-${String(rng.int(11, 14)).padStart(2, "0")}T${String(rng.int(8, 17)).padStart(2, "0")}:${String(rng.int(0, 59)).padStart(2, "0")}:00+01:00` : undefined,
    });
    u.testAccountCode = a.code;
    u.testHint = a.hint;
    db.users[u.id] = u;
  }
}
