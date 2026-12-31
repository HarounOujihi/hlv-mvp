// Domain contract shared by the seed, the store, the rules and every feature.
// Dates: 'YYYY-MM-DD'. Times: 'HH:mm'. Timestamps: ISO strings with offset.
// Money: integer millimes (1 TND = 1000 millimes).

export type Id = string;
export type ISODate = string;
export type ISODateTime = string;
export type HHmm = string;

export type Locale = "fr" | "en" | "ar";
export type LocalizedText = { fr: string; en?: string; ar?: string };
/** Stored message: rendered in the viewer's language. LocalizedText params are resolved per viewer. */
export type MessageRef = { key: string; params?: Record<string, string | number | LocalizedText> };

// ───────────── Org ─────────────
export type Activity = "formation_pro" | "formation_initiale" | "b2b" | "restauration" | "evenementiel";

export interface Site {
  id: Id;
  code: string;
  name: LocalizedText;
  city: LocalizedText;
  address: string;
  phone: string;
  status: "active" | "inactive";
  openedAt: ISODate;
  deactivatedAt?: ISODate;
  deactivationReason?: string;
  activities: Activity[];
  color: string; // hex accent used in charts and chips
  settings: {
    workScheduleId: Id;
    defaultSessionCapacity: number;
    attendanceGraceMinutes: number;
    localHolidays: ISODate[];
  };
}

export type DepartmentKind =
  | "direction" | "rh" | "formation" | "administration" | "restauration" | "evenementiel" | "technique" | "pedagogie" | "autre";

export interface Department {
  id: Id;
  siteId: Id;
  kind: DepartmentKind;
  name?: LocalizedText;
  managerUserId?: Id;
  active: boolean;
}

export type RoleKey =
  | "group_admin" | "executive" | "site_manager" | "hr_manager" | "training_manager"
  | "finance_manager" | "employee" | "trainer" | "learner" | "company_contact";

export type Domain = "org" | "hr" | "training" | "finance" | "reporting";

export interface RoleAssignment {
  role: RoleKey;
  scope: { sites: "all" | Id[]; domains?: Domain[]; companyId?: Id };
  delegatedDomains?: Domain[]; // group_admin business access, explicit only
}

export interface User {
  id: Id;
  email: string;
  fullName: string;
  phone: string;
  avatarColor: string;
  active: boolean;
  locale: Locale;
  passwordHash: string; // cyrb53(salt + password) — demo only
  passwordSalt: string;
  roleAssignments: RoleAssignment[];
  employeeId?: Id;
  trainerId?: Id;
  learnerId?: Id;
  companyId?: Id; // company_contact
  lastLoginAt?: ISODateTime;
  testAccountCode?: string; // A1..A17
  testHint?: LocalizedText; // "What to test"
}

export interface WorkSchedule {
  id: Id;
  name: LocalizedText;
  weeklyHours: number;
  days: { weekday: number; start: HHmm; end: HHmm; breakMinutes: number }[]; // weekday 1=Mon..7=Sun
}

export interface Holiday { id: Id; date: ISODate; label: LocalizedText; siteId?: Id }

// ───────────── Shared records ─────────────
export interface DocumentRef {
  id: Id;
  name: string;
  mime: string;
  sizeKb: number;
  url: string;
  category: string;
  uploadedAt: ISODateTime;
  uploadedBy: Id;
}

export interface Approval {
  step: number;
  role: RoleKey;
  actorId?: Id;
  decision: "pending" | "approved" | "rejected";
  at?: ISODateTime;
  comment?: string;
}

export interface Correction {
  field: string;
  before: string | number | null;
  after: string | number | null;
  reason: string;
  by: Id;
  at: ISODateTime;
  status: "pending" | "approved" | "rejected";
  approvedBy?: Id;
}

// ───────────── HR ─────────────
export type ContractType = "cdi" | "cdd" | "sivp" | "karama" | "stage" | "freelance";

export interface Employee {
  id: Id;
  siteId: Id;
  departmentId: Id;
  matricule: string;
  firstName: string;
  lastName: string;
  gender: "f" | "m";
  birthDate: ISODate;
  cin: string;
  phone: string;
  email: string;
  address: string;
  position: LocalizedText;
  managerEmployeeId?: Id;
  hireDate: ISODate;
  endDate?: ISODate;
  status: "active" | "on_leave" | "suspended" | "left";
  currentContractId: Id;
  workScheduleId: Id;
  documents: DocumentRef[];
  emergencyContact: string;
}

export interface Contract {
  id: Id;
  employeeId: Id;
  type: ContractType;
  startDate: ISODate;
  endDate?: ISODate;
  weeklyHours: number;
  grossMonthlyMillimes: number;
  trialEndDate?: ISODate;
  status: "draft" | "active" | "ended";
}

export type AnomalyType =
  | "missing_in" | "missing_out" | "late" | "early_leave" | "overtime" | "unexpected_presence" | "absent_unjustified";

export interface TimeEntry {
  id: Id;
  siteId: Id;
  employeeId: Id;
  date: ISODate;
  expectedStart?: HHmm;
  expectedEnd?: HHmm;
  clockIn?: HHmm;
  clockOut?: HHmm;
  breakMinutes: number;
  source: "badge" | "manual" | "import";
  status: "ok" | "anomaly" | "corrected" | "justified";
  anomalies: AnomalyType[];
  corrections: Correction[];
}

export interface TimeImportBatch {
  id: Id;
  siteId: Id;
  fileName: string;
  importedAt: ISODateTime;
  importedBy: Id;
  rows: number;
  accepted: number;
  rejected: number;
  errors: { row: number; message: string }[];
}

export interface LeaveType {
  id: Id;
  code: string;
  label: LocalizedText;
  paid: boolean;
  countsAgainstBalance: boolean;
  requiresDocument: boolean;
  color: string;
}

export type LeaveStatus = "draft" | "submitted" | "manager_approved" | "approved" | "rejected" | "cancelled";

export interface LeaveRequest {
  id: Id;
  siteId: Id;
  employeeId: Id;
  typeId: Id;
  startDate: ISODate;
  endDate: ISODate;
  days: number;
  reason?: string;
  status: LeaveStatus;
  approvals: Approval[];
  submittedAt?: ISODateTime;
  cancelReason?: string;
}

export interface LeaveBalance {
  id: Id;
  employeeId: Id;
  year: number;
  typeId: Id;
  opening: number;
  accrued: number;
  taken: number;
  pending: number;
}

export type PayrollStatus = "open" | "site_checked" | "hr_validated" | "sent_to_payroll" | "archived";

export interface PayrollPeriod {
  id: Id;
  siteId: Id;
  month: string; // YYYY-MM
  status: PayrollStatus;
  transitions: { to: PayrollStatus; by: Id; at: ISODateTime; comment?: string }[];
}

export interface PayrollLine {
  id: Id;
  periodId: Id;
  siteId: Id;
  employeeId: Id;
  expectedHours: number;
  workedHours: number;
  overtimeHours: number;
  justifiedAbsenceDays: number;
  unjustifiedAbsenceDays: number;
  paidLeaveDays: number;
  sickDays: number;
  unpaidLeaveDays: number;
  trainingDays: number;
  bonuses: { label: string; amountMillimes: number }[];
  deductions: { label: string; amountMillimes: number }[];
  indicativeCostMillimes: number;
  anomalies: number;
  sourceLeaveIds: Id[];
  status: "draft" | "checked" | "validated";
  corrections: Correction[];
  computedAt: ISODateTime;
}

// ───────────── Training / LMS ─────────────
export interface Category { id: Id; name: LocalizedText; icon: string; color: string }

export type Modality = "presentiel" | "distanciel" | "hybride";
export type CourseStatus = "draft" | "published" | "archived";

export interface Course {
  id: Id;
  code: string;
  title: LocalizedText;
  categoryId: Id;
  activity: "formation_pro" | "formation_initiale" | "b2b";
  modality: Modality;
  level: "debutant" | "intermediaire" | "avance";
  durationHours: number;
  objectives: LocalizedText[];
  prerequisites?: LocalizedText;
  targetAudience: LocalizedText;
  description: LocalizedText;
  coverUrl: string; // gradient key or asset path
  priceMillimes?: number;
  status: CourseStatus;
  ownerUserId: Id;
  siteIds: Id[];
  certificateTemplateId?: Id;
  passingScore?: number;
  minAttendancePct: number;
  contentLocales: Locale[];
}

export interface CourseModule { id: Id; courseId: Id; order: number; title: LocalizedText; description?: LocalizedText }

export type LessonType = "video" | "pdf" | "article" | "quiz" | "assignment" | "live" | "in_person";

export type LessonContent =
  | { kind: "video"; url: string; posterUrl?: string; transcript?: string }
  | { kind: "pdf"; url: string; pages: number }
  | { kind: "article"; markdown: string }
  | { kind: "quiz"; quizId: Id }
  | { kind: "assignment"; instructions: string; dueOffsetDays: number }
  | { kind: "live"; meetingUrl?: string }
  | { kind: "in_person"; note: string };

export interface Lesson {
  id: Id;
  courseId: Id;
  moduleId: Id;
  order: number;
  title: LocalizedText;
  type: LessonType;
  durationMin: number;
  required: boolean;
  content: LessonContent; // FR
  translations?: Partial<Record<"en" | "ar", LessonContent>>;
}

export interface Question {
  id: Id;
  type: "single" | "multiple" | "true_false";
  prompt: LocalizedText;
  options: { id: Id; label: LocalizedText }[];
  correct: Id[];
  points: number;
  explanation?: LocalizedText;
}

export interface Quiz {
  id: Id;
  courseId: Id;
  title: LocalizedText;
  passingScore: number;
  attemptsAllowed: number;
  timeLimitMin?: number;
  questions: Question[];
}

export interface Room {
  id: Id;
  siteId: Id | null; // null = virtual, shared
  name: LocalizedText;
  capacity: number;
  equipment: string[];
  kind: "classroom" | "kitchen" | "restaurant" | "lab" | "meeting" | "virtual";
  active: boolean;
}

export interface Trainer {
  id: Id;
  userId: Id;
  employeeId?: Id;
  type: "internal" | "external";
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  specialtyCategoryIds: Id[];
  siteIds: Id[];
  bio: LocalizedText;
  hourlyRateMillimes?: number;
  maxHoursPerWeek: number;
  availability: { weekday: number; start: HHmm; end: HHmm }[];
  unavailability: { id: Id; from: ISODate; to: ISODate; reason: string }[];
  avatarColor: string;
}

export interface Learner {
  id: Id;
  userId?: Id;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  gender: "f" | "m";
  birthDate?: ISODate;
  kind: "individual" | "b2b" | "initial";
  companyId?: Id;
  siteId: Id;
  createdAt: ISODateTime;
}

export type SessionStatus = "draft" | "planned" | "open" | "full" | "ongoing" | "completed" | "closed" | "cancelled";

export interface Session {
  id: Id;
  siteId: Id;
  code: string;
  courseId: Id;
  title?: LocalizedText; // override (e.g. "groupe B")
  activity: Course["activity"];
  modality: Modality;
  startDate: ISODate;
  endDate: ISODate;
  capacity: number;
  minParticipants: number;
  defaultRoomId?: Id;
  onlineUrl?: string;
  leadTrainerId: Id;
  coTrainerIds: Id[];
  status: SessionStatus;
  b2bRequestId?: Id;
  companyId?: Id;
  priceMillimes?: number;
  enrollmentOpen: boolean;
  cancellationReason?: string;
  closedAt?: ISODateTime;
  closedBy?: Id;
  createdAt: ISODateTime;
}

export type SlotStatus = "scheduled" | "in_progress" | "done" | "cancelled";

export interface SessionSlot {
  id: Id;
  sessionId: Id;
  siteId: Id;
  date: ISODate;
  start: HHmm;
  end: HHmm;
  roomId?: Id;
  trainerId: Id;
  lessonIds: Id[];
  topic: LocalizedText;
  status: SlotStatus;
  trainerCheckInAt?: ISODateTime;
  trainerCheckOutAt?: ISODateTime;
  attendanceSecret?: string;
  attendanceClosedAt?: ISODateTime;
  notes?: string;
  cancelReason?: string;
  conflictOverrides?: string[];
}

export type EnrollmentStatus =
  | "pending" | "validated" | "waitlisted" | "cancelled" | "in_progress" | "completed" | "failed" | "no_show";

export interface Enrollment {
  id: Id;
  sessionId: Id;
  learnerId: Id;
  siteId: Id;
  source: "online" | "admin" | "b2b" | "import";
  status: EnrollmentStatus;
  requestedAt: ISODateTime;
  validatedAt?: ISODateTime;
  validatedBy?: Id;
  finalScore?: number;
  certificateId?: Id;
}

export type AttendanceStatus = "present" | "late" | "absent" | "excused";

export interface Attendance {
  id: Id;
  slotId: Id;
  sessionId: Id;
  enrollmentId: Id;
  learnerId: Id;
  status: AttendanceStatus;
  method: "manual" | "qr" | "code";
  markedBy: Id;
  markedAt: ISODateTime;
  minutesLate?: number;
  corrections: Correction[];
}

export interface LessonProgress {
  id: Id;
  enrollmentId: Id;
  lessonId: Id;
  status: "not_started" | "in_progress" | "completed";
  startedAt?: ISODateTime;
  completedAt?: ISODateTime;
  lastPositionSec?: number;
}

export interface QuizAttempt {
  id: Id;
  enrollmentId: Id;
  quizId: Id;
  startedAt: ISODateTime;
  submittedAt: ISODateTime;
  answers: Record<Id, Id[]>;
  score: number; // 0-100
  passed: boolean;
}

export interface Evaluation {
  id: Id;
  sessionId: Id;
  enrollmentId: Id;
  ratings: { content: number; trainer: number; organisation: number; overall: number };
  comment?: string;
  submittedAt: ISODateTime;
}

export interface CertificateTemplate {
  id: Id;
  name: LocalizedText;
  body: LocalizedText; // placeholders {{learner}} {{course}} {{hours}} {{dates}} {{site}}
  signatoryName: string;
  signatoryTitle: LocalizedText;
}

export interface Certificate {
  id: Id;
  enrollmentId: Id;
  number: string;
  issuedAt: ISODateTime;
  issuedBy: Id;
  templateId: Id;
  status: "issued" | "revoked";
  verificationCode: string;
  revokeReason?: string;
}

export interface Company {
  id: Id;
  siteId: Id;
  name: string;
  sector: LocalizedText;
  city: string;
  taxId?: string;
  contacts: { id: Id; name: string; role: string; email: string; phone: string; userId?: Id }[];
}

export type B2BStatus =
  | "new" | "qualifying" | "proposal_sent" | "accepted" | "scheduled" | "in_delivery" | "delivered" | "closed" | "lost";

export interface B2BRequest {
  id: Id;
  siteId: Id;
  companyId: Id;
  contactId: Id;
  need: string;
  courseIds: Id[];
  headcount: number;
  preferredFrom: ISODate;
  preferredTo: ISODate;
  preferredModality: Modality;
  location: "on_site_hlv" | "client_premises" | "online";
  status: B2BStatus;
  ownerUserId: Id;
  sessionIds: Id[];
  estimatedAmountMillimes?: number;
  lostReason?: string;
  history: { status: B2BStatus; at: ISODateTime; by: Id; comment?: string }[];
  createdAt: ISODateTime;
}

// ───────────── Steering & transverse ─────────────
export type KpiUnit = "count" | "pct" | "hours" | "tnd" | "days" | "score";

export interface KpiDefinition {
  key: string;
  label: LocalizedText;
  domain: Domain;
  formula: LocalizedText;
  unit: KpiUnit;
  source: string;
  frequency: "realtime" | "daily" | "monthly";
  ownerRole: RoleKey;
  thresholds?: { warn: number; crit: number; direction: "higher_is_better" | "lower_is_better" };
}

export interface Target { id: Id; siteId: Id; month: string; kpiKey: string; value: number }

export interface AuditEntry {
  id: Id;
  at: ISODateTime;
  actorId: Id | null;
  actorRole?: RoleKey;
  action: string; // e.g. leave.approve, access.denied, export.csv
  entityType: string;
  entityId?: Id;
  siteId?: Id;
  before?: unknown;
  after?: unknown;
  reason?: string;
  meta?: Record<string, unknown>;
}

export interface Notification {
  id: Id;
  userId: Id;
  type: string;
  title: MessageRef;
  body: MessageRef;
  link: string;
  read: boolean;
  at: ISODateTime;
  severity: "info" | "warning" | "critical";
  /** Automatic reminders: one notification per key (scheduler idempotence). */
  dedupeKey?: string;
}

/** Who receives an announcement (plans/15 §1). Resolved by `domain/rules/audience.ts`. */
export interface Audience {
  sites: "all" | Id[];
  roles: "all" | RoleKey[];
  departmentKinds?: DepartmentKind[];
}

export type AnnouncementCategory = "info" | "event" | "hr" | "training" | "urgent" | "celebration";
export type Reaction = "like" | "celebrate" | "thanks";

export interface Announcement {
  id: Id;
  title: LocalizedText;
  body: LocalizedText; // markdown
  category: AnnouncementCategory;
  priority: "normal" | "important";
  pinned: boolean;
  audience: Audience;
  authorId: Id;
  siteId: Id | null; // null = group-wide
  status: "draft" | "scheduled" | "published" | "archived";
  scheduledFor?: ISODateTime;
  publishedAt?: ISODateTime;
  expiresAt?: ISODateTime;
  requireAck: boolean;
  event?: { date: ISODate; start?: HHmm; end?: HHmm; location: LocalizedText };
  reads: Record<Id, ISODateTime>;
  acks: Record<Id, ISODateTime>;
  reactions: Record<Id, Reaction>;
  createdAt: ISODateTime;
}

export interface FeatureFlags {
  finance: boolean;
  assistant: boolean;
  qrAttendance: boolean;
  clientPortal: boolean;
}

export interface BudgetLine { id: Id; siteId: Id; month: string; category: string; plannedMillimes: number; actualMillimes: number }

// ───────────── Whole database ─────────────
export interface DB {
  meta: {
    seedVersion: number;
    demoAnchor: { demoTime: number; realTime: number }; // epoch ms
    flags: FeatureFlags;
  };
  sites: Record<Id, Site>;
  departments: Record<Id, Department>;
  users: Record<Id, User>;
  workSchedules: Record<Id, WorkSchedule>;
  holidays: Record<Id, Holiday>;
  employees: Record<Id, Employee>;
  contracts: Record<Id, Contract>;
  timeEntries: Record<Id, TimeEntry>;
  timeImports: Record<Id, TimeImportBatch>;
  leaveTypes: Record<Id, LeaveType>;
  leaveRequests: Record<Id, LeaveRequest>;
  leaveBalances: Record<Id, LeaveBalance>;
  payrollPeriods: Record<Id, PayrollPeriod>;
  payrollLines: Record<Id, PayrollLine>;
  categories: Record<Id, Category>;
  courses: Record<Id, Course>;
  modules: Record<Id, CourseModule>;
  lessons: Record<Id, Lesson>;
  quizzes: Record<Id, Quiz>;
  rooms: Record<Id, Room>;
  trainers: Record<Id, Trainer>;
  learners: Record<Id, Learner>;
  sessions: Record<Id, Session>;
  slots: Record<Id, SessionSlot>;
  enrollments: Record<Id, Enrollment>;
  attendance: Record<Id, Attendance>;
  lessonProgress: Record<Id, LessonProgress>;
  quizAttempts: Record<Id, QuizAttempt>;
  evaluations: Record<Id, Evaluation>;
  certificateTemplates: Record<Id, CertificateTemplate>;
  certificates: Record<Id, Certificate>;
  companies: Record<Id, Company>;
  b2bRequests: Record<Id, B2BRequest>;
  kpiDefinitions: Record<string, KpiDefinition>;
  targets: Record<Id, Target>;
  budgetLines: Record<Id, BudgetLine>;
  audit: Record<Id, AuditEntry>;
  notifications: Record<Id, Notification>;
  announcements: Record<Id, Announcement>;
}

export type CollectionKey = Exclude<keyof DB, "meta">;
