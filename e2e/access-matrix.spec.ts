import { expect, test, type Page } from "@playwright/test";
import { TEST_ACCOUNTS, TEST_PASSWORD } from "../src/data/seed";
import type { FeatureFlags, User } from "../src/domain/types";
import { canAccess, ROUTE_RULES } from "../src/features/nav/routes";

// plans/04 §1a + route access map: every account × every mapped route must be allowed or
// forbidden exactly as the map says (mobile project only; the guard is layout-independent).
const FLAGS: FeatureFlags = { finance: false, assistant: true, qrAttendance: true, clientPortal: true };
const PATHS = [...new Set(ROUTE_RULES.map((r) => r.prefix))];

async function signIn(page: Page, email: string, password: string) {
  await page.goto("/login/");
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(password);
  await page.locator("form button[type=submit]").click();
}

test.describe("access matrix", () => {
  test.skip(({ isMobile }) => !isMobile, "layout-independent; run once");

  for (const acc of TEST_ACCOUNTS.filter((a) => a.active)) {
    test(`${acc.code} ${acc.email}`, async ({ page }) => {
      // canAccess only reads `active` and `roleAssignments`.
      const user = { active: true, roleAssignments: acc.roleAssignments } as Pick<User, "active" | "roleAssignments"> as User;
      await signIn(page, acc.email, TEST_PASSWORD);
      await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30_000 });
      for (const path of PATHS) {
        const allowed = canAccess(user, path, FLAGS);
        await page.goto(path);
        await expect(page.locator("main#main")).toBeVisible();
        const forbidden = page.getByTestId("forbidden");
        if (allowed) await expect(forbidden, `${acc.code} should open ${path}`).toHaveCount(0);
        else await expect(forbidden, `${acc.code} must be refused ${path}`).toBeVisible();
      }
    });
  }

  test("disabled account and wrong password are refused", async ({ page }) => {
    const disabled = TEST_ACCOUNTS.find((a) => !a.active);
    expect(disabled).toBeTruthy();
    await signIn(page, disabled?.email ?? "", TEST_PASSWORD);
    await expect(page.locator("form [role=alert]")).toBeVisible();
    await expect(page).toHaveURL(/\/login\/?$/);

    await signIn(page, "rh@hlv.tn", "wrong-password");
    await expect(page.locator("form [role=alert]")).toBeVisible();
    await expect(page).toHaveURL(/\/login\/?$/);
  });
});
