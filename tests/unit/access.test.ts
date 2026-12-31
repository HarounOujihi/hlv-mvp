import { readdirSync } from "node:fs";
import { join, sep } from "node:path";
import { describe, expect, it } from "vitest";
import { TEST_ACCOUNTS } from "@/data/seed";
import { can, rolesOf } from "@/domain/permissions";
import type { FeatureFlags, RoleKey, User } from "@/domain/types";
import { canAccess, NAV_ITEMS, ruleFor } from "@/features/nav/routes";

const FLAGS: FeatureFlags = { finance: false, assistant: true, qrAttendance: true, clientPortal: true };
const ROLES: RoleKey[] = ["group_admin", "executive", "site_manager", "hr_manager", "training_manager", "finance_manager", "employee", "trainer", "learner", "company_contact"];

function account(code: string): User {
  const acc = TEST_ACCOUNTS.find((a) => a.code === code);
  if (!acc) throw new Error(`missing test account ${code}`);
  // Permission checks only read `active` and `roleAssignments`.
  return { active: acc.active, roleAssignments: acc.roleAssignments } as Pick<User, "active" | "roleAssignments"> as User;
}

describe("test accounts", () => {
  it("cover every role with at least one active account", () => {
    for (const role of ROLES) {
      expect(TEST_ACCOUNTS.some((a) => a.active && rolesOf(account(a.code)).includes(role)), role).toBe(true);
    }
  });

  it("has 17 accounts and exactly one disabled (A16)", () => {
    expect(TEST_ACCOUNTS).toHaveLength(17);
    expect(TEST_ACCOUNTS.filter((a) => !a.active).map((a) => a.code)).toEqual(["A16"]);
  });
});

describe("site scope", () => {
  it("site managers only act on their own site", () => {
    expect(can(account("A3"), "session.read", "site_hm")).toBe(true);
    expect(can(account("A3"), "session.read", "site_ss")).toBe(false);
    expect(can(account("A4"), "leave.approve.site", "site_ss")).toBe(true);
    expect(can(account("A4"), "leave.approve.site", "site_hm")).toBe(false);
  });

  it("same role, narrower scope: HR Sousse never reaches Hammamet", () => {
    expect(can(account("A5"), "employee.read", "site_hm")).toBe(true);
    expect(can(account("A6"), "employee.read", "site_ss")).toBe(true);
    expect(can(account("A6"), "employee.read", "site_hm")).toBe(false);
    expect(can(account("A8"), "session.manage", "site_hm")).toBe(false);
  });

  it("group admin has no HR data unless delegated", () => {
    expect(can(account("A1"), "employee.read", "site_hm")).toBe(false);
    expect(can(account("A1"), "user.manage")).toBe(true);
    expect(can(account("A17"), "employee.read", "site_hm")).toBe(true);
  });

  it("a disabled account holds no permission", () => {
    expect(can(account("A16"), "leave.request_self")).toBe(false);
  });
});

describe("route access map", () => {
  it("maps every navigation entry", () => {
    for (const item of NAV_ITEMS) expect(ruleFor(item.href), item.href).toBeDefined();
  });

  it("covers every page under (app) with a rule (default-deny would otherwise lock it)", () => {
    const root = join(process.cwd(), "src/app/(app)");
    const pages = (readdirSync(root, { recursive: true }) as string[]).filter((p) => p.endsWith(`${sep}page.tsx`) || p === "page.tsx");
    expect(pages.length).toBeGreaterThan(40);
    for (const page of pages) {
      const route = `/${page.split(sep).slice(0, -1).join("/")}/`;
      expect(ruleFor(route), route).toBeDefined();
    }
  });

  it("denies unmapped paths by default", () => {
    expect(canAccess(account("A2"), "/secret-admin/", FLAGS)).toBe(false);
  });

  it.each([
    ["A12", "/me/leave/", true],
    ["A12", "/hr/employees/", false],
    ["A12", "/hr/payroll/period/", false],
    ["A11", "/teach/slot/", true],
    ["A11", "/me/leave/", false],
    ["A13", "/learn/lesson/", true],
    ["A13", "/training/sessions/", false],
    ["A15", "/client/", true],
    ["A15", "/learn/", false],
    ["A9", "/finance/", false],
    ["A2", "/dashboard/executive/", true],
    ["A3", "/dashboard/executive/", false],
    ["A1", "/settings/access/", true],
    ["A1", "/hr/employees/", false],
    ["A17", "/hr/employees/", true],
    ["A7", "/training/session/new/", true],
    ["A2", "/training/session/new/", false],
  ] as const)("%s → %s = %s", (code, path, expected) => {
    expect(canAccess(account(code), path, FLAGS)).toBe(expected);
  });

  it("feature flags gate their routes", () => {
    expect(canAccess(account("A9"), "/finance/", { ...FLAGS, finance: true })).toBe(true);
    expect(canAccess(account("A2"), "/assistant/", { ...FLAGS, assistant: false })).toBe(false);
  });
});
