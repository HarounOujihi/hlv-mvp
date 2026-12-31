# 11 — Capacitor readiness & native packaging

Goal: the same `out/` static build runs in the browser **and** inside Capacitor (Android/iOS) with no code fork. Native capabilities go through `src/lib/platform/`, which has web implementations now and native ones later.

## 1. Web build constraints (already enforced in 01 §4)

- [ ] `output: 'export'`, `trailingSlash: true`, `images.unoptimized`
- [ ] No API routes, middleware, server actions, `cookies()`/`headers()`, or ISR
- [ ] Query-param detail routes; `useSearchParams` wrapped in `<Suspense>`
- [ ] Fonts and all assets are local (no CDN dependency at runtime)
- [ ] No `window`/`localStorage` access during module evaluation (SSR-safe guards for the build)

## 2. Platform adapter layer (`src/lib/platform/`)

| Adapter | Web (MVP) | Native (Capacitor) |
|---------|-----------|--------------------|
| `storage` | `localStorage` via zustand persist | `@capacitor/preferences` for small items; (later) `@capacitor-community/sqlite` for large data. The persist storage is swappable |
| `files.saveAndShare(name, blob)` | `<a download>` | `@capacitor/filesystem` + `@capacitor/share` |
| `files.pick()` | Bundled asset picker / `<input type=file>` | `@capawesome/capacitor-file-picker` or Camera |
| `scanner.scanQr()` | `BarcodeDetector` + `getUserMedia` when available, else the manual code input | `@capacitor-mlkit/barcode-scanning` |
| `haptics.tap()` | no-op | `@capacitor/haptics` |
| `notifications.local()` | In-app only | `@capacitor/local-notifications` (slot reminders) |
| `app.onBack()` | `history.back` | `@capacitor/app` `backButton` listener (Android) |
| `statusBar.setStyle()` | no-op | `@capacitor/status-bar`, always the light style (dark icons on a light background) |
| `device.language()` | `navigator.language` | `@capacitor/device` `getLanguageCode()`: seeds the initial locale (fr/en/ar, else fr) |
| `network.status()` | `navigator.onLine` | `@capacitor/network` |
| `device.info()` | UA-based | `@capacitor/device` |

- [ ] `platform/index.ts` exports `isNative()` (`Capacitor.isNativePlatform()`) and the adapter set. Features import the adapters only, never plugins directly.
- [ ] Each adapter has a typed interface plus a web implementation in the MVP. Native implementations are added in phase §3.
- [ ] Lint rule: forbid importing `@capacitor/*` outside `lib/platform/`.

## 3. Capacitor setup (after the web MVP is stable)

- [ ] `pnpm add @capacitor/core @capacitor/cli && npx cap init "HLV" "tn.hlv.app" --web-dir=out`
- [ ] `capacitor.config.ts`: `webDir: 'out'`, `server.androidScheme: 'https'`, splash/statusbar config
- [ ] `npx cap add android` / `npx cap add ios`
- [ ] Scripts: `cap:sync` = `pnpm build && npx cap sync`, `cap:android` = `npx cap open android`, `cap:ios` = `npx cap open ios`
- [ ] Install the plugins from §2 and implement the native adapters.
- [ ] App icons and splash (`@capacitor/assets` from a 1024 px source).
- [ ] Android: permissions (camera for QR, notifications), back button handling (closes the sheet, then goes back, then exits on the root with "Appuyer encore pour quitter").
- [ ] iOS: `NSCameraUsageDescription` in FR, safe areas verified on a notch device, status bar overlay.
- [ ] Keyboard: `@capacitor/keyboard` resize mode `body`; the sticky action bar stays visible above the keyboard.
- [ ] Deep links (later): `hlv://` or universal links mapping to query-param routes.
- [ ] Storage durability: the iOS WebView may evict localStorage, so move persistence to Preferences/SQLite before any real pilot.

## 4. Native smoke checklist (Android emulator + one physical device; iOS simulator)

- [ ] App launches into the splash, then `/login/`, offline (airplane mode).
- [ ] Persona login → navigate every bottom tab → hard relaunch keeps the session and data.
- [ ] Deep navigation to a detail page then Android back returns correctly.
- [ ] Trainer: open QR attendance → switch persona to the learner **on the same device** → scan the code shown before switching (or type it) → check-in recorded. Two phones don't share data in the MVP (README D-13). The camera scan itself is tested by scanning the trainer's QR displayed on a second screen (laptop browser).
- [ ] Export CSV opens the native share sheet; backup JSON can be saved and re-imported.
- [ ] Video lesson plays inline and resumes its position after the app goes to background.
- [ ] With OS dark mode on, the app stays light (no WebView auto-darkening); the status bar stays legible.
- [ ] Device language Arabic → the app starts in Arabic RTL; the Android back gesture and system UI still behave correctly in RTL.
- [ ] Arabic font renders offline (bundled), with no fallback-glyph boxes.
- [ ] No layout breaks under the notch or home indicator; keyboard doesn't cover inputs.

## DoD — Capacitor

- [ ] `pnpm cap:sync` succeeds; Android debug APK installs and passes the §4 smoke list.
- [ ] iOS simulator build passes the §4 smoke list (needs macOS/Xcode).
- [ ] No feature code imports a Capacitor plugin directly (lint passes).
