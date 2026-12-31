# 05 — ORG: multi-site organisation

CDCF refs: `ORG-01`, `ORG-02`, `ORG-03`, `REC-01`, `REC-04`.

## 1. Sites `[ORG-01]`

- [ ] `/sites/` list: cards on mobile (name, city, status badge, activities chips, headcount, active sessions), table on desktop. Filter: status, activity.
- [ ] `/sites/view/?id=` detail with tabs:
  - [ ] **Aperçu**: address, contacts, activities, mini KPIs (headcount, ongoing sessions, fill rate, absence rate), link to the site dashboard
  - [ ] **Services**: departments with managers and headcount
  - [ ] **Salles**: rooms (CRUD for the training manager or admin)
  - [ ] **Paramètres**: work schedule, default capacity, grace minutes, local holidays
  - [ ] **Historique**: audit entries
- [ ] Create a site (`/sites/new/`, admin): multi-step form on mobile (Identité → Activités → Paramètres → Récapitulatif). Code must be unique and 2–3 uppercase letters.
  - [ ] The new site immediately appears in site switchers, filters, the executive dashboard (with "aucune donnée" states), and role-assignment pickers. **No code change is needed**, which shows the "ajouter un site sans redévelopper" promise.
- [ ] Edit a site, with an audit diff.
- [ ] **Deactivate** a site: confirmation sheet showing its impact (open sessions, active employees, pending leave). A reason is required.
  - [ ] Inactive sites are hidden from operational pickers (new session, new employee) but **remain in history, reports, and filters**, with an "inactif" badge.
  - [ ] Deactivation is blocked while sessions are ongoing (the user must cancel or transfer them first). The error lists the blockers.
  - [ ] Reactivate action (admin).
- [ ] Demo: Nabeul (inactive) shows 2025–2026 historical sessions in reports `[ORG-01]`.

## 2. Departments

- [ ] CRUD inside the site detail; kinds from the enum; manager picker restricted to employees of that site.
- [ ] Deactivating a department requires reassigning its employees (bulk reassign sheet).

## 3. Users & role assignments `[ORG-02]`

- [ ] `/users/` (admin): list with search, filters by role, site, active.
- [ ] `/users/view/?id=`: profile, linked entities (employee / trainer / learner), role assignments, last login, history.
- [ ] Role assignment editor:
  - [ ] Pick a role, then a scope: sites (multi-select or "Tous les sites"), optional departments, optional domains, optional validity dates.
  - [ ] **Explicit scope preview**: "Cet utilisateur verra : HLV Hammamet — RH, Formation". Generated from `scopeFilter`.
  - [ ] Guardrails: at least one active `group_admin` must remain; there is a warning when granting `all` scope.
- [ ] Create a user from an existing employee/trainer/learner (prefilled) or standalone.
- [ ] Disable a user (keeps history, removes them from pickers).
- [ ] Common reference data plus local parameters: global settings (leave types, KPI defs, categories) are shared, and per-site settings override where they are allowed (schedule, holidays, capacity) `[ORG-02]`.

## 4. Global view vs site view `[ORG-03]`

- [ ] Global **scope bar** at the top of the data pages: site selector (in scope only), period picker (presets: aujourd'hui, cette semaine, ce mois, mois dernier, trimestre, personnalisé), activity filter, department filter.
- [ ] Scope bar state is kept in the URL query (`?site=all&from=...&to=...&activity=...`) so views are shareable and deep-linkable.
- [ ] "Vue globale" is shown only when the user's scope has 2 or more sites; otherwise the site is fixed.
- [ ] Consolidation contract (shared with 08):
  - [ ] Global value = an aggregate computed **from the same rows** as the site values (sum, or a weighted ratio). Averages of percentages are never used.
  - [ ] Missing data is explicit: each site value carries `completeness`, and the global card shows "Données incomplètes : Sousse (12/01)" when any site is incomplete.
  - [ ] Unit test: for every additive KPI, sum(site values) == global value on the seed `[REC-04]`.

## 5. Settings (admin) `/settings/`

- [ ] Leave types; approval circuits per site/type `[RH-03]`.
- [ ] Work schedules and holidays.
- [ ] Course categories, certificate templates.
- [ ] KPI definitions (read-only list with formula/source/owner/thresholds; editable thresholds) `[§7]`.
- [ ] Feature flags (finance, restaurant, events, assistant, QR attendance).
- [ ] Demo tools: reset, demo date, backup export/import.

## DoD — ORG

- [ ] Create a site "HLV Monastir (test)" → assign a new site-manager user → that user sees only Monastir; P2 sees HM, SS, and Monastir `[REC-01]`.
- [ ] Deactivating a site keeps its historical sessions visible in reports; it is absent from the new-session site picker.
- [ ] The consolidation unit test passes.
