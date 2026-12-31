# 03 — Demo data (seed)

The seed is **generated deterministically** (fixed PRNG seed `"hlv-2027"`) by TS generators in `src/data/seed/`, which run once on first load and whenever "Réinitialiser la démo" is pressed. Hand-written fixtures cover named personas and scripted scenarios. Generators fill the volume around them.

Demo clock: **Friday 15/01/2027 09:30 (Africa/Tunis)**. Data window: **01/10/2026 → 31/03/2027**, which gives completed, ongoing, and planned data.

All names and companies are **fictitious**. Tunisian first and last names come from curated lists (no real persons).

## 1. Generator structure

- [ ] `seed/index.ts` → `buildSeed(): SeedState` (pure; same output every run)
- [ ] `seed/rng.ts` → seeded PRNG plus helpers `pick`, `weighted`, `int`, `chance`, `shuffle`
- [ ] `seed/names.ts` → 80 first names (M/F), 60 last names, 10 company names, street names for Hammamet/Sousse/Nabeul
- [ ] Generators in dependency order: `sites → departments → schedules/holidays → users/roles → employees/contracts → trainers → rooms → categories/courses/modules/lessons/quizzes → learners/companies → b2bRequests → sessions → slots → enrollments → attendance → progress/quiz attempts → evaluations/certificates → timeEntries → leaveRequests/balances → payrollPeriods/lines → targets → kpiDefinitions → notifications → auditLog (history of seeded actions)`
- [ ] Heavy collections (time entries, attendance) are generated in a loop with no per-record hand-writing. Target total store size under 3 MB in localStorage, checked by `seed:check`.
- [ ] Store `seedVersion`. When it bumps, the store migration offers a reset.

## 2. Organisation

| Site | Code | Status | Activities | Notes |
|------|------|--------|-----------|-------|
| HLV Hammamet | HM | active | formation_pro, b2b, restauration, evenementiel | Bigger site; has training restaurant + kitchen lab |
| HLV Sousse | SS | active | formation_pro, formation_initiale, b2b | Has language lab |
| HLV Nabeul | NB | **inactive** (opened 2025, deactivated 30/09/2026) | formation_pro | Proves history is kept after deactivation `[ORG-01]`; can be reactivated in demo |

- [ ] Departments per active site: Direction, RH, Formation, Administration, plus Restauration (HM), Événementiel (HM), and Pédagogie initiale (SS). Total ≈ 13.
- [ ] Work schedule "Standard 40h" (Mon–Fri 08:00–17:00, 60 min break) and "Restauration 48h" (6 days, split shifts).
- [ ] National holidays 2026–2027 (14/01 Révolution etc. — mark list "à confirmer"). 14/01/2027 falls right before the demo date, so the holiday's impact on attendance is visible.

## 3. Personas (login picker)

| # | Persona | Role(s) & scope | Demo purpose |
|---|---------|-----------------|--------------|
| P1 | **Sami Ben Salah**, Admin groupe | `group_admin` all | Sites, users, roles, settings, audit, reset |
| P2 | **Leïla Trabelsi**, Directrice générale | `executive` all | Consolidated dashboards, reports, assistant |
| P3 | **Karim Jaziri**, Responsable site Hammamet | `site_manager` HM | Site dashboard, approvals HM; **cannot see SS** `[REC-01]` |
| P4 | **Amira Gharbi**, Responsable site Sousse | `site_manager` SS | Mirror of P3 for Sousse |
| P5 | **Nadia Mansour**, Responsable RH groupe | `hr_manager` all, domain hr | Leave validation, time anomalies, payroll variables |
| P6 | **Hichem Bouazizi**, Responsable formation | `training_manager` HM+SS, domain training | Catalog, sessions, planning, B2B, closing sessions |
| P7 | **Yosra Hammami**, Formatrice interne (HM) | `trainer` + `employee` HM | Trainer portal: today's slots, attendance via QR, materials |
| P8 | **Mehdi Chaabane**, Formateur externe | `trainer` HM+SS | External trainer, multi-site availability, conflict demo |
| P9 | **Ines Khelifi**, Agente administrative SS | `employee` SS | Self-service: clock view, leave request; no HR access |
| P10 | **Rami Ferchichi**, Apprenant B2C | `learner` HM | LMS: courses, lessons, quiz, attendance check-in, certificate |
| P11 | **Salma Dridi**, Apprenante B2B (Résidence Horizon Bay) | `learner` SS | B2B learner journey |
| P12 | **Walid Sassi**, Contact RH Hôtel Jasmin Bleu | `company_contact` | B2B client view of its employees' progress |
| P13 | **Olfa Riahi**, Responsable financière | `finance_manager` all | Indicative costs; finance page only if the finance flag is on |

- [ ] **Login accounts**: every persona has a test account (email + password `Demo@2027`), and there are 4 extra accounts for scope and edge cases (A6 RH Sousse, A8 Formation Sousse, A16 disabled, A17 admin with delegated HR). Full table: [04 §1a](04-auth-rbac-audit.md). Mapping: P1=A1, P2=A2, P3=A3, P4=A4, P5=A5, P6=A7, P7=A10, P8=A11, P9=A12, P10=A13, P11=A14, P12=A15, P13=A9.

- [ ] Each persona has an avatar (initials fallback), and the picker card shows role + scope + default language.
- [ ] Persona default languages: P3, P7, P10 → `ar`; P8, P11 → `en`; everyone else → `fr` (14 §7). The language can be changed on the login screen before choosing a persona.
- [ ] A "Changer de profil" quick switch is available in the user menu (demo mode only).

## 4. HR volumes

| Item | HM | SS | Total | Notes |
|------|----|----|-------|-------|
| Employees (active) | 26 | 19 | 45 | + 3 `left` (history), + 4 Nabeul employees transferred/left |
| Contract mix | CDI 60%, CDD 25%, SIVP/Karama 10%, stage 5% | | | 3 CDD ending within 30 days → alert |
| Time entries | ~26×(Oct–15 Jan working days) | | ≈ 3,400 | Generated per working day |
| Leave requests | 38 | 27 | 65 | Statuses: 70% approved (past), 10% rejected, 12% submitted/pending, 5% cancelled, 3% draft |
| Leave balances | per employee × CP/MAL | | | Accrual placeholder 2 days/month (labelled "règle à confirmer") |
| Payroll periods | Oct/Nov archived, Dec `hr_validated`, Jan `open` | same | 8 | Jan has live anomalies |

Time-entry generation rules:
- [ ] Clock-in follows a normal distribution around the expected start (σ ≈ 7 min). About 6% are late by more than the grace period.
- [ ] About 2% have `missing_out` and 0.5% `missing_in`. **January 2027 holds 11 open anomalies** (HM 7, SS 4) for the RH demo.
- [ ] About 4% overtime days (+30 to 120 min), concentrated in restauration around events.
- [ ] Approved leave days produce no time entry plus a `justified` marker. Unjustified absences: 3 in January (one employee, Bilel Naceur HM, 2 in a row → assistant insight).
- [ ] Holidays produce no entries.
- [ ] **Data gap**: SS has no imported time entries for 12/01/2027 (import failed) → dashboards show "donnée manquante" `[ORG-03] [PIL-03]`.
- [ ] One `TimeImportBatch` for SS on 13/01 with 2 rejected rows (unknown matricule, bad time format).

## 5. Training / LMS volumes

### Catalog (14 courses, 7 categories)

| Code | Title | Category | Modality | Hours | LMS content |
|------|-------|----------|----------|-------|-------------|
| HOT-101 | Service en salle — fondamentaux | Hôtellerie | présentiel | 60 | 4 modules, 14 lessons, 2 quizzes |
| HOT-201 | Réception & front office | Hôtellerie | hybride | 80 | 5 modules, 18 lessons, 3 quizzes |
| HOT-210 | Gouvernante d'étage | Hôtellerie | présentiel | 40 | 3 modules, 9 lessons, 1 quiz |
| CUI-101 | Cuisine de base | Cuisine | présentiel | 120 | 6 modules, 20 lessons, 3 quizzes |
| CUI-150 | Pâtisserie | Cuisine | présentiel | 80 | 4 modules, 12 lessons, 2 quizzes |
| HYG-100 | HACCP & hygiène alimentaire | Hygiène & sécurité | hybride | 14 | 3 modules, 8 lessons, 1 final quiz (passing 70) |
| SEC-110 | Sécurité incendie & premiers secours | Hygiène & sécurité | présentiel | 12 | 2 modules, 5 lessons |
| LNG-110 | Anglais professionnel hôtellerie | Langues | hybride | 48 | 4 modules, 16 lessons, 4 quizzes |
| LNG-120 | Français professionnel | Langues | distanciel | 40 | 4 modules, 12 lessons, 3 quizzes |
| LNG-130 | Allemand — accueil touristique | Langues | hybride | 40 | 3 modules, 10 lessons, 2 quizzes |
| BUR-100 | Excel pour la gestion | Bureautique | distanciel | 21 | 3 modules, 10 lessons, 2 quizzes |
| MGT-200 | Management d'équipe en hôtellerie | Management | présentiel | 28 | 4 modules, 10 lessons, 1 quiz |
| SOF-100 | Relation client & gestion des réclamations | Soft skills | hybride | 14 | 2 modules, 6 lessons, 1 quiz |
| EVT-100 | Organisation d'événements | Événementiel | présentiel | 35 | draft course (status `draft`) |

- [ ] Lesson content: real short French text for articles (150–400 words each for the top 3 courses; lorem-like FR filler is allowed only for the rest). **HYG-100 and SOF-100 are fully trilingual** (FR/EN/AR articles + quizzes); every course has its title, short description, and objectives in all 3 languages (14 §7). 3 bundled sample PDFs, 2 short sample videos (<5 MB, royalty-free) and a poster image reused across lessons.
- [ ] Quizzes: 5–10 questions each with explanations. HYG-100's final quiz has 10 real HACCP questions.
- [ ] One `CertificateTemplate` "Attestation de formation" and one "Attestation de participation".

### Trainers (12)

- [ ] 7 internal (employees, linked `employeeId`): 4 at HM, 3 at SS. 5 external (freelance), 2 of them working on both sites.
- [ ] Availability patterns plus unavailability periods (e.g. Mehdi unavailable 18–22/01).
- [ ] Hourly rates are set for externals only (sensitive).

### Rooms (10)

- [ ] HM: Salle A (20), Salle B (16), Cuisine pédagogique (12), Restaurant d'application (30), Salle informatique (14)
- [ ] SS: Salle 1 (24), Salle 2 (18), Laboratoire de langues (16), Salle informatique (12)
- [ ] Virtual: "Classe virtuelle" (capacity 50, both sites)

### Learners & companies

- [ ] 220 learners: HM 125, SS 95. Kind: 55% individual, 30% B2B, 15% initial (SS only).
- [ ] Before any client demo, check every name against real Tunisian businesses and rename any collision.
- [ ] 8 companies (fictitious): Hôtel Jasmin Bleu (Hammamet), Résidence Les Orangers, Hôtel Dar El Bahr, Résidence Horizon Bay (Sousse), Centre de santé Les Pins (non-hospitality example), Groupe Medina Events, Café-Resto Le Port, Agence Kantaoui Voyages. Each has 1–3 contacts.
- [ ] 12 B2B requests covering every status: 2 new, 2 qualifying, 2 proposal_sent, 1 accepted, 2 scheduled/in_delivery, 2 delivered/closed, 1 lost (reason "budget").

### Sessions (≈ 42) & slots (≈ 520)

| Status | Count | Notes |
|--------|-------|-------|
| completed/closed | 18 | Oct–Dec 2026, full attendance + evaluations + certificates |
| ongoing | 9 | Span 15/01/2027; today has **6 slots** across both sites |
| open (enrolling) | 8 | Feb–Mar 2027 |
| full (waitlist) | 2 | 3–4 learners waitlisted each |
| planned / draft | 3 | Not yet open |
| cancelled | 2 | One for low enrolment (`minParticipants`), one for trainer unavailability |

- [ ] 5 intra-company B2B sessions linked to B2B requests and companies.
- [ ] Slots: 2–4 per week per session, 3–4h each (kitchen 6h). Virtual slots carry an `onlineUrl`.
- [ ] **Deliberate conflicts** (detector must flag them) `[FORM-03]`:
  - [ ] C1: Mehdi (P8) double-booked on 20/01/2027 14:00 at HM and 15:00 at SS (trainer conflict plus travel time).
  - [ ] C2: Salle B HM double-booked on 22/01/2027 morning (room conflict).
  - [ ] C3: A slot scheduled on a trainer's declared unavailability (Mehdi 18–22/01).
  - [ ] C4: A slot over room capacity (session capacity 20 in Salle B capacity 16) → warning.
- [ ] Today's slots (15/01) for the demo:
  - [ ] HM 09:00–12:00 HOT-101 group B, Yosra (P7), Restaurant d'application, 14 learners; **attendance not yet taken** → trainer demo.
  - [ ] HM 09:00–13:00 CUI-101, Cuisine pédagogique, in progress.
  - [ ] SS 10:00–12:00 LNG-110, Laboratoire de langues; Salma (P11) enrolled.
  - [ ] SS 14:00–17:00 BUR-100 virtual.
  - [ ] HM 14:00–17:00 HYG-100 intra Hôtel Jasmin Bleu.
  - [ ] SS 14:00–16:00 SOF-100.

### Enrollments, attendance, progress

- [ ] ≈ 600 enrollments; fill rates spread from 35% (one session triggers a low-fill alert) to 100%.
- [ ] Attendance on done slots: present 86%, late 5%, excused 4%, absent 5%. **3 learners** have attendance below 70% (risk of no certificate → insight).
- [ ] LMS progress: completed sessions at 90–100%. Ongoing sessions spread from 10% to 80%. Rami (P10): HYG-100 at 62% with the final quiz pending; HOT-101 completed with a certificate.
- [ ] Quiz attempts: about 1.3 attempts on average, 12% fail on the first attempt.
- [ ] Evaluations: 70% response rate on completed sessions, average 4.2/5. One session averages 3.1 → insight.
- [ ] Certificates: issued for completed enrollments meeting `minAttendancePct` (80) and `passingScore`. The rest are `failed` or pending.

## 6. Steering data

- [ ] KPI definitions: the full catalog from 08-dashboards-kpi.md §1.
- [ ] Monthly targets per site for Oct 2026–Mar 2027: fill rate 75%, absence rate ≤ 4%, sessions delivered per month, learners trained per month, satisfaction ≥ 4.0.
- [ ] Indicative costs: payroll indicative cost from the variable lines plus external trainer hours × rate. Labelled "coût indicatif — non comptable" `[PIL-04]`.
- [ ] (opt, finance flag) Budget lines per site/month and 40 expenses. Off by default.

## 7. Seeded history (audit + notifications)

- [ ] About 400 audit entries reflecting seeded actions: approvals, corrections with reasons, session closures, exports, 2 `access.denied` events (a P3 attempt on SS data), and the Nabeul deactivation.
- [ ] Notifications per persona: 3–8 each, a mix of read and unread, all linking to real records (e.g. P5: "4 demandes de congé en attente", P7: "Séance 09:00 — présence à saisir").

## 8. Scripted demo scenarios backed by the data

| ID | Scenario | Data hooks |
|----|----------|-----------|
| S1 | Multi-site isolation `[REC-01]` | P3 vs P4 vs P2; SS-only records; denied deep link |
| S2 | Absence → payroll variables `[REC-02]` | Ines (P9) submits leave 25–26/01 → P4 approves → P5 approves → Jan variables update |
| S3 | Full training flow `[REC-03]` | P6 creates a SOF-100 session at SS → creates a new walk-in learner and enrols Salma → assigns Mehdi → P8 marks attendance → session report |
| S4 | Consolidated totals `[REC-04]` | Dashboard HM + SS = global, with SS 12/01 gap flagged |
| S5 | Access denied + restore + trace `[REC-05]` | P9 opens `/hr/payroll` → denied (logged); export/import JSON backup → restore; audit view |
| S6 | Trainer day | P7: today → QR attendance → close slot → upload material |
| S7 | Learner journey | P10: continue HYG-100 → video/article → final quiz → certificate |
| S8 | B2B pipeline | P6: request "Hôtel Jasmin Bleu" → proposal → accepted → create intra session |
| S9 | Conflict resolution | P6 opens planning → C1/C2 flagged → reschedule |
| S10 | Assistant | P2 asks "Quels écarts ce mois-ci ?" → insights with links |

## DoD — Demo data

- [ ] `buildSeed()` is deterministic: two runs give a deep-equal result (unit test).
- [ ] `seed:check` passes: schema validity, FK integrity, counts within ±5% of the targets above, store size under 3 MB.
- [ ] Every scenario S1–S10 is runnable from a fresh reset without manual data preparation.
