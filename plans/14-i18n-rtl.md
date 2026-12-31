# 14 — Internationalisation: French, English, Arabic (RTL)

Three UI languages from day 1: **Français (`fr`, default)**, **English (`en`)**, **العربية (`ar`, right-to-left)**. All three are first-class: every screen, message, export, print layout, and test exists in all three. The app is **light theme only** (no dark mode).

## 1. Approach (fits static export + Capacitor)

| Concern | Decision | Why |
|---------|----------|-----|
| Library | `use-intl` (framework-agnostic core of next-intl): `IntlProvider`, `useTranslations`, `useFormatter`, ICU messages | ICU plurals cover Arabic forms (zero/one/two/few/many/other); works fully client-side |
| Locale in URL? | **No**. The locale lives in the store (per user) and is applied client-side | Static export + Capacitor: avoids tripling routes; deep links stay language-neutral |
| Locales | `fr` → Intl `fr-TN`, `en` → `en-GB`, `ar` → `ar-TN` with `numberingSystem: 'latn'` | Tunisia writes Western digits (0–9) in Arabic text; `en-GB` gives `dd/MM/yyyy` |
| Date math | `date-fns` (locale-free math); **formatting via `Intl`** through `useFormatter` | One formatting path for all 3 languages |
| Message files | `src/lib/i18n/messages/{fr,en,ar}.json`, namespaced by feature (`common`, `nav`, `status`, `org`, `hr`, `training`, `lms`, `teach`, `dashboard`, `assistant`, `errors`, `validation`) | `fr.json` is the source of truth for keys |
| Loading | `fr` bundled; `en`/`ar` lazy-loaded via dynamic `import()` on switch (cached) | Keeps the initial bundle small |
| Typing | Key type derived from `fr.json` (`IntlMessages` augmentation); `t('training.session.close')` autocompletes and type-checks | Missing keys fail `typecheck` |

## 2. Setup checklist

- [ ] `pnpm add use-intl`; `lib/i18n/provider.tsx` (client) wraps the app with `IntlProvider` (locale, messages, `timeZone: 'Africa/Tunis'`, `now: clock.now()`, shared `formats`).
- [ ] `lib/i18n/locale.ts`: `Locale = 'fr' | 'en' | 'ar'`, `dirOf(locale)`, `intlLocaleOf(locale)`, `resolveInitialLocale()` = user preference → device/browser language (`navigator.language`, Capacitor `Device.getLanguageCode()`) → `fr`.
- [ ] **No flash of wrong direction**: a tiny inline script in `app/layout.tsx` `<head>` reads the locale from the **per-tab session** (`sessionStorage`, falling back to the `localStorage` "last session" default, 04 §1) and sets `<html lang dir>` before first paint. `suppressHydrationWarning` on `<html>`. Two tabs can therefore use different languages.
- [ ] Language switcher (`LanguageSwitcher`: "Français · English · العربية", each label written in its own language) on `/login/`, in the user menu, and in `/me/`. Switching updates `User.locale`, `<html lang dir>`, and re-renders without a reload.
- [ ] Shared formats in `lib/i18n/format.ts`: `date` (`dd/MM/yyyy`), `dateLong`, `time` (24 h), `dateTime`, `relative`, `duration`, `currency` (`TND`, 3 decimals), `percent`, `number`. No hand-built date or number strings anywhere (lint: forbid `toFixed`/`toLocaleString` outside `lib/i18n`).
- [ ] Zod error map per locale (`validation.*` keys) so form errors show in the active language.
- [ ] `i18n:check` script: key parity across the 3 files (missing/extra keys), valid ICU syntax, no empty strings, placeholders identical across languages. Run in CI.
- [ ] Dev helper: missing key renders `⟦key⟧` and logs once; production falls back to `fr`.

## 3. What gets translated, and how it is stored

| Kind of text | Storage | Rendering |
|---|---|---|
| UI chrome (labels, buttons, menus, empty states, errors) | Message files | `t(key)` |
| Enum labels (statuses, roles, contract types, modalities, anomaly types) | Message files `status.*`, `enum.*` | `t('status.session.' + value)` |
| Reference data (sites' display names, categories, leave types, KPI labels/formulas, room names, certificate templates) | `LocalizedText = { fr: string; en?: string; ar?: string }` | `localize(text, locale)` → falls back to `fr` |
| Catalog content (course title, description, objectives, module/lesson titles, lesson bodies, quiz prompts/options/explanations) | `LocalizedText` / per-locale content variants | Fallback to `fr` with a "Disponible en français uniquement" badge (translated) |
| System-generated messages (notifications, audit action labels, assistant insights, status history) | **Message key + params**, never rendered text | Rendered in the **viewer's** language at display time |
| User free text (reasons, comments, notes, B2B needs) | Stored as typed + `lang` tag (from the author's active locale) | Shown as written, with `dir="auto"` |
| Person/company names, codes, matricules, phones, emails | Stored as is | Wrapped in `<bdi>` / `dir="ltr"` where needed |

- [ ] `localize()` helper and `<LocalizedTextInput>` (tabs FR / EN / AR, FR required) used in every reference-data and catalog form.
- [ ] Search matches across all available translations of a `LocalizedText`.
- [ ] Sorting uses `Intl.Collator(activeLocale)`.

## 4. RTL checklist (Arabic)

- [ ] `<html dir="rtl">` when `ar`; layout uses **logical** Tailwind utilities only (`ms-/me-/ps-/pe-/start-/end-/text-start/text-end/border-s/rounded-s…`). Lint: forbid `ml-/mr-/pl-/pr-/left-/right-/text-left/text-right` in `src/`.
- [ ] Directional icons flip with `rtl:-scale-x-100` (back arrow, chevrons, "next" buttons, breadcrumbs). Non-directional icons (search, bell, play) do not flip.
- [ ] Bottom tab bar, sidebar (moves to the right), drawers/sheets, stepper progress, and toasts all mirror correctly.
- [ ] Swipe actions on list rows invert direction.
- [ ] Calendar week view: day columns ordered right-to-left in `ar`; time axis labels on the start side.
- [ ] Charts (Recharts): **time axes stay left-to-right** (container `dir="ltr"`), while titles, legends, tooltips, and labels are translated and right-aligned. Horizontal bar charts mirror (bars grow from the start side).
- [ ] Tables: column order mirrors; numeric columns stay end-aligned.
- [ ] Mixed content: times, dates, codes (`SOF-100-SS-2701-01`), phone numbers, emails, and amounts render as LTR runs inside RTL text (`<bdi>`), with no punctuation jumping.
- [ ] Inputs: `dir="auto"` on free-text fields; numeric/code/phone/email inputs forced `dir="ltr"`.
- [ ] Video player controls, PDF viewer, and QR screen are checked in RTL.
- [ ] Print layouts (reports, certificates, payroll control report) are checked in RTL.

## 5. Typography

- [ ] Latin: Inter (self-hosted). Arabic: **Noto Sans Arabic** (or IBM Plex Sans Arabic), self-hosted via `next/font/local`, applied with `:lang(ar)`.
- [ ] Arabic line-height is about +10% and the base size stays 16 px; check that truncation (`line-clamp`) does not cut diacritics.
- [ ] Font subsets: only the Latin + Arabic glyphs needed, to keep the Capacitor bundle small.

## 6. Translated outputs

- [ ] **Exports (CSV)**: headers and enum values in the exporter's language; dates `dd/MM/yyyy`; decimals follow the locale (fr/ar comma, en dot); `;` separator + UTF-8 BOM for all three (Excel opens Arabic correctly with the BOM).
- [ ] **Reports & payroll control report**: printed in the active language; the footer states language, generation time, and scope.
- [ ] **Certificates**: the language is chosen at print time: FR, EN, AR, or **bilingual FR/AR** (two columns, as is common in Tunisia). Templates exist per locale (`CertificateTemplate.body: LocalizedText`).
- [ ] **Assistant**: answer templates in 3 languages; intent keywords per language (e.g. `écarts` / `gaps` / `فوارق`); answers follow the active UI language.
- [ ] **Notifications**: rendered per viewer from key + params. Native local notifications (Capacitor) are rendered in the user's locale at scheduling time.

## 7. Demo data coverage

- [ ] All reference data has `fr` + `en` + `ar` (categories, leave types, KPI definitions, certificate templates, room names where generic, enum-like seed labels).
- [ ] Catalog: all 14 course titles, short descriptions, and objectives in 3 languages.
- [ ] Full lesson content (articles + quiz) in 3 languages for **HYG-100** and **SOF-100**; the other courses have FR content only, which demos the fallback badge.
- [ ] Seeded notifications, audit entries, and insights are stored as keys + params (render in any language).
- [ ] Persona default languages: P3 Karim → `ar`, P7 Yosra → `ar`, P10 Rami → `ar`, P8 Mehdi → `en`, P11 Salma → `en`, everyone else → `fr`. This shows three languages at once when switching personas.

## 8. Tests

- [ ] Unit: `i18n.parity.test.ts` (keys, placeholders, ICU validity across fr/en/ar), `localize.test.ts` (fallback rules), `format.test.ts` (dates, TND, percent, Arabic Western digits).
- [ ] Unit: Arabic plural forms for counts 0, 1, 2, 3, 11, 100 on key messages ("N apprenants", "N jours").
- [ ] Playwright: REC-01..05 run in `fr`. REC-03 and S7 (learner journey) also run in `ar`, and REC-04 also in `en`.
- [ ] Playwright screenshot pass of every route at 360 px in `ar` (RTL) as well as in `fr`.
- [ ] Lint rules from §2 and §4 pass.

## DoD — i18n

- [ ] `i18n:check` is green; no hard-coded user-visible string in `src/` (lint rule `no-literal-string` in JSX, with an allow-list for brand names).
- [ ] Switching language on any screen re-renders instantly in the right direction and keeps the scroll position and form state.
- [ ] A full persona tour in Arabic shows no mirrored-layout bugs, no un-isolated LTR fragments, and no untranslated keys.
