import type { DB } from "@/domain/types";
import { createRng } from "@/lib/rng";
import { buildTestUsers } from "./accounts";
import { buildAnnouncements } from "./announcements";
import { buildB2BRequests, buildCompanies } from "./b2b";
import { buildCatalog } from "./catalog";
import { emptyDb, type SeedCtx } from "./ctx";
import { buildAudit, buildNotifications } from "./history";
import { buildEmployees, buildLeaveTypes } from "./hr";
import { buildLeave } from "./leave";
import { buildLearning } from "./lms";
import { buildOrg } from "./org";
import { buildOutcomes } from "./outcomes";
import { buildPayroll } from "./payroll";
import { buildAttendance, buildSessions } from "./sessions";
import { buildSteering } from "./steering";
import { buildTimeEntries } from "./time";
import { buildLearners, buildRooms, buildTrainers } from "./training";

export { TEST_ACCOUNTS, TEST_PASSWORD, type TestAccount, type TestAccountFamily } from "./accounts";

export const SEED_VERSION = 1;
export const DEMO_NOW_ISO = "2027-01-15T09:30:00+01:00";

/** Pure, deterministic demo database (single PRNG seeded with "hlv-2027"). */
export function buildSeed(): DB {
  const ctx: SeedCtx = { rng: createRng("hlv-2027"), db: emptyDb(SEED_VERSION, Date.parse(DEMO_NOW_ISO)), holidays: new Set() };
  buildOrg(ctx);
  buildTestUsers(ctx);
  buildEmployees(ctx);
  buildLeaveTypes(ctx);
  const leaveDays = buildLeave(ctx);
  buildTimeEntries(ctx, leaveDays);
  buildPayroll(ctx, leaveDays);
  buildCatalog(ctx);
  buildRooms(ctx);
  buildTrainers(ctx);
  buildCompanies(ctx);
  buildLearners(ctx);
  const plan = buildSessions(ctx);
  buildAttendance(ctx, plan);
  buildLearning(ctx, plan);
  buildOutcomes(ctx);
  buildB2BRequests(ctx);
  buildSteering(ctx);
  buildAnnouncements(ctx);
  buildAudit(ctx);
  buildNotifications(ctx);
  return ctx.db;
}
