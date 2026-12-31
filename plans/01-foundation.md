# 01 — Foundation: stack, setup, structure, conventions

## 1. Stack (pin exact versions at setup time)

| Concern | Choice | Notes |
|---------|--------|-------|
| Framework | Next.js (latest stable), App Router, TypeScript `strict` | `output: 'export'` from day 1 |
| Styling | Tailwind CSS v4 | Mobile-first utilities; design tokens as CSS variables |
| UI primitives | shadcn/ui (Radix) + `vaul` (bottom sheets/drawers) | Copy-in components; accessible |
| Icons | `lucide-react` | |
| State / mock DB | `zustand` + `persist` middleware (localStorage) | One store per aggregate, or one root store with slices |
| Validation / types | `zod` | Schemas are the source of truth; `z.infer` for types; seed validated at load |
| Forms | `react-hook-form` + `@hookform/resolvers/zod` | |
| Dates | `date-fns` + `date-fns-tz` for date math only; formatting through `Intl` (see 14) | All "now" values come from `clock.now()` |
| i18n | `use-intl` (ICU messages, FR/EN/AR, RTL) | See [14-i18n-rtl.md](14-i18n-rtl.md) |
| Charts | `recharts` | Responsive containers; mobile-legible |
| Calendar/planning | Custom week/day views built with CSS grid (opt: `@fullcalendar/react`) | Custom keeps bundle size down and stays mobile-friendly |
| QR | `qrcode.react` (display); scanning goes through the platform adapter (web: manual code / `BarcodeDetector` when available) | Native scanning in Capacitor phase |
| IDs | `nanoid` (runtime) + deterministic IDs in the seed (`emp_hm_001`) | Stable deep links in demos |
| PRNG | `seedrandom` or a small mulberry32 implementation | Deterministic seed |
| CSV export | Small custom serializer (RFC 4180, `;` separator, UTF-8 BOM so Excel FR opens it) | |
| Print/PDF | Print CSS pages (attestation, payroll check report) | No server PDF |
| Unit tests | Vitest | Domain logic only |
| E2E | Playwright (mobile viewport: Pixel 7 + iPhone 14 profiles, plus desktop) | Acceptance scenarios |
| Lint/format | ESLint (next config) + Prettier | |
| Package manager | pnpm | |

## 2. Project setup checklist

- [ ] `pnpm create next-app` with TS, ESLint, Tailwind, App Router, `src/` dir, import alias `@/*`
- [ ] `next.config.ts`:
  - [ ] `output: 'export'`
  - [ ] `images: { unoptimized: true }`
  - [ ] `trailingSlash: true` (lets the Capacitor/static file server resolve `/x/index.html`)
  - [ ] No `rewrites`, `redirects`, `headers` (unsupported in export)
- [ ] `tsconfig`: `strict`, `noUncheckedIndexedAccess`, `noImplicitOverride`
- [ ] Install deps from §1; init shadcn/ui (`components.json`, base colour neutral, CSS variables on)
- [ ] Prettier + `prettier-plugin-tailwindcss`; ESLint rule against `Date.now()` / `new Date()` without args outside `lib/clock.ts` (custom `no-restricted-syntax`)
- [ ] Scripts in `package.json`:
  - [ ] `dev`, `build` (static export to `out/`), `start:static` (`npx serve out`)
  - [ ] `typecheck` (`tsc --noEmit`), `lint`, `format`
  - [ ] `test` (vitest), `test:e2e` (playwright)
  - [ ] `seed:check`: validates the generated seed against the zod schemas and prints entity counts
  - [ ] `cap:sync` (added in 11-capacitor)
- [ ] `.editorconfig`, `.nvmrc` (Node LTS)
- [ ] README: run, build, reset demo, personas
- [ ] CI (opt): GitHub Action running typecheck, lint, test, and build on PRs

## 3. Folder structure

```
src/
  app/                          # routes only; thin pages that compose features
    (auth)/login/page.tsx
    (app)/layout.tsx            # AppShell: top bar, bottom nav (mobile), sidebar (desktop)
    (app)/home/page.tsx         # role-aware landing
    (app)/sites/...             # see 10-ui-mobile-design.md §5 for full route map
    (app)/hr/...
    (app)/training/...
    (app)/learn/...             # learner portal (LMS)
    (app)/teach/...             # trainer portal
    (app)/dashboard/...
    (app)/reports/...
    (app)/assistant/...
    (app)/audit/...
    (app)/settings/...
    (app)/me/...
    layout.tsx                  # <html lang dir> set pre-paint from the stored locale, fonts (Latin + Arabic), providers
    globals.css                 # tokens (light only), safe-area, print styles
  features/                     # one folder per domain: components + hooks + view logic
    org/ hr/ training/ lms/ teach/ dashboard/ assistant/ audit/ settings/
  domain/                       # pure TS, framework-free, unit-tested
    schemas/                    # zod schemas per entity (02-data-model.md)
    rules/                      # conflict detection, payroll variables, KPI formulas, leave balance
    status/                     # status machines + allowed transitions
    permissions/                # can(), scopeFilter()
  data/
    seed/                       # deterministic generators (03-demo-data.md)
    store/                      # zustand root store + persist + versioned migrations
    repositories/               # scoped CRUD per aggregate; the ONLY data entry point for UI
  lib/
    clock.ts                    # DEMO_NOW, now(), today()
    i18n/                       # provider, locale helpers, messages/{fr,en,ar}.json, format.ts, localize()
    csv.ts  ids.ts  rng.ts
    platform/                   # adapters: storage, share, file, scanner, haptics (web impl now)
  components/
    ui/                         # shadcn primitives
    layout/                     # AppShell, BottomNav, Sidebar, PageHeader, FAB, SafeArea
    common/                     # EmptyState, StatusBadge, KpiCard, DataList, FilterSheet, ScopeBadge…
public/
  demo-assets/                  # sample PDFs, thumbnails, short sample video, avatars
tests/
  unit/  e2e/
```

### Layering rules (enforce in review)

- [ ] `app/` pages never import from `data/store` directly. They go through `features/*` hooks, which call `data/repositories`.
- [ ] `domain/` has no React, Next, or zustand imports (pure, testable).
- [ ] `repositories` always take the **current user context** and apply `scopeFilter` (see 04).
- [ ] Every mutation goes through a repository method that (1) checks `can()`, (2) validates with zod, (3) writes, and (4) appends an `AuditLog` entry.

## 4. Static-export / Capacitor constraints (do not break)

- [ ] No `app/api/*` route handlers, no `middleware.ts`, no Server Actions, no `cookies()`/`headers()`, no `revalidate`.
- [ ] Data-dependent pages are **client components** (`'use client'`). Server components are used only for static shells.
- [ ] Detail routes use **query params**, not dynamic segments: `/training/session/?id=ses_hm_012`.
  - Reason: entities created at runtime have no pre-rendered `[id]` page under static export, so a hard reload or deep link would 404.
  - [ ] Wrap every `useSearchParams()` consumer in `<Suspense>` (required for export builds).
- [ ] Use `next/link` and `useRouter` only. Do not use absolute `window.location` URLs.
- [ ] No reliance on `next/image` optimisation; use plain `<img>` or `next/image` with `unoptimized`.
- [ ] Fonts self-hosted via `next/font/local`, Latin + Arabic (no Google Fonts fetch at runtime, so the app works offline).
- [ ] Guard browser APIs (`localStorage`, `navigator`) behind hydration checks. The store hydrates on the client, and a splash/skeleton shows until `hasHydrated`.
- [ ] **Cross-tab sync**: listen to the `storage` event and rehydrate the persisted store, so two tabs of the same browser (e.g. trainer tab + learner tab) see each other's writes within about 1 s. This is how cross-persona flows are demoed without a backend (README D-13). Writes are whole-store, so concurrent edits in two tabs are last-write-wins, which is acceptable for a demo.

## 5. Conventions

- [ ] Naming: entity types in `PascalCase`, ids prefixed (`site_`, `emp_`, `ses_`, `slot_`, `crs_`, `les_`, `enr_`, `lrn_`, `trn_`, `lv_`, `te_`, `pp_`, `b2b_`, `cmp_`, `aud_`).
- [ ] Dates are stored as ISO strings (`YYYY-MM-DD` for dates, full ISO with offset for timestamps). Never store `Date` objects in the store.
- [ ] Money is an integer of **millimes** (1 TND = 1000 millimes) and is formatted via `formatTND()`.
- [ ] Status values are lowercase snake_case enums. Labels come from `t('status.session.ongoing')`.
- [ ] Every list screen supports: search, filters in a bottom sheet, sorting, an empty state, a loading skeleton, and an "out of scope" state.
- [ ] Every sensitive field (salary, CIN, medical justification) is rendered through `<Sensitive field=...>`, which masks it unless `can('view_sensitive', ...)`.
- [ ] Commits: conventional commits (`feat(lms): ...`).

## 6. Clock & i18n (i18n details: [14-i18n-rtl.md](14-i18n-rtl.md))

- [ ] `lib/clock.ts`: `DEMO_NOW` from `NEXT_PUBLIC_DEMO_NOW` (default `2027-01-15T09:30:00+01:00`); `now()`, `today()`, `isPast()`, helpers in the Africa/Tunis zone.
  - [ ] **The clock ticks**: `now() = demoAnchor.demoTime + (Date.now() − demoAnchor.realTime)`. `demoAnchor` lives in the **shared persisted store**, so every tab computes the same time. It is set on first seed, by "Réinitialiser la démo", and by the "Date de démo" override. This keeps audit/notification timestamps ordered, late marking meaningful, and the QR window rotating.
  - [ ] `clock.qrWindow()` = `floor(now() / 30 000)`, used by the trainer and learner tabs to compute the same attendance-code window.
  - [ ] `useNow(intervalMs)` hook re-renders time-dependent UI (QR countdown, "il y a 2 min").
- [ ] Settings screen: "Date de démo" override (admin only) so the planning/attendance flow can be demoed on any day.
- [ ] `lib/i18n`: `use-intl` provider, typed keys from `fr.json`, lazy `en`/`ar` messages, `localize()` for `LocalizedText`, and the shared formats (date, time, duration, TND, percent, relative). Full checklist in 14 §2.
- [ ] `<html lang dir>` follows the active locale (`ar` → `rtl`). Tailwind logical properties only (`ps-`, `pe-`, `ms-`, `me-`, `start-`, `end-`), enforced by lint (14 §4).
- [ ] No dark mode: `color-scheme: light` on `:root` and `<meta name="color-scheme" content="light">`; no `dark:` variants (lint).

## DoD — Foundation

- [ ] `pnpm build` produces `out/` with zero errors; `npx serve out` loads `/login/` and a deep link `/training/session/?id=...` after a hard reload.
- [ ] `typecheck`, `lint`, `test` all pass in CI/local.
- [ ] Store hydrates from the seed on first visit, persists on reload, and "Réinitialiser la démo" restores the seed.
