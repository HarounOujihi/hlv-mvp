# 13 — Roadmap: milestones, order, demo script

The milestones are ordered by dependency, and each ends in a demoable state. Phases from the CDCF (§9) map as follows: this MVP is a **pre-sales/diagnostic demo** that also serves as a clickable spec for Phase 1 (workshops, maquettes, critères de recette).

```mermaid
flowchart TD
  M0[M0 Foundation] --> M1[M1 Data model + seed]
  M1 --> M2[M2 Shell, auth, RBAC, audit]
  M2 --> M3[M3 ORG multi-site]
  M2 --> M4[M4 Training back-office + planning]
  M4 --> M5[M5 LMS learner + trainer portals]
  M3 --> M6[M6 RH: personnel, pointage, congés, paie]
  M4 --> M7[M7 Dashboards, reports, exports]
  M6 --> M7
  M7 --> M8[M8 Assistant IA]
  M5 --> M9[M9 Acceptance + polish]
  M8 --> M9
  M9 --> M10[M10 Capacitor packaging]
```

## M0 — Foundation → [01](01-foundation.md)
- [ ] Next.js project, static export config, Tailwind, shadcn/ui, lint/format, scripts
- [ ] Folder structure and layering rules
- [ ] `clock.ts`, `csv.ts`, `rng.ts`, `ids.ts`
- [ ] i18n foundation ([14](14-i18n-rtl.md) §1–2, §4–5): `use-intl` provider, `fr/en/ar` message files, typed keys, pre-paint `lang`/`dir`, Latin + Arabic fonts, logical-properties lint, `i18n:check`
- [ ] Platform adapter interfaces with web implementations (storage, files, scanner stub, haptics no-op)
- **Exit**: `pnpm build` produces `out/`; deep link with `?id=` survives a hard reload on `serve out`.

## M1 — Data model + seed → [02](02-data-model.md), [03](03-demo-data.md)
- [ ] All zod schemas + status machines + unit tests
- [ ] Seed generators (org → HR → training/LMS → steering → history)
- [ ] Zustand root store, persist, `seedVersion`, reset
- [ ] `seed:check` script (schemas, FK integrity, counts, size)
- **Exit**: deterministic seed under 3 MB; integrity and determinism tests pass.

## M2 — Shell, auth, RBAC, audit → [04](04-auth-rbac-audit.md), [10](10-ui-mobile-design.md)
- [ ] AppShell (mobile bottom nav + desktop sidebar), safe areas, RTL mirroring, language switcher, hydration splash (light theme only)
- [ ] Login form with the 17 test accounts (04 §1a), "Comptes de test" panel, role/site switchers, demo badge
- [ ] Route access map + `RouteGuard`, "Mes accès" page, "Matrice des accès" page
- [ ] `can()` / `scopeFilter()` + repository base class with audit append
- [ ] Forbidden page, audit page, notifications centre
- [ ] Shared components: DataList, FilterSheet, ScopeBar, StatusBadge, KpiCard, ConfirmSheet with reason, Stepper
- **Exit**: every persona logs in to its role home with the correct nav; the permission matrix tests pass.

## M3 — ORG → [05](05-org-multisite.md)
- [ ] Sites list/detail/create/edit/deactivate/reactivate; departments; rooms
- [ ] Users and role assignment editor with scope preview
- [ ] Settings (leave types, circuits, schedules, holidays, categories, KPI defs, flags, demo tools, backup/restore)
- **Exit**: REC-01 steps 1–2 and 5–6 work manually.

## M4 — Training back-office + planning → [06](06-lms-training.md) §A–D1, F, G
- [ ] Catalog + course detail + content builder (all lesson types, quiz builder)
- [ ] Session list/detail/stepper, enrolments, waitlist, quick-create learner
- [ ] Conflict engine + conflicts panel + planning day/week views
- [ ] Trainers back-office, learners back-office, B2B pipeline, companies
- [ ] Session report (print + CSV)
- **Exit**: a session can be created and staffed without conflicts; C1–C4 are flagged.

## M5 — LMS portals → [06](06-lms-training.md) §D2, E
- [ ] Trainer portal: today, slot screen (start, roll call, QR/code, lessons covered, close), my sessions, availability, activity
- [ ] Learner portal: home, my courses, course player, lesson viewers (video resume, PDF, article, quiz), planning, check-in, evaluation, certificates
- [ ] Completion rules + session close + certificate issue/print
- **Exit**: REC-03 passes manually on a phone viewport.

## M6 — RH → [07](07-hr-payroll.md)
- [ ] Employees list/detail/create/transfer/exit; contracts; documents
- [ ] Time day/week view, anomaly engine, corrections, manual entry, CSV import
- [ ] Leave self-service, approval inbox, calendar, balances
- [ ] Payroll periods, recompute, transitions, post-validation corrections, état de contrôle
- [ ] HR dashboard
- **Exit**: REC-02 passes manually.

## M7 — Dashboards, reports, exports → [08](08-dashboards-kpi.md)
- [ ] KPI engine + unit and property tests
- [ ] Executive, site, and training dashboards
- [ ] Reports catalog + print + CSV exports with audit
- [ ] (flag) Finance demo page
- **Exit**: REC-04 passes manually.

## M7b — Communication → [15](15-communication.md)
- [ ] Announcement + audience model, publish permission, routes
- [ ] Timeline feed, compose with live audience preview, read/ack/reactions, author stats
- [ ] NotificationCenter (toasts + system notifications), scheduler (scheduled posts, slot reminders, stale approvals), simulator page, `window.hlvDemo` console script
- **Exit**: plans/15 DoD passes.

## M8 — Assistant → [09](09-ai-assistant.md)
- [ ] Insight rules + templates + wording test
- [ ] Assistant chat UI with intents and source chips; monthly synthesis cards on dashboards
- **Exit**: the IA DoD passes.

## M9 — Acceptance + polish → [12](12-acceptance-qa.md)
- [ ] Playwright specs REC-01..05 + S6–S10 (mobile + desktop projects)
- [ ] Responsive screenshot pass at 360/768/1280 in FR, plus 360 px in AR (RTL) and EN; Lighthouse targets
- [ ] Translation review: FR copy, EN proofread, **AR reviewed by a native speaker** (MSA, Tunisian terminology for HR and training); empty states, error states
- [ ] Seed translations complete ([14](14-i18n-rtl.md) §7)
- [ ] README: run, personas, demo script, known limitations
- **Exit**: all e2e and unit tests green; manual QA checklist done.

## M10 — Capacitor → [11](11-capacitor.md)
- [ ] Capacitor init, Android + iOS projects, native adapters, icons/splash
- [ ] Native smoke checklist
- **Exit**: Android APK passes the smoke list; iOS simulator passes.

## Client demo script (≈ 20 min)

1. **Vision** (1 min): one platform, multiple sites. Show the persona picker.
2. **Direction** (P2, 4 min): executive dashboard → compare HM/SS → incomplete-data flag → drill down → assistant "Quels écarts ce mois-ci ?"
3. **Multi-site isolation** (P3, 2 min): HM-only view → denied deep link to SS → audit trace.
4. **Formation** (P6, 4 min): planning with conflicts → resolve → B2B request → create intra session.
5. **Formateur on phone, in Arabic** (P7, 3 min): today → start slot → QR attendance (trainer and learner in two tabs of the same browser, or a persona switch) → close.
6. **Apprenant on phone, in Arabic** (P10, 3 min): continue lesson → quiz → certificate printed bilingual FR/AR. Switch the language live to FR, then EN.
7. **RH** (P9 → P4 → P5, 3 min): leave request → approvals → payroll variables with source link → post-validation correction.
8. **Admin** (P1, 1 min): add a new site with no code change → it appears everywhere.
9. **Close** (1 min): known limitations, next steps (diagnostic, V0.1, quote).

## Open questions to bring to the diagnostic (feed V0.1)

- [ ] Real catalog, activities per site, and the actual site list (confirm Hammamet/Sousse, others planned)
- [ ] Number of users per role; is the learner portal in scope for V1, and for B2B clients too?
- [ ] Time clock hardware/export format; payroll software in use; leave rules and the collective agreement
- [ ] Certificate templates and institutional requirements (exams, accreditations, funding bodies)
- [ ] KPI definitions, targets, and owners
- [ ] Hosting constraints, data protection obligations, AI usage and privacy rules
- [ ] Brand kit; who validates the Arabic and English terminology (HR, payroll, training vocabulary)
- [ ] Native app distribution (stores vs MDM), devices used by trainers on the floor
