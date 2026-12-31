# 02 — Data model

All entities are defined as **zod schemas** in `src/domain/schemas/` and the types are inferred. The store holds normalised collections: `Record<Id, Entity>` plus an index map built on hydrate.

Legend: `?` = optional, `S` = sensitive field (masked without `view_sensitive`), `→` = foreign key.

## 0. Common

- [ ] `BaseEntity`: `id`, `createdAt`, `createdBy → User`, `updatedAt`, `updatedBy → User`
- [ ] `SiteScoped`: `siteId → Site` (every operational entity is site-scoped; consolidated views aggregate)
- [ ] `DocumentRef`: `id`, `name`, `mime`, `sizeKb`, `url` (bundled demo asset or placeholder), `uploadedAt`, `uploadedBy`, `category`
- [ ] `Approval`: `step` (int), `role`, `actorId?`, `decision: pending|approved|rejected`, `at?`, `comment?`
- [ ] `Correction`: `field`, `before`, `after`, `reason` (required), `reasonLang`, `by`, `at`, `approvedBy?`
- [ ] `Locale = 'fr' | 'en' | 'ar'`; `LocalizedText = { fr: string; en?: string; ar?: string }` (FR required, fallback to FR). Rules for which text is stored how: [14-i18n-rtl.md §3](14-i18n-rtl.md)
- [ ] `MessageRef = { key: string; params?: Record<string, string | number> }` for system-generated text (notifications, insights, status history), rendered in the viewer's language

## 1. Organisation (ORG)

- [ ] **Site**: `code` (HM, SS, NB…), `name: LocalizedText`, `city: LocalizedText`, `address`, `phone`, `status: active|inactive`, `openedAt`, `deactivatedAt?`, `activities: Activity[]`, `settings: SiteSettings`, `color` (UI accent for charts)
  - `Activity`: `formation_pro | formation_initiale | b2b | restauration | evenementiel`
  - `SiteSettings`: `workScheduleId`, `defaultSessionCapacity`, `attendanceGraceMinutes`, `localHolidays: date[]`
- [ ] **Department**: `siteId`, `name?: LocalizedText` (override; default label comes from `kind` via `enum.departmentKind.*`), `kind: direction|rh|formation|administration|restauration|evenementiel|technique|autre`, `managerUserId?`, `active`
- [ ] **User**: `fullName`, `email`, `phone`, `avatarUrl?`, `active`, `locale: Locale`, `roleAssignments: RoleAssignment[]`, `employeeId?`, `trainerId?`, `learnerId?`, `companyContactId?`, `lastLoginAt?`
- [ ] **RoleAssignment**: `role: RoleKey`, `scope: { sites: 'all' | SiteId[]; departments?: DepartmentId[]; domains?: Domain[] }`, `delegatedBy?`, `validFrom?`, `validTo?`
  - `RoleKey`: `group_admin | executive | site_manager | hr_manager | training_manager | finance_manager | employee | trainer | learner | company_contact`
  - `Domain`: `org | hr | training | finance | reporting`
- [ ] **WorkSchedule**: `name`, `weeklyHours`, `days: { weekday 1-7, start 'HH:mm', end 'HH:mm', breakMinutes }[]`
- [ ] **Holiday**: `date`, `label`, `siteId?` (null = national)

## 2. HR (RH)

- [ ] **Employee** (SiteScoped): `matricule`, `firstName`, `lastName`, `gender`, `birthDate S`, `cin S` (stored masked except in demo), `phone`, `email`, `address S`, `departmentId`, `position`, `managerEmployeeId?`, `hireDate`, `endDate?`, `status: active|on_leave|suspended|left`, `currentContractId`, `workScheduleId`, `documents: DocumentRef[]`, `emergencyContact S`
- [ ] **Contract**: `employeeId`, `type: cdi|cdd|sivp|karama|stage|freelance`, `startDate`, `endDate?`, `weeklyHours`, `grossMonthlyMillimes S`, `hourlyRateMillimes? S`, `trialEndDate?`, `status: draft|active|ended`, `document?: DocumentRef`
- [ ] **TimeEntry** (pointage, SiteScoped): `employeeId`, `date`, `expectedStart?`, `expectedEnd?`, `clockIn?`, `clockOut?`, `breakMinutes`, `source: badge|manual|import`, `workedMinutes` (derived), `status: ok|anomaly|corrected|justified`, `anomalies: AnomalyType[]`, `corrections: Correction[]`
  - `AnomalyType`: `missing_in | missing_out | late | early_leave | overtime | unexpected_presence | absent_unjustified`
- [ ] **TimeImportBatch**: `siteId`, `fileName`, `importedAt`, `importedBy`, `rows`, `accepted`, `rejected`, `errors: {row, message}[]`
- [ ] **LeaveType**: `code`, `label: LocalizedText`, `paid`, `countsAgainstBalance`, `requiresDocument`, `maxDaysPerRequest?`, `color`
  - seed: `CP` congé payé, `MAL` maladie, `EXC` exceptionnel, `SS` sans solde, `MAT` maternité, `FORM` formation, `ABS_INJ` absence injustifiée (system)
- [ ] **LeaveRequest** (SiteScoped): `employeeId`, `typeId`, `startDate`, `endDate`, `startHalf: am|pm|full`, `endHalf`, `days` (derived: working days excluding holidays), `reason?`, `document?`, `status: draft|submitted|manager_approved|approved|rejected|cancelled`, `approvals: Approval[]`, `submittedAt?`
- [ ] **LeaveBalance**: `employeeId`, `year`, `typeId`, `opening`, `accrued`, `taken`, `pending`, `remaining` (derived)
- [ ] **ApprovalCircuit** (configurable): `scope: {siteId?, typeId?}`, `steps: { order, role: site_manager|hr_manager|executive }[]`
- [ ] **PayrollPeriod** (SiteScoped): `month 'YYYY-MM'`, `status: open|site_checked|hr_validated|sent_to_payroll|archived`, `transitions: {to, by, at, comment?}[]`, `lockedAt?`
- [ ] **PayrollVariableLine**: `periodId`, `employeeId`, `expectedHours`, `workedHours`, `overtimeHours`, `nightHours?`, `justifiedAbsenceDays`, `unjustifiedAbsenceDays`, `paidLeaveDays`, `sickDays`, `unpaidLeaveDays`, `trainingDays`, `bonuses: {label, amountMillimes}[] S`, `deductions: {label, amountMillimes}[] S`, `indicativeCostMillimes S`, `anomalies: string[]`, `status: draft|checked|validated`, `corrections: Correction[]`, `computedAt`, `ruleVersion`

## 3. Training + LMS (FORM)

- [ ] **Category**: `name: LocalizedText`, `icon`, `color` (Hôtellerie, Cuisine, Langues, Bureautique, Management, Soft skills, Hygiène & sécurité)
- [ ] **Course** (catalog item): `code`, `title: LocalizedText`, `slug`, `categoryId`, `activity: formation_pro|formation_initiale|b2b`, `modality: presentiel|distanciel|hybride`, `level: debutant|intermediaire|avance`, `durationHours`, `objectives: LocalizedText[]`, `prerequisites?: LocalizedText`, `targetAudience: LocalizedText`, `description: LocalizedText` (markdown), `contentLocales: Locale[]` (languages with complete lesson content), `coverUrl`, `priceMillimes?`, `status: draft|published|archived`, `ownerUserId`, `siteIds: SiteId[]` (sites offering it), `certificateTemplateId?`, `passingScore?` (0–100), `minAttendancePct` (for certificate)
- [ ] **CourseModule**: `courseId`, `order`, `title: LocalizedText`, `description?: LocalizedText`
- [ ] **Lesson**: `moduleId`, `courseId`, `order`, `title: LocalizedText`, `type: video|pdf|article|quiz|assignment|live|in_person`, `durationMin`, `required`, `content` (FR, required) + `translations?: Partial<Record<'en'|'ar', LessonContent>>`; `LessonContent` is a discriminated union:
  - `video { url, posterUrl, transcript? }` · `pdf { url, pages }` · `article { markdown }` · `quiz { quizId }` · `assignment { instructions, dueOffsetDays }` · `live { meetingUrl? }` · `in_person { note }`
- [ ] **Quiz**: `title: LocalizedText`, `passingScore`, `attemptsAllowed`, `shuffle`, `timeLimitMin?`, `questions: Question[]`
  - `Question`: `id`, `type: single|multiple|true_false|short_text`, `prompt: LocalizedText`, `options?: {id, label: LocalizedText}[]`, `correct: string[] | string` (option ids; for `short_text`, accepted answers per locale), `points`, `explanation?: LocalizedText`
- [ ] **Program** (opt, parcours): `title`, `courseIds[]`, `targetAudience`, `durationWeeks`
- [ ] **Room** (SiteScoped): `name: LocalizedText`, `capacity`, `equipment: string[]`, `kind: classroom|kitchen|restaurant|lab|meeting|virtual`, `active`
- [ ] **Trainer**: `userId`, `employeeId?`, `type: internal|external`, `specialtyCategoryIds[]`, `siteIds[]`, `bio`, `hourlyRateMillimes? S`, `maxHoursPerWeek`, `availability: { weekday, start, end }[]`, `unavailability: { from, to, reason }[]`, `ratingAvg` (derived), `documents: DocumentRef[]` (CV, diplômes)
- [ ] **Learner**: `userId?`, `firstName`, `lastName`, `email`, `phone`, `birthDate? S`, `gender`, `kind: individual|b2b|initial`, `companyId?`, `siteId` (home site), `educationLevel?`, `createdAt`, `tags[]`
- [ ] **Session** (SiteScoped; "session de formation"): `code`, `courseId`, `title?` (override), `activity`, `modality`, `startDate`, `endDate`, `capacity`, `minParticipants`, `defaultRoomId?`, `onlineUrl?`, `leadTrainerId`, `coTrainerIds[]`, `status`, `b2bRequestId?`, `companyId?` (intra-entreprise), `priceMillimes?`, `enrollmentOpen`, `cancellationReason?`, `closedAt?`, `closedBy?`
  - `status`: `draft | planned | open | full | ongoing | completed | closed | cancelled`
- [ ] **SessionSlot** ("séance"; trainer session): `sessionId`, `siteId`, `date`, `start`, `end`, `roomId?`, `trainerId`, `lessonIds[]` (LMS content covered), `topic`, `status: scheduled|in_progress|done|cancelled|rescheduled`, `trainerCheckInAt?`, `trainerCheckOutAt?`, `attendanceSecret?` (random, set when the trainer starts the slot; the rotating 6-character code is **derived**, never stored, see 06 §D2), `attendanceClosedAt?`, `notes?`, `rescheduledFromSlotId?`
- [ ] **Enrollment**: `sessionId`, `learnerId`, `source: online|admin|b2b|import`, `status: pending|validated|waitlisted|cancelled|in_progress|completed|failed|no_show`, `requestedAt`, `validatedAt?`, `validatedBy?`, `progressPct` (derived), `attendancePct` (derived), `finalScore?`, `certificateId?`, `paymentStatus?` (later, finance lot)
- [ ] **Attendance** (learner per slot): `slotId`, `enrollmentId`, `learnerId`, `status: present|late|absent|excused`, `method: manual|qr|code`, `markedBy`, `markedAt`, `minutesLate?`, `note?`, `corrections: Correction[]`
- [ ] **LessonProgress**: `enrollmentId`, `lessonId`, `status: not_started|in_progress|completed`, `startedAt?`, `completedAt?`, `lastPositionSec?`, `score?`
- [ ] **QuizAttempt**: `enrollmentId`, `quizId`, `startedAt`, `submittedAt?`, `answers: Record<questionId, string|string[]>`, `score`, `passed`
- [ ] **AssignmentSubmission** (opt): `enrollmentId`, `lessonId`, `text?`, `file?: DocumentRef`, `submittedAt`, `grade?`, `feedback?`, `gradedBy?`
- [ ] **Evaluation** (satisfaction): `sessionId`, `enrollmentId`, `ratings: { content, trainer, organisation, overall }` (1–5), `comment?`, `submittedAt`
- [ ] **TrainerEvaluation** (opt, trainer's report on a session): `sessionId`, `trainerId`, `summary`, `issues?`, `submittedAt`
- [ ] **Certificate** (attestation): `enrollmentId`, `number` (`HLV-{SITE}-{YYYY}-{seq}`), `issuedAt`, `issuedBy`, `templateId`, `status: issued|revoked`, `verificationCode`
- [ ] **CertificateTemplate**: `name: LocalizedText`, `body: LocalizedText` (with `{{learner}}`, `{{course}}`, `{{hours}}`, `{{dates}}`, `{{site}}`), `signatoryName`, `signatoryTitle: LocalizedText`, `bilingualLayout: boolean` (FR/AR side by side)
- [ ] **Company** (B2B client): `name`, `sector`, `city`, `taxId?`, `contacts: { id, name, role, email, phone, userId? }[]`, `siteId` (account owner site), `notes?`
- [ ] **B2BRequest** (SiteScoped): `companyId`, `contactId`, `need` (text), `courseIds[]`, `headcount`, `preferredPeriod {from, to}`, `preferredModality`, `location: on_site_hlv|client_premises|online`, `status: new|qualifying|proposal_sent|accepted|scheduled|in_delivery|delivered|closed|lost`, `ownerUserId`, `sessionIds[]`, `estimatedAmountMillimes?`, `lostReason?`, `history: {status, at, by, comment?}[]`

## 4. Steering (PIL) & transverse

- [ ] **KpiDefinition**: `key`, `label: LocalizedText`, `domain`, `formula: LocalizedText` (human text), `unit: count|pct|hours|tnd|days`, `source` (entities), `frequency: realtime|daily|monthly`, `ownerRole`, `thresholds: { warn, crit, direction: higher_is_better|lower_is_better }`, `missingDataRule: show_gap|exclude|zero`, `version`
- [ ] **Target**: `siteId`, `month`, `kpiKey`, `value`
- [ ] **KpiSnapshot** (derived on the fly, memoised): `kpiKey`, `siteId|'all'`, `period`, `value | null`, `completeness: 0–1`, `missingReasons[]`, `computedAt`, `sourceRefs[]`
- [ ] **AuditLog**: `at`, `actorId`, `actorRole`, `action` (e.g. `leave.approve`, `timeEntry.correct`, `payroll.validate`, `export.csv`, `access.denied`, `site.deactivate`), `entityType`, `entityId`, `siteId?`, `before?`, `after?`, `reason?`, `meta?`
- [ ] **Notification**: `userId`, `type`, `title: MessageRef`, `body: MessageRef`, `link` (internal route), `read`, `at`, `severity: info|warning|critical`
- [ ] **Insight** (assistant): `ruleKey`, `scope {siteId|'all', domain}`, `period`, `severity`, `title: MessageRef`, `text: MessageRef`, `confidence: high|medium|low`, `sourceRefs: { entityType, entityId?, kpiKey?, route }[]`, `generatedAt`
- [ ] **FeatureFlags**: `finance`, `restaurant`, `events`, `assistant`, `qrAttendance`, `b2bPortal`
- [ ] **ExportJob** (log only): `kind`, `filters`, `rowCount`, `by`, `at`, `scopeSites[]`

## 5. Status machines (in `domain/status/`, unit-tested)

- [ ] Session: `draft → planned → open ⇄ full → ongoing → completed → closed`; `cancelled` from `draft|planned|open|full` (reason required). `ongoing` and `completed` are auto-derived from dates and slot statuses; `closed` is a manual action by the training manager once the attendance and evaluations are in.
- [ ] SessionSlot: `scheduled → in_progress → done`; `scheduled → cancelled | rescheduled` (rescheduled creates a new slot linked by `rescheduledFromSlotId`).
- [ ] Enrollment: `pending → validated | waitlisted | cancelled`; `waitlisted → validated` (seat freed); `validated → in_progress → completed | failed`; `validated → no_show`.
- [ ] LeaveRequest: `draft → submitted → manager_approved → approved`; any pending step can go `→ rejected` (comment required); `submitted|manager_approved → cancelled` by the requester; `approved → cancelled` needs HR plus a reason (audit).
- [ ] TimeEntry: `anomaly → corrected` (reason + approver) or `→ justified` (linked to a leave); `ok → corrected` after validation requires a reason.
- [ ] PayrollPeriod: `open → site_checked → hr_validated → sent_to_payroll → archived`; going back one step needs a reason (audit). Lines are locked from `hr_validated` onward, so corrections create a `Correction` record and never edit silently. `[RH-04]`
- [ ] B2BRequest: `new → qualifying → proposal_sent → accepted → scheduled → in_delivery → delivered → closed`; `→ lost` from any pre-`accepted` state (reason required).

## 6. Relations diagram

```mermaid
erDiagram
  Site ||--o{ Department : has
  Site ||--o{ Employee : employs
  Site ||--o{ Room : has
  Site ||--o{ Session : hosts
  User ||--o{ RoleAssignment : has
  User |o--o| Employee : is
  User |o--o| Trainer : is
  User |o--o| Learner : is
  Employee ||--o{ Contract : signs
  Employee ||--o{ TimeEntry : clocks
  Employee ||--o{ LeaveRequest : requests
  PayrollPeriod ||--o{ PayrollVariableLine : contains
  Category ||--o{ Course : groups
  Course ||--o{ CourseModule : has
  CourseModule ||--o{ Lesson : has
  Lesson |o--o| Quiz : uses
  Course ||--o{ Session : scheduled_as
  Session ||--o{ SessionSlot : has
  Trainer ||--o{ SessionSlot : teaches
  Session ||--o{ Enrollment : has
  Learner ||--o{ Enrollment : has
  SessionSlot ||--o{ Attendance : records
  Enrollment ||--o{ LessonProgress : tracks
  Enrollment ||--o{ QuizAttempt : tracks
  Enrollment |o--o| Certificate : yields
  Company ||--o{ B2BRequest : submits
  B2BRequest ||--o{ Session : produces
  Company ||--o{ Learner : employs
```

## 7. Derived values (compute, never store twice)

- [ ] `Enrollment.progressPct` = completed required lessons / required lessons
- [ ] `Enrollment.attendancePct` = present+late slots / done slots (excused counted separately and shown)
- [ ] `Session.fillRate` = validated enrollments / capacity
- [ ] `TimeEntry.workedMinutes` = clockOut − clockIn − break (null if a clock event is missing → anomaly)
- [ ] `LeaveBalance.remaining` = opening + accrued − taken − pending
- [ ] Trainer weekly load = sum of slot durations in the ISO week

## DoD — Data model

- [ ] All schemas exist with zod, and types are exported from `domain/schemas/index.ts`.
- [ ] Status machines have unit tests for every allowed and forbidden transition.
- [ ] `seed:check` validates 100% of seed records against the schemas, with referential integrity checks (every FK resolves).
