# 12 — Acceptance scenarios, tests, QA

CDCF §8 (REC-01..05). Each scenario is (1) a manual demo script, (2) a Playwright spec at a **mobile viewport** (Pixel 7) plus one desktop run, and (3) backed by unit tests of the underlying rules. Every spec starts with "Réinitialiser la démo" (seed state).

## REC-01 — Site isolation

Script:
1. [ ] Log in as P1 (admin) → create site "HLV Monastir (test)" (code MN) → create user "Test Monastir" with `site_manager` scope MN.
2. [ ] Log in as P3 (HM manager): sessions, employees, learners, dashboards, and exports contain **only HM** rows. The site switcher shows only HM.
3. [ ] P3 opens a deep link to an SS session `/training/session/?id=ses_ss_…` → "Accès refusé"; an `access.denied` audit entry exists.
4. [ ] P3 exports sessions CSV → the file contains 0 SS rows.
5. [ ] Log in as the new Monastir user → empty states everywhere, no HM/SS data.
6. [ ] Log in as P2 (executive) → sees HM, SS, MN (MN with "aucune donnée") and consolidated totals.

Automated:
- [ ] `e2e/rec01-isolation.spec.ts` covering steps 2–6 (CSV content parsed in the test).
- [ ] Unit: permission matrix test (04 §2).

## REC-02 — Absence → payroll variables with history

Script:
1. [ ] P9 (Ines, SS) → `/me/leave/` → new CP request 25–26/01/2027 → shows 2 working days and the remaining balance.
2. [ ] P4 (SS manager) → Validations → approves (step 1).
3. [ ] P5 (HR) → approves (step 2). Ines gets a notification.
4. [ ] P5 → `/hr/payroll/` → SS Jan 2027 → Recompute → Ines's line: `paidLeaveDays = 2` with a source link to the request; her time entries for 25–26/01 are marked justified.
5. [ ] P4 → resolves the remaining SS anomalies → `site_checked`. P5 → `hr_validated`.
6. [ ] P5 → corrects Ines's line after validation (e.g. +1 h overtime, reason "oubli de pointage 20/01") → the correction appears with before/after/reason/by/at; the audit has the full chain.

Automated:
- [ ] `e2e/rec02-leave-payroll.spec.ts`
- [ ] Unit: working-days count (with the 14/01 holiday), balance, payroll line computation, period transition guards, correction lock.

## REC-03 — Training session end to end

Script:
1. [ ] P6 → New session: SOF-100 at SS, Salle 2, capacity 12, 3 slots on 26, 27, 28/01 14:00–17:00, trainer Mehdi (P8). The conflict check passes (outside his 18–22/01 unavailability).
2. [ ] Open enrolments → enrol Salma (P11) and quick-create a new learner "Test Apprenant" → validate both.
3. [ ] Set the demo date to 26/01/2027 14:05 (settings) → P8 → `/teach/` → slot card → Démarrer → roll call: Salma present, Test absent → Clôturer.
4. [ ] P11 → `/learn/` → SOF-100 → completes the lessons + quiz (passing).
5. [ ] Advance the date to after the last slot; P8 records the remaining slots → P6 → Close session → Salma `completed` + certificate issued; Test `failed` (attendance).
6. [ ] P6 → Session → Rapport → printable report shows the funnel, attendance, scores, and certificates.

Automated:
- [ ] `e2e/rec03-training-flow.spec.ts`
- [ ] Unit: conflict engine rules, completion/certificate rules, status machines.

## REC-04 — Dashboard consolidation

Script:
1. [ ] P2 → Executive dashboard, period January 2027, site = Tous.
2. [ ] For each KPI: compare the HM, SS, and Total columns. Counts and sums add up; ratios equal Σnum/Σden (shown in the info popover).
3. [ ] The SS card and the global card show "Données incomplètes — import du 12/01 manquant".
4. [ ] Filters and dates are printed on the report footer.

Automated:
- [ ] `e2e/rec04-consolidation.spec.ts` (reads `data-testid` values per site and the total).
- [ ] Unit: KPI aggregation property test (random site splits → global equals the combination of the parts).

## REC-05 — Access denied, backup restore, traceability

Script:
1. [ ] P9 opens `/hr/payroll/` → forbidden page; audit entry `access.denied`.
2. [ ] P1 → Settings → Sauvegarde → export JSON.
3. [ ] P1 makes a sensitive change (deactivate a department with a reason) → visible in the audit with the diff.
4. [ ] P1 → import the backup → confirm summary → state restored (the department is active again); the restore itself is audited.
5. [ ] P1 → `/audit/` → filters show the full trace (actor, time, before/after, reason).

Automated:
- [ ] `e2e/rec05-access-backup-audit.spec.ts` (Playwright download + upload of the backup file).

## ACC — Access per role and account (04 §1a, route access map)

- [ ] `e2e/access-matrix.spec.ts`: every account A1–A17 logs in through the form → every route in the map → allowed or forbidden exactly as the map says; A16 login refused; wrong password refused.
- [ ] `e2e/scope-variants.spec.ts`: A5 vs A6 (same HR role, different scope) and A7 vs A8 (same training role, different scope) see different row counts on the same lists; A1 sees no employee file until A17's delegated HR access is used.
- [ ] Manual: log in as each account from the "Comptes de test" panel, open `/me/access/`, and compare it with the 04 §1a "What to test" column.

## COM — Announcements & notifications (plans/15)

- [ ] `e2e/news.spec.ts`: A1 posts an HM-only announcement in tab A → A3 in tab B gets a toast and sees it in `/news/`; A4 does not; the author's read counter updates after A3 opens it.
- [ ] Unit: `audience.test.ts` (recipient resolution, publisher scope, scheduler idempotence).

## Additional demo scenarios (S6–S10 from 03 §8)

- [ ] `e2e/s06-trainer-day.spec.ts`: QR/code attendance flow with **two pages in one browser context** (trainer + learner; shared localStorage, cross-tab sync); the trainer's live counter increments after the learner enters the code
- [ ] `e2e/s07-learner-journey.spec.ts`: video resume, quiz, certificate
- [ ] `e2e/s08-b2b.spec.ts`: request → intra session
- [ ] `e2e/s09-conflicts.spec.ts`: C1–C4 visible, resolve C2 by rescheduling
- [ ] `e2e/s10-assistant.spec.ts`: insights with source links; scoped for P3

## Unit test inventory (Vitest, `tests/unit/`)

- [ ] `seed.determinism.test.ts`, `seed.integrity.test.ts`
- [ ] `permissions.matrix.test.ts`
- [ ] `status.*.test.ts` (session, slot, enrolment, leave, payroll, b2b)
- [ ] `conflicts.test.ts`
- [ ] `time.anomalies.test.ts`, `leave.balance.test.ts`, `workingdays.test.ts`
- [ ] `payroll.variables.test.ts`
- [ ] `completion.certificate.test.ts`
- [ ] `kpi.*.test.ts` + `kpi.consolidation.property.test.ts`
- [ ] `insights.rules.test.ts`, `insights.wording.test.ts`
- [ ] `csv.test.ts` (BOM, separator, escaping, locale decimals, Arabic headers)
- [ ] `attendanceCode.test.ts` (same window → same code; previous window accepted; older window rejected; different slot → different code; no ambiguous characters)
- [ ] `i18n.parity.test.ts`, `localize.test.ts`, `format.test.ts`, `plural.ar.test.ts` (14 §8)

## Manual QA checklist (before each client demo)

- [ ] Fresh reset → every persona logs in and lands on the right home.
- [ ] 360 px phone: no horizontal scroll on any visited page; bottom nav is not covered.
- [ ] Language switch FR → EN → AR on the key screens: no untranslated keys, RTL layout correct, Arabic font loaded.
- [ ] Persona tour in Arabic (P3, P7, P10) and English (P8, P11).
- [ ] All seeded notifications open valid records.
- [ ] No console errors; no hydration warnings.
- [ ] `pnpm build` + `npx serve out` works with a hard reload on a detail page.
- [ ] Demo date set back to 15/01/2027 09:30.
- [ ] Known limitations slide ready (README "Known MVP limitations").
