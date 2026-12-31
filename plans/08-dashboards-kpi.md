# 08 — PIL: KPIs, dashboards, reports, exports

CDCF refs: `PIL-01..04`, `ORG-03`, §7 (indicators), workflow **C**, `REC-04`.

## 1. KPI catalog (seeded `KpiDefinition`s; formulas in `domain/rules/kpi.ts`)

Each KPI card and report column shows: **label, value, period, source, last update, completeness, comparison (target / previous period), and a link to its definition** `[PIL-03]`.

| Key | Label (FR) | Formula | Unit | Aggregation across sites | Source |
|-----|-----------|---------|------|--------------------------|--------|
| `hr.headcount` | Effectif actif | count(employees active at period end) | count | sum | Employee |
| `hr.absence_rate` | Taux d'absence | absent hours / expected hours | % | Σnum / Σden | TimeEntry, LeaveRequest |
| `hr.presence_rate` | Taux de présence | worked expected hours / expected hours | % | Σnum / Σden | TimeEntry |
| `hr.leave_days` | Jours de congé pris | Σ approved leave days in period | days | sum | LeaveRequest |
| `hr.overtime_hours` | Heures supplémentaires | Σ overtime hours | hours | sum | TimeEntry |
| `hr.open_anomalies` | Anomalies de pointage ouvertes | count(open anomalies) | count | sum | TimeEntry |
| `hr.payroll_cost_validated` | Coût de paie validé (indicatif) | Σ indicative cost of lines in periods ≥ hr_validated | TND | sum | PayrollVariableLine |
| `trn.sessions_planned` | Sessions prévues | count(sessions with a slot in period, not cancelled) | count | sum | Session |
| `trn.sessions_delivered` | Sessions réalisées | count(sessions completed/closed in period) | count | sum | Session |
| `trn.fill_rate` | Taux de remplissage | validated enrolments / capacity (sessions starting in period) | % | Σnum / Σden | Enrollment, Session |
| `trn.attendance_rate` | Taux d'assiduité | (present+late) / (attendance records on done slots) | % | Σnum / Σden | Attendance |
| `trn.completion_rate` | Taux de réussite | completed / (completed+failed) | % | Σnum / Σden | Enrollment |
| `trn.learners_trained` | Apprenants formés | distinct learners with completed enrolment in period | count | distinct union | Enrollment |
| `trn.training_hours` | Heures de formation dispensées | Σ duration of done slots | hours | sum | SessionSlot |
| `trn.cancellations` | Annulations | sessions cancelled + slots cancelled | count | sum | Session, SessionSlot |
| `trn.b2b_sessions` | Formations B2B | sessions linked to a company | count | sum | Session |
| `trn.b2b_pipeline` | Pipeline B2B | open requests by status / estimated amount | count/TND | sum | B2BRequest |
| `trn.satisfaction` | Satisfaction | mean overall rating (responses) | /5 | Σratings / Σresponses | Evaluation |
| `trn.lms_progress` | Progression moyenne LMS | mean progressPct of in-progress enrolments | % | weighted by enrolments | LessonProgress |
| `trn.trainer_cost` | Coût formateurs externes (indicatif) | Σ external slot hours × rate | TND | sum | SessionSlot, Trainer |
| `fin.*` (flag) | Budget / réalisé, recettes, dépenses, créances | — | TND | sum | (later) |

- [ ] Each definition has `ownerRole`, `frequency`, `thresholds` (warn/crit plus direction), and `missingDataRule` `[§7]`.
- [ ] `computeKpi(key, scope, period, data) → { value | null, numerator?, denominator?, completeness, missingReasons, sourceRefs }`: a pure function with unit tests per KPI.
- [ ] **Completeness rule**: when an expected daily import is missing (e.g. SS 12/01), completeness = covered days / expected days, and the value is computed on the available data and flagged. Missing data never silently becomes zero.
- [ ] Ratio KPIs are aggregated as Σnumerator / Σdenominator, never as averages of averages (unit test) `[REC-04]`.

## 2. Executive dashboard `/dashboard/executive/` `[PIL-01]`

Mobile layout is a vertical scroll of sections; desktop is a 12-column grid.

- [ ] Scope bar: period (default "ce mois"), site (default "Tous"), activity.
- [ ] **Synthèse** row: KPI cards (headcount, absence rate, sessions delivered, fill rate, attendance rate, learners trained, satisfaction, indicative cost). Each card shows the value, delta vs previous period, a target status dot, a sparkline, and an incomplete-data icon.
- [ ] **Comparaison des sites**: a table and bar chart per KPI per site, with a "Total" row computed by the rules in §1. Tapping a site drills into its site dashboard.
- [ ] **Tendances**: 6-month line charts (fill rate, attendance, absence rate) per site.
- [ ] **Alertes**: threshold breaches and assistant insights (top 5) with links.
- [ ] **Activité B2B**: pipeline funnel by status.
- [ ] **Détail autorisé**: every chart or card drills into a filtered list. A drill-down is only allowed within the user's permissions `[PIL-01]`.

## 3. Site dashboard `/dashboard/site/?id=` `[PIL-02]`

- [ ] Today strip: slots today (with attendance status), employees present / expected, pending approvals.
- [ ] Ongoing activities: ongoing sessions with progress and attendance.
- [ ] Enrolments: open sessions with fill gauges; sessions under the minimum.
- [ ] Presence: today and this month (HR).
- [ ] Charges & écarts: indicative cost vs the previous period, and against the target where one exists.
- [ ] **Comparaison aux objectifs**: each KPI vs its monthly `Target` and vs the previous period (delta and arrow).
- [ ] Site managers land here by default.

## 4. Role dashboards

- [ ] HR dashboard → 07 §E.
- [ ] Training dashboard `/dashboard/training/`: training KPIs plus a conflicts count, sessions at risk (low fill, low attendance), and trainer load heatmap.
- [ ] Trainer "Mon activité" and learner "Ma progression" are personal dashboards (06).

## 5. Reports `/reports/` `[PIL-03] [FORM-05]`

- [ ] Report catalog (cards): Rapport mensuel site, Rapport formation (par session / formateur / activité), Rapport RH mensuel, Pipeline B2B, Rapport de session, État des variables de paie (HR).
- [ ] Each report has a filter sheet, preview, print (print CSS, A4), and CSV export.
- [ ] Report footer: generated at (demo clock), generated by, scope (sites), filters, data completeness notes, KPI definitions used.

## 6. Exports `[PIL-03]`

- [ ] `export.csv` goes through `repositories/*.export(user, filters)`, which **reuses the same scoped query** as the list. There is no separate unscoped path.
- [ ] CSV: `;` separator, UTF-8 BOM, headers and enum values in the exporter's language (FR/EN/AR), dates `dd/MM/yyyy`, locale-aware decimals (14 §6).
- [ ] A confirmation sheet shows the row count, sites included, and any sensitive columns (excluded unless the user has the permission).
- [ ] Every export writes an audit entry (`export.csv`) and an `ExportJob`.
- [ ] Web: Blob download. Capacitor: Filesystem write plus Share sheet (platform adapter).
- [ ] Playwright check: P3 exports sessions and the file contains no SS row `[REC-01]`.

## 7. Finance lot (feature flag `finance`, off by default) `[PIL-04]`

- [ ] (later) Budget vs committed vs paid vs recorded revenue, per site/month. Official accounting and bank reconciliation stay outside the app.
- [ ] MVP: with the flag on, a read-only demo page shows seeded budget lines and expenses with a "Démo — non comptable" banner. With the flag off, finance menu items don't render.

## DoD — PIL

- [ ] REC-04: on the seed, the executive dashboard for Jan 2027 shows global = HM ⊕ SS for every KPI (Playwright reads both and compares). The SS 12/01 gap is visible on the global card and the SS card.
- [ ] All KPI functions are unit-tested on fixed fixtures (including empty and missing data).
- [ ] Every KPI card shows period, source, last update, and completeness.
