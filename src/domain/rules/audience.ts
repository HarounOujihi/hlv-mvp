// Announcement audiences (plans/15 §1). Pure functions over the DB.
import { rolesOf, sitesFor, type SiteScope } from "../permissions";
import type { Announcement, Audience, DB, Id, User } from "../types";

/** Sites a person belongs to: role scopes + employee site + learner site + trainer sites. */
export function userSites(db: DB, user: User): SiteScope {
  const out = new Set<Id>();
  for (const a of user.roleAssignments) {
    if (a.scope.sites === "all") return "all";
    for (const s of a.scope.sites) out.add(s);
  }
  const emp = user.employeeId ? db.employees[user.employeeId] : undefined;
  if (emp) out.add(emp.siteId);
  const lrn = user.learnerId ? db.learners[user.learnerId] : undefined;
  if (lrn) out.add(lrn.siteId);
  const trn = user.trainerId ? db.trainers[user.trainerId] : undefined;
  for (const s of trn?.siteIds ?? []) out.add(s);
  const company = user.companyId ? db.companies[user.companyId] : undefined;
  if (company) out.add(company.siteId);
  return out;
}

export function inAudience(db: DB, user: User, audience: Audience): boolean {
  if (!user.active) return false;
  if (audience.roles !== "all") {
    const roles = rolesOf(user);
    if (!audience.roles.some((r) => roles.includes(r))) return false;
  }
  if (audience.sites !== "all") {
    const mine = userSites(db, user);
    if (mine !== "all" && !audience.sites.some((s) => mine.has(s))) return false;
  }
  if (audience.departmentKinds?.length) {
    const emp = user.employeeId ? db.employees[user.employeeId] : undefined;
    const kind = emp ? db.departments[emp.departmentId]?.kind : undefined;
    if (!kind || !audience.departmentKinds.includes(kind)) return false;
  }
  return true;
}

export function recipients(db: DB, audience: Audience): User[] {
  return Object.values(db.users).filter((u) => inAudience(db, u, audience));
}

/** A publisher may only target sites inside their `announcement.publish` scope. */
export function canTarget(user: User, audience: Audience): boolean {
  const scope = sitesFor(user, "announcement.publish");
  if (scope === "all") return true;
  if (audience.sites === "all") return false;
  return audience.sites.length > 0 && audience.sites.every((s) => scope.has(s));
}

/** Publishers in scope manage (see stats, edit, archive) an announcement they did not write. */
export function canManage(user: User, ann: Announcement): boolean {
  return ann.authorId === user.id || canTarget(user, ann.audience);
}

export function isLive(ann: Announcement, nowMs: number): boolean {
  return ann.status === "published" && (!ann.expiresAt || Date.parse(ann.expiresAt) > nowMs);
}

/** Feed visibility: live and in the audience, or manageable by the user (any status). */
export function canSee(db: DB, user: User, ann: Announcement, nowMs: number): boolean {
  if (canManage(user, ann)) return true;
  return isLive(ann, nowMs) && inAudience(db, user, ann.audience);
}
