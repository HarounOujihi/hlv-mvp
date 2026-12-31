# 10 — UI/UX: mobile-first design system, navigation, page inventory

Target devices: **phone first** (360–430 px wide), then tablet (768+), then desktop (1024+). Design and build every screen at 375 px first.

## 1. Design tokens (`globals.css`, CSS variables → Tailwind theme)

- [ ] Colours: neutral surface scale; `--primary` (HLV brand; placeholder deep teal until the brand kit arrives); semantic `--success`, `--warning`, `--danger`, `--info`; per-site accent (`site.color`) used only in charts and site chips.
- [ ] Status palette mapped once (`StatusBadge`) for every enum (session, slot, enrolment, leave, payroll, B2B, anomaly).
- [ ] Typography: self-hosted Inter (or the brand font) for Latin and Noto Sans Arabic for Arabic (14 §5); base 16 px (prevents the iOS zoom on inputs); scale 12/14/16/18/22/28.
- [ ] Spacing 4-pt grid; radius 12 px cards, 999 px chips.
- [ ] **Light theme only**: no dark palette, no `dark:` variants; `color-scheme: light` so OS dark mode and Android WebView auto-darkening don't alter the UI.
- [ ] Contrast WCAG AA on all text and badges.
- [ ] Touch targets ≥ 44×44 px; list rows ≥ 56 px.
- [ ] Motion: 150–200 ms transitions; respect `prefers-reduced-motion`.

## 2. App shell

- [ ] **Mobile (< 1024 px)**:
  - [ ] Top app bar: page title, back button on detail pages (the arrow flips in RTL), scope chip (site · period) that opens the scope sheet, notifications bell, avatar menu (with the language switcher FR · EN · العربية).
  - [ ] **Bottom tab bar** (max 5 items, role-dependent, see §3) with `env(safe-area-inset-bottom)` padding.
  - [ ] FAB for the primary create action on list pages (e.g. "Nouvelle session").
  - [ ] Bottom sheets (`vaul`) for filters, quick actions, confirmations, and pickers. No centred modals on mobile.
  - [ ] Sticky bottom action bar on forms and steppers (Précédent / Suivant / Enregistrer).
  - [ ] Pull-to-refresh is not needed (local data); swipe actions on list rows are optional (approve/reject leave).
- [ ] **Desktop (≥ 1024 px)**: a collapsible left sidebar with full navigation grouped by domain, a top bar with the scope bar inline, tables instead of cards, and side panels instead of sheets.
- [ ] **Direction-aware shell**: in Arabic, the sidebar sits on the right, tab order and sheets mirror, and swipe directions invert (14 §4).
- [ ] Safe areas: `viewport-fit=cover` meta; top/bottom insets applied in the shell (required for the iOS notch in Capacitor).
- [ ] Hydration splash: logo plus skeleton until the store hydrates.
- [ ] Global error boundary, plus `not-found` and `forbidden` pages.

## 3. Navigation per role (bottom tabs → "Plus" sheet holds the rest)

| Role | Tab 1 | Tab 2 | Tab 3 | Tab 4 | Tab 5 |
|------|-------|-------|-------|-------|-------|
| executive | Accueil (exec dashboard) | Sites | Rapports | Assistant | Plus |
| group_admin | Accueil | Sites | Utilisateurs | Journal | Plus (paramètres) |
| site_manager | Accueil (site dashboard) | Formation | RH | Validations | Plus |
| hr_manager | Accueil (HR dashboard) | Personnel | Pointage | Congés | Plus (paie) |
| training_manager | Accueil (training dashboard) | Sessions | Planning | Catalogue | Plus (B2B, apprenants, formateurs) |
| trainer | Aujourd'hui | Mes sessions | Planning | Disponibilités | Plus |
| employee | Accueil | Mes congés | Mon pointage | Notifications | Plus |
| learner | Accueil | Mes formations | Planning | Attestations | Plus (catalogue) |
| company_contact | Accueil | Demandes | Sessions | Collaborateurs | Plus |

- [ ] Nav config lives in one file (`features/nav/config.ts`). Items are filtered by `can()` and feature flags.
- [ ] A "Validations" inbox for managers aggregates pending leave approvals, time corrections, enrolment validations, and payroll steps.

## 4. Shared components (`components/common`)

- [ ] `PageHeader`, `ScopeBar` / `ScopeSheet`, `FilterSheet`, `SearchInput`
- [ ] `DataList` (responsive: cards < lg, table ≥ lg; same column config), `EmptyState`, `ErrorState`, `ForbiddenState`, `Skeleton*`
- [ ] `StatusBadge`, `ScopeBadge` (site chip), `Sensitive` (masked value), `Avatar`, `UserChip`
- [ ] `KpiCard` (value, delta, target dot, sparkline, completeness icon, info popover with definition/source/updated)
- [ ] `Chart*` wrappers (Recharts with mobile defaults: max 6 series, horizontal bars on narrow screens, legends below)
- [ ] `Stepper` (mobile multi-step form), `ConfirmSheet` (with optional mandatory reason field), `ReasonField`
- [ ] `Timeline` (audit / status history), `DiffView`
- [ ] `CalendarDay`, `CalendarWeek`, `DayStrip`, `MonthHeatmap`
- [ ] `ProgressRing`, `FillGauge`, `AttendanceToggle`
- [ ] `QrDisplay`, `CodeInput` (6 chars), `ScannerButton` (platform adapter)
- [ ] `FilePickerDemo` (bundled assets) → later the native picker
- [ ] `PrintLayout` (A4 report/certificate wrapper with `@media print`)
- [ ] `Toast` (sonner) for success/error feedback

## 5. Route map (static-export friendly; detail pages use `?id=`)

| Area | Routes |
|------|--------|
| Auth | `/login/` |
| Common | `/home/` (role redirect), `/notifications/`, `/me/` (profile, active role/site), `/me/leave/`, `/me/time/`, `/validations/` |
| ORG | `/sites/`, `/sites/view/?id=`, `/sites/new/`, `/users/`, `/users/view/?id=`, `/settings/` (+ `/settings/leave-types/`, `/settings/kpis/`, `/settings/flags/`, `/settings/demo/`) |
| HR | `/hr/employees/`, `/hr/employees/view/?id=`, `/hr/employees/new/`, `/hr/time/`, `/hr/time/anomalies/`, `/hr/time/import/`, `/hr/leave/`, `/hr/leave/view/?id=`, `/hr/payroll/`, `/hr/payroll/period/?id=` |
| Training | `/training/catalog/`, `/training/course/?id=`, `/training/course/edit/?id=`, `/training/sessions/`, `/training/session/?id=`, `/training/session/new/`, `/training/planning/`, `/training/conflicts/`, `/training/learners/`, `/training/learner/?id=`, `/training/trainers/`, `/training/trainer/?id=`, `/training/b2b/`, `/training/b2b/request/?id=`, `/training/companies/`, `/training/company/?id=` |
| Trainer | `/teach/`, `/teach/slot/?id=`, `/teach/sessions/`, `/teach/planning/`, `/teach/availability/`, `/teach/activity/` |
| Learner | `/learn/`, `/learn/courses/`, `/learn/course/?enrollment=`, `/learn/lesson/?enrollment=&lesson=`, `/learn/planning/`, `/learn/catalog/`, `/learn/certificates/`, `/learn/certificate/?id=`, `/learn/checkin/` (scan/code) |
| Client (opt) | `/client/`, `/client/requests/`, `/client/sessions/`, `/client/learners/` |
| Steering | `/dashboard/executive/`, `/dashboard/site/?id=`, `/dashboard/hr/`, `/dashboard/training/`, `/reports/`, `/reports/view/?type=&...` |
| Other | `/assistant/`, `/audit/`, `/finance/` (flag) |

- [ ] Every route has: a mobile layout, loading skeleton, empty state, forbidden state, and a page `<title>`.

## 6. Forms & input UX

- [ ] Native input types for mobile keyboards (`tel`, `email`, `date`, `time`, `inputMode="numeric"`).
- [ ] Inline zod errors in the active language (localised error map); errors are summarised at the top for long forms.
- [ ] Free-text fields use `dir="auto"`; phone, email, code, and amount fields are forced `dir="ltr"`.
- [ ] Mandatory-reason pattern for every sensitive change (corrections, cancellations, reopen, revoke, override).
- [ ] Unsaved-changes guard on steppers.
- [ ] Autosave drafts for long forms (course editor, session stepper) in the store.

## 7. Accessibility & quality

- [ ] Keyboard navigable on desktop; visible focus rings; `aria-*` from Radix.
- [ ] Charts have an accessible table fallback ("Voir les données").
- [ ] Screen readers get the correct `lang` on the page and on any mixed-language block (e.g. FR lesson content inside the Arabic UI).
- [ ] Respect OS font scaling up to 130% without layout break (test).
- [ ] Lighthouse mobile scores: Performance ≥ 85, Accessibility ≥ 95, Best Practices ≥ 95 on `/login/`, `/home/`, `/learn/lesson/`.
- [ ] Route-level code splitting: charts, markdown editor, and QR libraries load lazily.

## DoD — UI

- [ ] Every route in §5 renders at 360 px with no horizontal scroll (Playwright screenshot pass at 360 / 768 / 1280).
- [ ] Every role's bottom nav matches §3; hidden items can't be reached through deep links (they show the forbidden state).
- [ ] Every route also renders at 360 px in Arabic (RTL) with no mirrored-layout defects, and in English with no truncated labels (EN/AR strings vary in length).
