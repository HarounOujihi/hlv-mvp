import path from "node:path";
import { defineConfig } from "@playwright/test";

// Screenshot capture for the client deck (not a test suite): `pnpm build` first, then
// `pnpm exec playwright test deck/capture.spec.ts --config deck/playwright.config.ts`.
// Each flow sets its own viewport (mobile 390×844 @2x, desktop 1440×900 @1.5x).
export default defineConfig({
  testDir: ".",
  timeout: 180_000,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:4173",
    locale: "fr-FR",
    timezoneId: "Africa/Tunis",
    // Native date/time inputs follow the browser process locale, not the context locale.
    launchOptions: { env: { ...process.env, LANG: "fr_FR.UTF-8", LANGUAGE: "fr", LC_ALL: "fr_FR.UTF-8" } },
  },
  webServer: {
    command: "pnpm exec serve out -l 4173 --no-clipboard",
    cwd: path.join(__dirname, ".."),
    url: "http://localhost:4173/login/",
    reuseExistingServer: true,
    timeout: 30_000,
  },
});
