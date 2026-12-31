# HLV — Plateforme multi-sites (MVP)

Mobile-first demo of the HLV × ITgate platform: multi-site organisation, HR (time clock, leave, payroll variables), training back-office, integrated LMS (trainer and learner portals), dashboards, assistant, announcements and live notifications. French, English and Arabic (RTL). Light theme only.

No backend: data is a deterministic seed held in the browser (only changes are stored, as a diff, in `localStorage`). The app is a Next.js **static export**, ready to be wrapped with Capacitor.

## Run

```bash
pnpm install
pnpm dev                 # http://localhost:3000
pnpm build               # static export to out/
pnpm start:static        # serve out/ on http://localhost:4173
```

Checks: `pnpm typecheck`, `pnpm lint`, `pnpm test` (unit), `pnpm test:e2e` (Playwright, against `out/` — run `pnpm build` first).

## Test accounts

Password for every account: **`Demo@2027`**. The full list (17 accounts, every role, scoped variants, a disabled account) is on the login screen under "Voir les comptes de test" (`/login/accounts/`) and in `plans/04-auth-rbac-audit.md` §1a.

| Account | Role |
|---|---|
| `admin@hlv.tn` | Group admin |
| `dg@hlv.tn` | Executive management |
| `site.hammamet@hlv.tn` / `site.sousse@hlv.tn` | Site managers |
| `rh@hlv.tn` / `formation@hlv.tn` | HR / training managers |
| `yosra.hammami@hlv.tn` | Trainer + employee |
| `ines.khelifi@hlv.tn` | Employee |
| `rami.ferchichi@hlv.tn` | Learner |
| `walid.sassi@jasminbleu.tn` | B2B company contact |

## Demo tips

- Demo clock starts at **Friday 15/01/2027 09:30** and ticks; an announcement is scheduled to publish itself at 10:00.
- Live notifications: open two tabs with two accounts — a post or action in one pops up in the other. Simulator: `/settings/notify/`; console: `hlvDemo.help`.
- Reset everything: user menu → "Réinitialiser la démo".

## Docs

Plans and checklists: [`plans/`](plans/README.md).
