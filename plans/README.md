# HLV MVP — Plan index

Source brief: `CDCF.pdf` (Cahier des charges V0.0, 25/12/2026, HLV × ITgate Group).

Goal: a **demo-ready MVP**: a mobile-first Next.js web app with **no database** and rich, deterministic demo data. It covers the V1 core (ORG, RH, FORM, PIL), adds an **integrated LMS** (courses, lessons, quizzes, learner and trainer portals, training and trainer sessions), and includes a rule-based "AI" assistant. The app must stay packageable with **Capacitor** for iOS/Android.

## How to use these plans

- Every actionable item is a checkbox `- [ ]`. Tick it when it is merged **and** demo-verified.
- Items tagged `[ORG-01]`, `[RH-03]`, `[REC-02]` and so on trace back to CDCF requirement and acceptance IDs.
- `(opt)` marks an item that is optional for the MVP demo. `(later)` marks an item that is explicitly out of the MVP and kept only for traceability.
- Every module plan ends with a **Definition of Done (DoD)**.

## Plan files

| # | File | Scope |
|---|------|-------|
| 01 | [01-foundation.md](01-foundation.md) | Stack, project setup, folder structure, conventions, static-export constraints |
| 02 | [02-data-model.md](02-data-model.md) | All entities, fields, enums, status machines, relations |
| 03 | [03-demo-data.md](03-demo-data.md) | Seed dataset spec: volumes, personas, scenarios, deliberate anomalies |
| 04 | [04-auth-rbac-audit.md](04-auth-rbac-audit.md) | Mock auth, persona switcher, roles × site scope, audit log, notifications |
| 05 | [05-org-multisite.md](05-org-multisite.md) | Sites, departments, users, assignments, global/site views (ORG) |
| 06 | [06-lms-training.md](06-lms-training.md) | Catalog, LMS content, sessions, planning, trainers, learners, B2B (FORM + LMS) |
| 07 | [07-hr-payroll.md](07-hr-payroll.md) | Employees, time clocking, leave, payroll variables (RH) |
| 08 | [08-dashboards-kpi.md](08-dashboards-kpi.md) | KPI catalog, executive/site dashboards, reports, exports (PIL) |
| 09 | [09-ai-assistant.md](09-ai-assistant.md) | Rule-based insights and anomaly detection with source links (IA) |
| 10 | [10-ui-mobile-design.md](10-ui-mobile-design.md) | Design system, mobile-first layouts, navigation per role, page inventory |
| 11 | [11-capacitor.md](11-capacitor.md) | Capacitor readiness and native packaging checklist |
| 12 | [12-acceptance-qa.md](12-acceptance-qa.md) | REC-01..05 demo scripts, test strategy, QA checklist |
| 13 | [13-roadmap.md](13-roadmap.md) | Milestones, dependency order, demo script |
| 14 | [14-i18n-rtl.md](14-i18n-rtl.md) | French / English / Arabic (RTL): library, storage of translated data, RTL rules, translated outputs, tests |
| 15 | [15-communication.md](15-communication.md) | Announcements timeline (targeted news), live notifications, reminders scheduler, notification simulator |

## Decision log (MVP assumptions — confirm with HLV at diagnostic)

| ID | Decision | Rationale | Revisit when |
|----|----------|-----------|--------------|
| D-01 | Next.js App Router with `output: 'export'` (static) | Capacitor serves static files; this rules out API routes, middleware, server actions, and ISR | A backend is introduced |
| D-02 | No DB. Data comes from TS seed generators, is loaded into a Zustand store, and is saved to `localStorage` | Zero infrastructure, offline demo, resettable | The real API exists; repositories are swapped, not the UI |
| D-03 | All data access goes through a **repository layer with scope enforcement** | CDCF requires server-side access control. The same scope logic later moves to the API | Backend phase |
| D-04 | UI in **French (default), English, Arabic (RTL)** from day 1. The locale is stored per user (not in the URL) and switched client-side with `use-intl`. Code, identifiers and comments are in English | Requested by the user; Arabic RTL shapes the layout too much to retrofit later | Never |
| D-05 | Fixed demo clock `DEMO_NOW = 2027-01-15T09:30` (Africa/Tunis) | Keeps past/ongoing/future data consistent whatever the real date | Never in demo; real clock in prod |
| D-06 | Activity domain assumed to be **hospitality-oriented training + transversal skills** (Hammamet and Sousse are tourism hubs; the CDCF mentions restaurant and events) | Makes the demo data plausible | Diagnostic gives the actual catalog |
| D-07 | Two roles beyond the CDCF list: **Formateur** (trainer) and **Apprenant** (learner), plus optional **Contact entreprise** (B2B) | Needed for the LMS portals | Role matrix validated |
| D-08 | Payroll rules (hours, leave accrual, overtime) are **configurable placeholders**, labelled "règle à confirmer" | CDCF RH-03/RH-04: rules and agreements still to be confirmed | Payroll workshop |
| D-09 | AI = **deterministic rule engine + text templates**, no external LLM call | CDCF IA-03: no external data transfer without authorisation | Hosting/privacy decision |
| D-10 | Currency TND, timezone Africa/Tunis, week starts Monday, date format `dd/MM/yyyy` | Local context | — |
| D-11 | Finance lot (budget/invoicing) **off by default** behind a feature flag; only indicative costs are shown | CDCF 2.2: finance is an extension to arbitrate | Finance lot validated |
| D-12 | **Light theme only** (no dark mode); `color-scheme: light` forced in web and native | Requested by the user; halves the visual QA | — |
| D-13 | Cross-persona flows (trainer ↔ learner QR check-in, leave request ↔ approval) are demoed on **one device** by switching persona, or in **two tabs of the same browser** synced through the `storage` event | No backend means no shared state between devices | A backend exists |

## Known MVP limitations (state them in the demo)

- Access control is enforced in the client-side repository layer only. It is **not** a security boundary until the backend exists.
- Test accounts (17, every role, password `Demo@2027`) are listed on the login screen in demo mode. Password hashes live in the browser store, which is acceptable for a demo only.
- Each browser/device has its own data (localStorage). "Réinitialiser la démo" restores the seed.
- There are no real files. Documents, videos and PDFs are bundled sample assets or placeholders with metadata.
- Simulated: notifications are in-app only, there are no emails, and the QR scan has a manual-code fallback on the web.
- **No cross-device sync.** Two phones (or two browsers) have separate data. A learner checking in on phone B is never seen on the trainer's phone A. Multi-device demos need the backend (D-13).
