# 07 — RH: personnel, time clocking, leave, payroll preparation

CDCF refs: `RH-01..05`, workflow **A**, `REC-02`.

Guardrails from the CDCF, which apply everywhere in this module:
- No payslip or tax/social declaration is produced or validated automatically `[RH-04]`.
- No automatic recommendation of a sanction or dismissal. HR evaluation and decisions stay human `[RH-05]`.
- Rules (hours, accrual, overtime) are **configurable placeholders** labelled "règle à confirmer" (D-08).

```mermaid
flowchart LR
  P[Pointage badge/manuel/import] --> E[Contrôle des écarts — site] --> V[Validation absences/heures — RH]
  V --> M[Consolidation mensuelle] --> S[État des variables] --> C[Contrôle paie/compta] --> A[Validation & archivage]
  A -. correction motivée, horodatée, historisée .-> S
```

## A. Employee records `[RH-01]`

- [ ] `/hr/employees/`: list (avatar, name, matricule, position, department, site, contract type badge, status). Filters: site, department, contract type, status, contract ending soon. Search by name or matricule.
- [ ] `/hr/employees/view/?id=` tabs:
  - [ ] **Identité**: personal info (sensitive fields masked per permission), emergency contact.
  - [ ] **Affectation**: site, department, position, manager, work schedule, transfer history.
  - [ ] **Contrats**: current plus previous contracts (type, dates, hours, salary — sensitive), trial end, renewal alert. Actions: new contract, end contract.
  - [ ] **Présence**: monthly calendar heatmap (ok / anomaly / leave / absent / holiday). Tap a day to see the clock times and corrections.
  - [ ] **Congés**: balances per type, requests history.
  - [ ] **Paie**: payroll variable lines per month (read for HR; the employee sees their own lines without amounts — opt).
  - [ ] **Documents**: list with category (contrat, CIN, diplôme, certificat médical…); add uses the asset picker. Access limited by permission.
  - [ ] **Historique**: audit.
- [ ] Create employee (HR): stepper (Identité → Affectation → Contrat → Documents). Generated matricule `{SITE}-{YYYY}-{seq}`. Duplicate check on CIN or phone.
- [ ] Transfer an employee to another site/department (effective date; history kept; audit).
- [ ] Exit (fin de contrat / départ): end date and reason. The employee stays in history and is removed from active lists.
- [ ] Alerts: CDD ending within 30 days, trial period ending, missing mandatory document.

## B. Time clocking `[RH-02]`

- [ ] `/hr/time/`: day view per site (default today). Rows show employee, expected time, clock in/out, worked time, and a status chip. Quick filters: Anomalies, Absents, Retards, Heures sup. A week view shows employees × days.
- [ ] Clear distinction in the UI and the data: **présence attendue** (schedule), **présence constatée** (clock events), **absence justifiée** (approved leave/holiday) `[RH-02]`.
- [ ] **Anomaly detection** (`domain/rules/time.ts`, pure, unit-tested): `missing_in`, `missing_out`, `late` (> grace), `early_leave`, `overtime` (> expected + 15 min, placeholder), `unexpected_presence` (on leave or a holiday), `absent_unjustified` (expected, no clock, no leave).
- [ ] `/hr/time/anomalies/`: worklist of open anomalies in scope, grouped by employee. Per row: "Corriger", "Justifier par un congé", "Marquer absence injustifiée".
- [ ] **Correction flow**:
  - [ ] Site manager or HR proposes the corrected times. A **reason is mandatory**; an optional document can be attached.
  - [ ] If the corrector is not HR, the correction is `pending` until HR approves (or the configured approver).
  - [ ] Approval applies it, keeps the `before` and `after` values in `corrections[]`, and writes an audit entry.
  - [ ] Corrections to an entry inside a period at `hr_validated` or later require reopening or a post-validation correction (§D).
- [ ] **Manual entry**: add a missing entry for an employee/day (source `manual`), requiring a reason.
- [ ] **Import** (`/hr/time/import/`): paste or select a CSV (`matricule;date;heure_entree;heure_sortie`). Preview with row validation (unknown matricule, bad format, duplicates, out-of-scope site) → accept valid rows → `TimeImportBatch` record → audit. Template CSV download.
- [ ] Employee self-view (`/me/time/`): own entries this month plus a "Signaler une erreur" action that creates a correction request.
- [ ] (opt) Self clock-in button for employees (geolocation/QR are deferred to Capacitor). Marked as demo only, since a badge reader is the expected source.

## C. Leave & absences `[RH-03]`

- [ ] `/me/leave/` (all employees): balances cards per type; "Nouvelle demande" sheet (type, dates, half-days, reason, document if `requiresDocument`). The working-days count is shown live (excluding weekends and holidays), along with the remaining balance after the request. Overlap with an existing request is blocked.
- [ ] `/hr/leave/`: approval inbox for the current approver (filter: my step / all in scope), calendar view (who is absent per day per department), and history.
- [ ] Request detail: timeline of approval steps (from the configured `ApprovalCircuit`; default site_manager → hr_manager), approve/reject with a comment (mandatory on reject), team overlap warning ("2 autres absents dans le service ces jours-là").
- [ ] Cancel: the requester can cancel before final approval; after approval, only HR can, with a reason (audit), and the balance is restored.
- [ ] Balance engine (`domain/rules/leave.ts`): accrual placeholder (configurable days/month), taken = approved days, pending = submitted days, carry-over rule placeholder. Unit-tested.
- [ ] Approved leave automatically marks the matching time-entry days `justified`.
- [ ] Rules and collective agreements are shown as "à confirmer" in settings `[RH-03]`.

## D. Monthly payroll variables `[RH-04]`

- [ ] `/hr/payroll/`: periods list per site and month with status chips and progress (lines checked / total, open anomalies).
- [ ] `/hr/payroll/period/?id=`:
  - [ ] Header: site, month, status stepper (open → site_checked → hr_validated → sent_to_payroll → archived), blocking issues.
  - [ ] **Lines table** (cards on mobile): employee, expected hours, worked hours, overtime, justified/unjustified absence days, paid leave, sick days, unpaid leave, training days, bonuses, deductions, indicative cost (sensitive), anomalies, status.
  - [ ] Line detail sheet: computation breakdown with links to the source time entries and leave requests ("d'où vient ce chiffre ?").
  - [ ] Manual variable items: add a bonus or deduction with label and amount; a reason is required after `site_checked`.
  - [ ] **Recompute** (`domain/rules/payroll.ts`): rebuilds lines from time entries plus approved leave plus holidays, and stores `ruleVersion` and `computedAt`. It is only allowed in `open`/`site_checked`.
  - [ ] Transitions:
    - [ ] `open → site_checked` (site manager): blocked while open anomalies exist for that site/month (the list is shown).
    - [ ] `site_checked → hr_validated` (HR): locks the lines.
    - [ ] `hr_validated → sent_to_payroll` (HR): generates the **état de contrôle** export (CSV plus printable). Label: "Document préparatoire — ne constitue pas un bulletin de paie".
    - [ ] `sent_to_payroll → archived` (HR).
    - [ ] Reopen (one step back) requires a reason and is audited.
  - [ ] **Post-validation correction**: on a locked line, "Corriger" creates a `Correction` (field, before, after, reason, by, at) that needs HR approval. It is shown as an amended line with a diff badge. Nothing is ever edited silently `[workflow A: correction motivée, horodatée, historisée]`.
- [ ] **REC-02 trace**: on a validated absence, the period line shows the updated days with a link to the leave request, and the history shows the approval chain plus any correction.

## E. HR dashboard `[RH-05]`

- [ ] `/dashboard/hr/` (HR and site managers for their own site):
  - [ ] KPI cards: active headcount, absence rate (absent hours / expected hours), presence rate, open anomalies, pending leave requests, overtime hours, indicative payroll cost (validated periods only).
  - [ ] Charts: absence rate per month per site (line), absences by type (stacked bar), headcount by department (bar), overtime trend.
  - [ ] Lists: contracts ending soon, employees with negative balance risk, top anomaly sources (as **data quality** items, not as people ranking).
  - [ ] Every number links to the filtered source list and shows period, source, last update, and completeness `[PIL-03]`.
  - [ ] Banner: "Les indicateurs ne doivent pas être utilisés isolément pour évaluer une personne." `[§7]`

## DoD — RH

- [ ] REC-02 passes: Ines submits leave for 25–26/01 → P4 approves → P5 approves → the Jan SS period recomputes, the line shows 2 paid-leave days linked to the request → P5 validates the period → a post-validation correction with a reason shows in history.
- [ ] Unit tests: anomaly detection, worked minutes, working-days count with holidays, balance, payroll line computation, transition guards.
- [ ] P9 (employee) cannot open `/hr/*` (denied and logged); they can access `/me/leave/` and `/me/time/`.
