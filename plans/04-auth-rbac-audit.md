# 04 — Mock auth, RBAC with site scope, audit, notifications

The CDCF requires server-side access control, site/role data separation, an action journal, and controlled exports. The MVP has no server, so **all of this lives in one client-side layer** (`domain/permissions` + `data/repositories`). The API will reuse it unchanged later.

## 1. Authentication with test accounts

- [ ] **Real login form** on `/login/`: email + password, "Afficher le mot de passe", error message on bad credentials ("Identifiants incorrects") without saying which part is wrong, and a refusal for disabled accounts ("Compte désactivé"). Failed and successful logins are audited (`auth.login`, `auth.login_failed`).
- [ ] **Test accounts** (§1a): every role has at least one account, plus scoped variants and a disabled account. All share the demo password `Demo@2027`. Passwords are stored as a hash (`cyrb53` + per-user salt; this is a demo, not real security), never in clear text in the store.
- [ ] **"Comptes de test" page** (`/login/accounts/`, demo mode), reached from a small "Voir les comptes de test" link under the login form: accounts grouped by role family (Direction, Administration, Sites, RH & Formation, Finance, Formateurs, Collaborateurs, Apprenants, Clients B2B). Each card shows name, role, scope, default language, and a one-tap "Se connecter" (fills the form and submits). Searchable on mobile. A "Copier" action copies email/password.
- [ ] Account management (admin, `/users/`): create an account for an existing employee/trainer/learner/company contact, set or reset the password (shown once), disable/enable, force role/scope. Every change is audited.
- [ ] `/me/`: change own password (current + new + confirm, min 8 chars).
- [ ] Session (`auth.currentUserId`, `auth.activeRole`, `auth.activeSiteId`, `auth.locale`) is **per tab**: a separate small store persisted to `sessionStorage`, excluded from the cross-tab-synced data store. `localStorage` keeps only a "last session" default used for a fresh tab and the Capacitor cold start. This is what lets tab A stay the trainer while tab B logs in as the learner (README D-13).
- [ ] Users with several roles (P7 = trainer + employee) get an **active role switcher** in the user menu. Navigation and home page change with the role.
- [ ] Users with several sites get an **active site switcher** with an "Tous mes sites" option when the scope has 2 or more sites.
- [ ] `RequireAuth` wrapper in `(app)/layout.tsx`: no user → redirect to `/login/`.
- [ ] Logout clears the session only, not the data.
- [ ] "Mode démo" badge in the top bar with quick actions: switch test account (re-login without typing the password, demo mode only), reset demo, change demo date (admin only).

### 1a. Test accounts (seeded; password `Demo@2027` for all)

| # | Email | Name | Role · scope | Default language | What to test |
|---|-------|------|--------------|------------------|--------------|
| A1 | `admin@hlv.tn` | Sami Ben Salah | group_admin · all sites | fr | Sites, users, accounts, roles, settings, audit, backup. **No HR/finance business data** (not delegated) |
| A2 | `dg@hlv.tn` | Leïla Trabelsi | executive · all | fr | Consolidated dashboards, reports, exports, assistant; read-only operations |
| A3 | `site.hammamet@hlv.tn` | Karim Jaziri | site_manager · HM | ar | HM only; local approvals; denied on SS |
| A4 | `site.sousse@hlv.tn` | Amira Gharbi | site_manager · SS | fr | SS only; mirror of A3 |
| A5 | `rh@hlv.tn` | Nadia Mansour | hr_manager · all, domain hr | fr | Employees (sensitive fields), time, leave HR step, payroll |
| A6 | `rh.sousse@hlv.tn` | Mourad Zouari | hr_manager · SS, domain hr | fr | Same role as A5, **narrower scope**: never sees HM employees |
| A7 | `formation@hlv.tn` | Hichem Bouazizi | training_manager · HM+SS | fr | Catalog, LMS authoring, sessions, planning, conflicts, B2B, close sessions |
| A8 | `formation.sousse@hlv.tn` | Rim Ayari | training_manager · SS | fr | Training role scoped to SS only |
| A9 | `finance@hlv.tn` | Olfa Riahi | finance_manager · all | fr | Indicative costs, payroll cost read, finance page when the flag is on; no employee files |
| A10 | `yosra.hammami@hlv.tn` | Yosra Hammami | trainer + employee · HM | ar | Trainer portal (own slots only) + employee self-service; role switcher |
| A11 | `mehdi.chaabane@hlv.tn` | Mehdi Chaabane | trainer · HM+SS (external) | en | Multi-site trainer, availability, conflicts; no employee self-service |
| A12 | `ines.khelifi@hlv.tn` | Ines Khelifi | employee · SS | fr | Own leave/time only; denied on `/hr/*` |
| A13 | `rami.ferchichi@hlv.tn` | Rami Ferchichi | learner · HM | ar | LMS: courses, quiz, check-in, certificates |
| A14 | `salma.dridi@hlv.tn` | Salma Dridi | learner (B2B, Résidence Horizon Bay) · SS | en | B2B learner journey |
| A15 | `walid.sassi@jasminbleu.tn` | Walid Sassi | company_contact · Hôtel Jasmin Bleu | fr | Client view: own company's requests, sessions, learners only |
| A16 | `ancien.compte@hlv.tn` | Sonia Mejri | employee · HM (**disabled**) | fr | Login refused with "Compte désactivé" |
| A17 | `admin.rh@hlv.tn` | Faten Lahmar | group_admin · all **+ delegated hr** | fr | Shows that admin business access requires explicit delegation |

- [ ] The table above is the single source for the seed (`seed/accounts.ts`), the login panel, the README, and the access e2e test.
- [ ] Every role key in `RoleKey` has ≥ 1 active account (unit test).

## 2. Permission model

`can(user, action, resource?) → boolean` and `scopeFilter(user, domain) → (record) => boolean` in `domain/permissions/`.

### Actions (string union)

- [ ] org: `site.read`, `site.manage`, `department.manage`, `user.read`, `user.manage`, `role.assign`, `settings.manage`
- [ ] hr: `employee.read`, `employee.read_sensitive`, `employee.manage`, `time.read`, `time.import`, `time.correct.request`, `time.correct.approve`, `leave.request_self`, `leave.read`, `leave.approve.site`, `leave.approve.hr`, `payroll.read`, `payroll.check_site`, `payroll.validate_hr`, `payroll.send`, `payroll.reopen`
- [ ] training: `catalog.read`, `catalog.manage`, `session.read`, `session.manage`, `session.close`, `slot.manage`, `slot.teach` (own slots), `attendance.mark` (own slots), `attendance.correct`, `enrollment.manage`, `enrollment.self`, `learner.read`, `learner.manage`, `trainer.read`, `trainer.manage`, `trainer.availability_self`, `b2b.read`, `b2b.manage`, `certificate.issue`, `lms.learn` (own enrollments), `lms.author`
- [ ] steering: `dashboard.site`, `dashboard.executive`, `report.read`, `export.csv`, `assistant.use`, `audit.read`
- [ ] finance (flagged): `finance.read`, `finance.manage`

### Role × action matrix (default; editable in settings later)

| Action group | group_admin | executive | site_manager | hr_manager | training_manager | finance_manager | employee | trainer | learner | company_contact |
|---|---|---|---|---|---|---|---|---|---|---|
| Sites/users/roles manage | ✅ | — | — | — | — | — | — | — | — | — |
| Site read | ✅ | ✅ | own | scope | scope | scope | own | own | — | — |
| Employee read | delegated | summary | own site | ✅ scope | trainers only | — | self | self | — | — |
| Employee sensitive | delegated | — | — | ✅ | — | — | self | self | — | — |
| Time/leave approve | — | — | site step | HR step | — | — | — | — | — | — |
| Leave request | — | ✅ self | ✅ self | ✅ self | ✅ self | ✅ self | ✅ self | ✅ self (if employee) | — | — |
| Payroll variables | — | read | check site | validate/send | — | read (cost) | — | — | — | — |
| Catalog manage / LMS author | — | — | — | — | ✅ | — | — | own courses (opt) | — | — |
| Sessions manage | — | read | own site | — | ✅ scope | — | — | own slots | — | — |
| Attendance mark | — | — | own site | — | ✅ | — | — | own slots | self check-in | — |
| LMS learn | — | — | — | — | — | — | — | — | own | read progress of own company |
| B2B pipeline | — | read | own site | — | ✅ | read | — | — | — | own requests |
| Dashboards | — | executive | site | HR domain | training domain | finance domain | — | own stats | own progress | own company |
| Export CSV | delegated | ✅ | own site | HR scope | training scope | finance scope | — | — | — | own company |
| Audit read | ✅ | ✅ | own site | HR scope | — | — | — | — | — | — |

"delegated" means the admin has no business access by default `[§5 Administrateur groupe]`. A seeded `RoleAssignment.delegatedBy` grants one domain so the toggle can be demoed.

### Route access map (`features/nav/routes.ts`; one entry per route, used by the guard, the nav, and the access test)

| Route prefix | Required (any of) |
|---|---|
| `/home/`, `/me/*`, `/notifications/`, `/news/`, `/news/view/` | any signed-in account |
| `/news/new/` | `announcement.publish` |
| `/settings/notify/` | `notification.simulate` |
| `/validations/` | `leave.approve.site`, `leave.approve.hr`, `time.correct.approve`, `enrollment.manage`, `payroll.check_site` |
| `/sites/*` | `site.read` (create/edit/deactivate: `site.manage`) |
| `/users/*`, `/settings/*` | `user.manage` / `settings.manage` |
| `/audit/` | `audit.read` |
| `/hr/employees/*` | `employee.read` |
| `/hr/time/*` | `time.read` (import: `time.import`) |
| `/hr/leave/*` | `leave.approve.site` or `leave.approve.hr` or `leave.read` |
| `/hr/payroll/*` | `payroll.read` |
| `/training/catalog/`, `/training/course/*` | `catalog.read` (edit: `catalog.manage`) |
| `/training/sessions/`, `/training/session/*`, `/training/planning/`, `/training/conflicts/` | `session.read` (new/edit: `session.manage`) |
| `/training/learners/`, `/training/learner/*` | `learner.read` |
| `/training/trainers/`, `/training/trainer/*` | `trainer.read` |
| `/training/b2b/*`, `/training/companies/*`, `/training/company/*` | `b2b.read` |
| `/teach/*` | `slot.teach` |
| `/learn/*` | `lms.learn` |
| `/client/*` | role `company_contact` |
| `/dashboard/executive/` | `dashboard.executive` |
| `/dashboard/site/` | `dashboard.site` |
| `/dashboard/hr/`, `/dashboard/training/` | `dashboard.site` or the domain role |
| `/reports/*` | `report.read` |
| `/assistant/` | `assistant.use` + flag |
| `/finance/` | `finance.read` + flag |

- [ ] `RouteGuard` checks the map for the current path; denied → forbidden page + `access.denied` audit entry.
- [ ] **"Mes accès"** page (`/me/access/`): the signed-in account's roles, scope (sites, domains), and the list of allowed sections, generated from the same map and `can()`. Lets a tester verify what each account should see.
- [ ] **"Matrice des accès"** page (`/settings/access/`, admin): role × permission matrix rendered from the code (read-only), plus "accounts per role" with counts.

### Enforcement checklist

- [ ] **Every repository read** applies `scopeFilter(user, domain)` before returning, including list, detail, search, aggregates, and exports `[ORG-02] [PIL-03]`.
- [ ] Detail read of an out-of-scope id returns `{ kind: 'forbidden' }`, never the record. The UI shows a "Accès refusé" page and an `access.denied` audit entry is written `[REC-05]`.
- [ ] Every mutation checks `can()` first. A failure throws `ForbiddenError` and writes the audit entry.
- [ ] Aggregations (KPIs) are computed **from already-scoped data**. A site manager cannot see global totals in any widget.
- [ ] Sensitive fields: repositories return masked values (`••••`) unless `employee.read_sensitive`. Masking happens in the repository, not just in the UI.
- [ ] Navigation items and action buttons are hidden by `can()`. Hiding is cosmetic, though: route pages also guard, so a deep link can't bypass it.
- [ ] Assistant insights run on scoped data only `[IA-03]`.
- [ ] Unit tests: a matrix test iterates test accounts A1–A17 × key actions × records from both sites and asserts allow/deny.
- [ ] **Access e2e** (`e2e/access-matrix.spec.ts`): for every account A1–A17, log in through the form, visit every route in the route access map, and assert allowed (page renders) vs forbidden (forbidden page) against the map. A16 asserts the login refusal.

## 3. Audit log `[§5 Journal des actions et validations]`

- [ ] `audit.append({action, entityType, entityId, siteId, before, after, reason, meta})`: called by repositories only.
- [ ] Logged actions (minimum):
  - [ ] Site create/update/deactivate/reactivate; user create/disable; role assign/revoke
  - [ ] Time entry correction request/approve/reject; time import
  - [ ] Leave submit/approve/reject/cancel
  - [ ] Payroll period transitions; any line correction after validation (reason mandatory) `[RH-04]`
  - [ ] Session create/update/cancel/close; slot reschedule/cancel; enrollment validate/cancel
  - [ ] Attendance mark and **correction after closure** (reason mandatory)
  - [ ] Certificate issue/revoke
  - [ ] B2B status changes
  - [ ] CSV export (filters + row count + sites in scope)
  - [ ] Access denied
  - [ ] Demo reset, backup export/import (restore)
- [ ] The diff viewer shows `before` → `after` field by field.
- [ ] `/audit/` page: filters (period, actor, action, site, entity), timeline on mobile, table on desktop, and a link to the entity.
- [ ] Each entity detail page has an "Historique" tab listing its own audit entries.
- [ ] Audit entries are **append-only**. The repository exposes no update or delete.

## 4. Backup / restore (demo of "sauvegardes et tests de restauration")

- [ ] Settings → "Sauvegarde": export the full store as a JSON file (`hlv-backup-YYYYMMDD-HHmm.json`, through the platform file adapter).
- [ ] Import JSON: validate with zod, show a summary (counts per entity, seedVersion), confirm, replace the store, and write an audit entry `[REC-05]`.
- [ ] Reject invalid or foreign files with a clear error.

## 5. Notifications (in-app)

- [ ] Bell icon with an unread badge in the top bar; `/notifications/` list grouped by day; mark read / mark all read.
- [ ] Triggers (created by repositories):
  - [ ] Leave submitted → approver(s) of the next step; decision → requester
  - [ ] Time anomaly detected (daily batch on hydrate for `today`) → site manager
  - [ ] Correction requested → HR; decided → requester
  - [ ] Payroll period moved → next actor
  - [ ] Enrollment validated / waitlisted / promoted → learner
  - [ ] Slot starting within 60 min with attendance not taken → trainer
  - [ ] Session below `minParticipants` 7 days before start → training manager
  - [ ] Scheduling conflict created → training manager
  - [ ] Certificate issued → learner
  - [ ] B2B request status change → owner / company contact
- [ ] Each notification deep-links to its record (query-param route).
- [ ] (later, Capacitor) Local or push notifications go through the platform adapter.

## DoD — Auth/RBAC/Audit

- [ ] The permission matrix unit tests pass.
- [ ] REC-01 and REC-05 scripts pass manually and in Playwright.
- [ ] No list, detail, KPI, export, or assistant output contains out-of-scope records (Playwright check for P3/P4).
