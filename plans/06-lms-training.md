# 06 — Training + integrated LMS

CDCF refs: `FORM-01..05`, workflow **B**, `REC-03`. This is the largest module. It has four faces:

| Face | Who | Routes |
|------|-----|--------|
| **Back-office formation** | training_manager, site_manager | `/training/*` |
| **Trainer portal** | trainer | `/teach/*` |
| **Learner portal (LMS)** | learner | `/learn/*` |
| **B2B client view** (opt) | company_contact | `/client/*` |

```mermaid
flowchart LR
  R[Demande / inscription] --> V[Validation admin] --> S[Création session] --> A[Affectation formateur + site/salle]
  A --> P[Planning des séances] --> T[Séance: présence QR/manuel + contenu LMS]
  T --> L[Apprenant: leçons, quiz, progression]
  T --> C[Clôture session: présences, évaluations]
  L --> C --> Cert[Attestations] --> Rep[Rapport de session]
```

---

## A. Catalog & LMS authoring `[FORM-01]`

### A1. Catalog
- [ ] `/training/catalog/`: course grid (cover, code, title, category, modality badge, hours, level, status, sites). Filters: category, modality, activity, site, status. Search.
- [ ] `/training/course/?id=` detail tabs: **Présentation** (description, objectives, prerequisites, audience), **Programme** (modules/lessons tree with durations), **Sessions** (past/upcoming of this course), **Statistiques** (sessions delivered, learners, avg attendance, avg score, satisfaction), **Historique**.
- [ ] Create/edit a course (`/training/course/edit/?id=`): metadata form, cover from the bundled image picker, sites offering it, certificate rules (`minAttendancePct`, `passingScore`, template).
- [ ] Status transitions: draft → published → archived. Archived courses cannot get new sessions but stay in reports.
- [ ] Duplicate a course (deep copy of modules/lessons/quizzes).
- [ ] **Languages**: every text field in the course and lesson editors uses `<LocalizedTextInput>` (FR / EN / AR tabs, FR required). The Arabic tab edits right-to-left. A per-course language coverage indicator ("FR ✓ · EN ✓ · AR 60%") sets `contentLocales` automatically once every required lesson has that language.

### A2. Content builder (LMS authoring)
- [ ] Modules list with drag-to-reorder (touch-friendly handles; use up/down buttons on mobile as a fallback).
- [ ] Lesson editor by type:
  - [ ] **Article**: markdown editor with preview (use `react-markdown` to render)
  - [ ] **Vidéo**: choose a bundled asset or URL, poster, duration, optional transcript
  - [ ] **PDF**: choose a bundled asset, page count
  - [ ] **Quiz**: question builder (single, multiple, true/false, short text); options; correct answer(s); points; explanation; passing score; attempts; shuffle; time limit
  - [ ] **Devoir** (opt): instructions, due offset
  - [ ] **Présentiel / Live**: note shown to learners (e.g. "Séance pratique en cuisine pédagogique")
- [ ] Flag each lesson as `required` or optional; an estimated total duration is computed.
- [ ] "Aperçu apprenant" preview mode renders the course exactly as the learner sees it, with a language selector to preview FR / EN / AR (RTL).
- [ ] Validation: a course can be published only if it has at least one module, every required quiz has questions, and every quiz has a passing score.

## B. Sessions (training sessions) `[FORM-01] [FORM-03]`

### B1. List & calendar
- [ ] `/training/sessions/`: list grouped by status (En cours, À venir, Inscriptions ouvertes, Terminées, Annulées). Cards show the course, site, dates, trainer avatar, a fill gauge (validated/capacity), and a badge for the next slot. Filters come from the scope bar plus course, trainer, modality, and status.
- [ ] Mobile shortcut chips: "Aujourd'hui", "Cette semaine", "Alertes".

### B2. Create session (`/training/session/new/`) — mobile stepper
1. [ ] **Formation**: pick a course (published only). Activity and modality are prefilled; for B2B, link a company or B2B request.
2. [ ] **Lieu & capacité**: site (active, in scope), default room (filtered by site and capacity ≥ planned seats, with a warning otherwise), online URL if distanciel/hybride, capacity, minParticipants.
3. [ ] **Formateurs**: lead plus co-trainers. Each candidate shows specialty match, site eligibility, availability over the period, and current weekly load.
4. [ ] **Planning**: a recurrence generator (start date, weekdays, start/end time, number of slots or until the course hours are covered) produces a slot list. Slots can be edited individually. Lessons are auto-distributed to slots in module order and can be edited.
5. [ ] **Conflits**: live conflict check (§C). The user must resolve or **explicitly confirm** each warning; blocking errors cannot be confirmed `[FORM-03: les responsables confirment les modifications]`.
6. [ ] **Récapitulatif**: save as `draft` or `planned`, then optionally open enrolments.
- [ ] Session code generated as `{COURSE}-{SITE}-{YYMM}-{seq}` (e.g. `SOF-100-SS-2701-01`).

### B3. Session detail (`/training/session/?id=`) tabs
- [ ] **Aperçu**: status with allowed transitions as action buttons, key facts, a fill gauge, attendance rate, average progress, next slot, alerts.
- [ ] **Séances**: slot timeline (past = done/cancelled, today highlighted, future). Each slot shows its trainer, room, topic/lessons, attendance summary (`12/14 présents`), and actions (reschedule, cancel with reason, change trainer/room → conflict re-check).
- [ ] **Participants**: enrolments with status, attendance %, progress %, score, and certificate status. Actions: validate, waitlist, cancel, add learner (search existing or **quick-create**), bulk import (CSV paste for B2B lists), promote from waitlist.
- [ ] **Présences**: matrix (learners × slots) on desktop; on mobile, a per-slot list plus a per-learner summary. Corrections after a slot closes need a reason (audit).
- [ ] **Contenu**: course content with the lessons covered per slot; trainer materials added to this session (documents).
- [ ] **Évaluations**: satisfaction results (averages per criterion, comments), response rate, trainer report.
- [ ] **Rapport**: printable session report `[FORM-05]` (see §F).
- [ ] **Historique**: audit.

### B4. Session lifecycle rules
- [ ] `open` lets learners self-enrol (if `enrollmentOpen`) and admins add them. When validated = capacity, status auto-moves to `full` and new requests are waitlisted.
- [ ] Cancelling an enrolment in a `full` session suggests promoting the first waitlisted learner (with a notification).
- [ ] `ongoing` / `completed` are derived from slots and the clock.
- [ ] **Close session** (`session.close`) checklist sheet:
  - [ ] all past slots are `done` or `cancelled`
  - [ ] attendance is taken for all done slots
  - [ ] final scores are computed
  - [ ] the evaluation window has ended or the user confirms
  - [ ] On close: enrolments move to `completed`/`failed` according to the rules, certificates are generated for those eligible (§E), the report is frozen, and an audit entry is written.
- [ ] Cancel session: reason required; enrolled learners are notified; slots are cancelled.

## C. Planning & conflict detection `[FORM-03]`

### C1. Planning views (`/training/planning/`)
- [ ] **Mobile**: a day view (agenda list) as the default, a horizontal day picker strip, and a toggle to a week view (compact 7-column grid).
- [ ] **Desktop**: week view with a resource axis toggle — by room, by trainer, or by site.
- [ ] Colour by category, a hatched pattern for cancelled slots, and a red outline for conflicts.
- [ ] Tapping a slot opens a bottom sheet with details and actions (open session, take attendance, reschedule).
- [ ] (opt) Drag to reschedule on desktop; it triggers the conflict check and a confirmation.

### C2. Conflict engine (`domain/rules/conflicts.ts`, pure, unit-tested)
- [ ] Input: a candidate slot or set of slots plus all existing non-cancelled slots, trainers, and rooms.
- [ ] Rules and severity:

| Rule | Severity | Condition |
|------|----------|-----------|
| `trainer_overlap` | error | The same trainer has overlapping slots |
| `room_overlap` | error | The same physical room has overlapping slots (virtual rooms never conflict) |
| `trainer_unavailable` | error | The slot intersects a trainer unavailability, or is outside declared availability (that second case is a warning) |
| `trainer_travel` | warning | Consecutive slots for one trainer on different sites with a gap under the configurable `travelMinutes` (default 60) |
| `room_capacity` | warning | Session capacity > room capacity |
| `trainer_overload` | warning | Weekly hours > `maxHoursPerWeek` |
| `holiday` | warning | The slot is on a national or local holiday |
| `outside_session_dates` | error | The slot is outside the session's start/end |
| `learner_overlap` | warning | An enrolled learner has another slot at the same time (shown on the enrolment action) |

- [ ] Output: `{ rule, severity, slotIds, message, suggestion? }[]`. The suggestion offers the next free time for the trainer and room (search the same weekday ±7 days, during working hours).
- [ ] Global "Conflits" panel: all current conflicts in scope, each with a "Résoudre" action. The seeded C1–C4 must appear.
- [ ] Confirming a warning writes an audit entry (`slot.conflict_override`) with the warning text.

## D. Trainers & trainer sessions

### D1. Back-office (`/training/trainers/`)
- [ ] List: avatar, internal/external badge, specialties, sites, hours this month, rating. Filters.
- [ ] Detail `/training/trainer/?id=`: profile, documents (CV, diplômes), specialties, sites, availability editor (weekly template + unavailability periods), upcoming slots, delivered hours per month (chart), indicative cost (externals; sensitive), evaluations received.
- [ ] Create or link a trainer from an employee (internal) or as a new external person.

### D2. Trainer portal (`/teach/`) — mobile-first, primary device is a phone
- [ ] **Aujourd'hui** (home): today's slots as large cards (time, course, room/site, learners count, status). The primary CTA changes with state: "Démarrer la séance", "Faire l'appel", or "Clôturer".
- [ ] **Slot screen** (`/teach/slot/?id=`):
  - [ ] Check in as trainer ("Démarrer"): sets `trainerCheckInAt` and status `in_progress`.
  - [ ] **Attendance** `[FORM-02]`:
    - [ ] Manual roll call: list of learners with a large tap target cycling present → late → absent, plus an "excused" long-press/menu. "Tous présents" bulk action. Search.
    - [ ] **QR mode** (flag `qrAttendance`): a full-screen QR encoding `slotId` + a rotating 6-character code. Learners scan it from their portal, or type the code. A live counter shows check-ins.
      - [ ] **Code derivation** (`domain/rules/attendanceCode.ts`, pure, **synchronous**, unit-tested): `code = encode(cyrb53(attendanceSecret + slotId + clock.qrWindow()))` → 6 characters from an alphabet without ambiguous characters (0/O, 1/I). It uses a small pure-JS hash, **not `crypto.subtle`**, which is undefined on non-secure origins (phone on LAN `http://192.168.x.x`). The code is not a security boundary in the MVP. `attendanceSecret` is generated when the trainer starts the slot. The code is never stored. `clock.qrWindow()` = `floor(clock.now() / 30 000)`, the same value in every tab (01 §6).
      - [ ] **Validation on the learner side**: recompute the code for the current and the previous 30 s window (clock-skew tolerance) from the slot data in the store. It is accepted only if the learner has a validated enrolment, the slot is `in_progress`, and attendance is not closed. Then an `Attendance` is written with `method: qr|code`.
      - [ ] **Demo topology (no backend, README D-13)**: the trainer view and the learner view must share one store. Two ways to demo it: (a) **two tabs of the same browser** (trainer tab + learner tab), with the live counter updated through the cross-tab `storage` sync (01 §4); (b) **one device**: the trainer shows the QR, then switches persona to the learner, who scans or types it. Two separate phones do **not** sync, so the UI shows an info note in QR mode: "Démo : même appareil ou même navigateur".
      - [ ] The QR/code is only a demo of the flow; with a backend, validation moves server-side (the secret never reaches the learner's device).
    - [ ] Late threshold uses `attendanceGraceMinutes`, so late is auto-set by check-in time.
  - [ ] Lessons covered today: tick the planned lessons and optionally add an unplanned one, which updates LMS progress where the lesson type is `in_person`/`live`.
  - [ ] Notes / incidents (free text).
  - [ ] Upload material (bundled asset picker in the MVP; camera/file through the platform adapter in Capacitor).
  - [ ] **Clôturer la séance**: locks attendance (`attendanceClosedAt`), sets the status to `done`, and sets `trainerCheckOutAt`. Edits after this require the `attendance.correct` flow.
- [ ] **Mes sessions**: sessions where the user is lead or co-trainer, with learner progress overview (per learner: progress %, attendance %, last quiz score) and grading of assignments (opt).
- [ ] **Planning**: personal agenda (day/week).
- [ ] **Disponibilités**: edit own weekly availability and declare unavailability. This notifies the training manager if it collides with already-scheduled slots.
- [ ] **Mon activité**: hours delivered this month and the previous one, sessions count, average rating.
- [ ] Trainer end-of-session report form (opt): summary, issues, recommendations.

## E. Learner portal — LMS (`/learn/`) `[FORM-02]`

- [ ] **Accueil**: "Continuer" card (last lesson), today's/next in-person slot with a "Je suis présent(e)" button (opens the scanner or code input during the slot window), progress rings per enrolment, notifications.
- [ ] **Mes formations**: enrolments (in progress, upcoming, completed) with progress %, attendance %, and the next slot.
- [ ] **Course player** (`/learn/course/?enrollment=`): module accordion, lesson status icons, total progress, and lock rules (opt: sequential unlocking when the course is set to `sequential`).
- [ ] **Lesson view** (`/learn/lesson/?enrollment=&lesson=`):
  - [ ] Video: HTML5 player with resume position (`lastPositionSec`); marked complete at ≥ 90% watched.
  - [ ] PDF: inline viewer (`<iframe>`/`<object>` with a download fallback); marked complete on "J'ai terminé".
  - [ ] Article: rendered markdown; marked complete on scroll-end plus a button.
  - [ ] Quiz: one question per screen on mobile, a progress bar, and a timer if set. Submit → score, pass/fail, explanations, and remaining attempts. Best score is kept.
  - [ ] Assignment (opt): text answer and file (asset picker); status pending → graded.
  - [ ] In-person/live: info card plus slot date; completion comes from attendance.
  - [ ] Prev/next navigation; sticky bottom bar with "Marquer comme terminé".
- [ ] **Mon planning**: upcoming slots for all enrolments.
- [ ] **Catalogue** (B2C): browse published courses with open sessions at the learner's site. "Demander l'inscription" creates a `pending` enrolment, which an admin validates `[workflow B: validation administrative]`.
- [ ] **Évaluer la formation**: the satisfaction form unlocks after the last slot (1–5 stars for content, trainer, organisation, overall, plus a comment). One per enrolment.
- [ ] **Mes attestations**: list, view, print (print CSS), verification code.
- [ ] Offline-tolerant (MVP): already-loaded lesson text renders without network, because the content is bundled and stored locally.
- [ ] **Content language**: lessons render in the learner's UI language when that translation exists. Otherwise FR is shown with a translated badge ("Disponible en français uniquement"), and the lesson text block gets `lang="fr" dir="ltr"` even inside the Arabic UI. Quiz answers are scored on option ids, so the language doesn't affect the score.

### E1. Completion & certificate rules (`domain/rules/completion.ts`)
- [ ] `eligible = attendancePct ≥ course.minAttendancePct AND (no final quiz OR bestScore ≥ passingScore) AND requiredLessons completed`
- [ ] On session close: eligible learners become `completed` and get a certificate issued (`certificate.issue`; manual "Émettre" buttons for the manager, or bulk). Non-eligible learners become `failed`, with the reasons shown.
- [ ] Certificate page (`/learn/certificate/?id=`, also accessible to managers): A4 print layout, HLV header, learner, course, hours, dates, site, number, verification code, signatory. Print language chooser: FR, EN, AR (RTL), or **bilingual FR/AR** side by side. Fields not yet specified are marked "modèle à valider" `[FORM-05: attestations à spécifier]`.
- [ ] Revoke certificate (reason, audit).

## F. Learners back-office & reports `[FORM-02] [FORM-05]`

- [ ] `/training/learners/`: list with search, filters (site, kind, company, status), quick-create (minimal fields: name, phone, email, site, kind).
- [ ] `/training/learner/?id=`: profile, enrolment history per session (status, attendance, scores, certificate), timeline of administrative events (enrolment requested/validated, waitlist, cancellation, certificate), LMS activity (last lessons, quiz attempts), and documents.
- [ ] Possible duplicates flagged on create (same phone or email) `[§8 nettoyage des doublons]`.
- [ ] **Session report** (printable plus CSV): session facts, trainers, slots delivered vs planned, hours delivered, enrolment funnel (requested → validated → completed), fill rate, attendance rate per slot and per learner, average progress, quiz results, satisfaction, incidents, and certificates issued.
- [ ] **Training reports** (`/reports/training/`): by site, session, trainer, activity, and period, with documented indicators: fill rate, attendance rate, completion rate, sessions planned vs delivered, cancellations, B2B count, and satisfaction. Each indicator links to its KPI definition `[FORM-05] [PIL-03]`.

## G. B2B pipeline `[FORM-04]`

- [ ] `/training/b2b/`: Kanban by status on desktop, grouped list with a status chip on mobile. Filters: site, owner, company.
- [ ] Request detail (`/training/b2b/request/?id=`): company plus contact, need, requested courses, headcount, preferred period/modality/location, estimated amount (indicative), status history, linked sessions, notes.
- [ ] Actions: advance status (each step can carry a comment), mark lost (reason), **"Créer la session intra"** (opens the session stepper prefilled with course, company, and headcount as capacity), bulk-enrol a company learner list.
- [ ] `/training/companies/`: company list/detail (contacts, requests, sessions, learners, completion rate).
- [ ] Invoicing link is hidden unless the finance flag is on `[FORM-04: lier la facturation uniquement si ce lot est validé]`.
- [ ] (opt) **Client view** `/client/` for `company_contact`: their requests, scheduled sessions, employee attendance and progress, and downloadable certificates. Strictly limited to their own company.

## DoD — LMS & Training

- [ ] REC-03 passes end to end on a phone viewport: create session → enrol (existing + quick-created) → assign trainer → trainer takes attendance (manual and code) → learner completes lessons + quiz → close session → certificate → session report.
- [ ] The conflict engine unit tests cover every rule; seeded C1–C4 appear in the conflicts panel.
- [ ] Learner P10 can resume a video at its saved position after a reload.
- [ ] Completion/certificate rules have unit tests for the boundaries (attendance exactly 80%, score exactly the passing score).
