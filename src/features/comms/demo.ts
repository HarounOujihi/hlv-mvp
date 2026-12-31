"use client";

import { appendAudit, appendNotification, newId } from "@/data/actions";
import { useSession } from "@/data/session";
import { getDB, mutateDB } from "@/data/store";
import { rolesOf } from "@/domain/permissions";
import type { Announcement, AnnouncementCategory, Audience, DB, Id, LocalizedText, MessageRef, Notification, RoleKey, User } from "@/domain/types";
import { nowISO } from "@/lib/clock";
import { publishInDraft } from "./publish";

// Demo tooling (plans/15 §4): the simulator page and the `window.hlvDemo` console script
// both go through these functions, so notifications behave exactly like real ones.

/** `email` | `user:<id>` | `role:<RoleKey>` | `site:<siteId>` | `all` */
export type DemoTarget = string;

export function resolveTarget(db: DB, to: DemoTarget): User[] {
  const users = Object.values(db.users).filter((u) => u.active);
  if (to === "all") return users;
  if (to.startsWith("user:")) return users.filter((u) => u.id === to.slice(5));
  if (to.startsWith("role:")) return users.filter((u) => rolesOf(u).includes(to.slice(5) as RoleKey));
  if (to.startsWith("site:")) {
    const site = to.slice(5);
    return users.filter((u) => {
      const emp = u.employeeId ? db.employees[u.employeeId] : undefined;
      const lrn = u.learnerId ? db.learners[u.learnerId] : undefined;
      const trn = u.trainerId ? db.trainers[u.trainerId] : undefined;
      return emp?.siteId === site || lrn?.siteId === site || !!trn?.siteIds.includes(site) || u.roleAssignments.some((a) => a.scope.sites !== "all" && a.scope.sites.includes(site));
    });
  }
  return users.filter((u) => u.email.toLowerCase() === to.trim().toLowerCase());
}

export type TemplateId =
  | "leaveSubmitted" | "leaveApproved" | "slotReminder" | "lowFill" | "certificateIssued"
  | "payrollValidated" | "b2bRequest" | "kpiAlert" | "custom";

export interface NotifyTemplate {
  id: TemplateId;
  title: MessageRef;
  body: MessageRef;
  link: string;
  severity: Notification["severity"];
}

export const NOTIFY_TEMPLATES: NotifyTemplate[] = [
  { id: "leaveSubmitted", title: { key: "notifications.leaveSubmittedTitle" }, body: { key: "notifications.leaveSubmittedBody", params: { name: "Ines Khelifi", days: 2, start: "25/01/2027", end: "26/01/2027" } }, link: "/validations/", severity: "info" },
  { id: "leaveApproved", title: { key: "notifications.leaveApprovedTitle" }, body: { key: "notifications.leaveApprovedBody", params: { start: "25/01/2027", end: "26/01/2027" } }, link: "/me/leave/", severity: "info" },
  { id: "slotReminder", title: { key: "notifications.attendanceDueTitle", params: { time: "14:00" } }, body: { key: "notifications.attendanceDueBody", params: { course: "SOF-100", room: "Salle 2" } }, link: "/teach/", severity: "warning" },
  { id: "lowFill", title: { key: "notifications.lowFillTitle", params: { code: "SEC-110-HM" } }, body: { key: "notifications.lowFillBody", params: { count: 5, min: 8, date: "25/01/2027" } }, link: "/training/sessions/", severity: "warning" },
  { id: "certificateIssued", title: { key: "notifications.certificateIssuedTitle" }, body: { key: "notifications.certificateIssuedBody", params: { number: "HLV-HM-2027-0042", course: "HYG-100" } }, link: "/learn/certificates/", severity: "info" },
  { id: "payrollValidated", title: { key: "notifications.payrollValidatedTitle", params: { month: "01/2027" } }, body: { key: "notifications.payrollValidatedBody", params: { site: "HLV Sousse", month: "01/2027" } }, link: "/hr/payroll/", severity: "info" },
  { id: "b2bRequest", title: { key: "notifications.b2bRequestNewTitle" }, body: { key: "notifications.b2bRequestNewBody", params: { company: "Hôtel Jasmin Bleu", headcount: 12 } }, link: "/training/b2b/", severity: "info" },
  { id: "kpiAlert", title: { key: "notifications.kpiAlertTitle", params: { count: 3 } }, body: { key: "notifications.kpiAlertBody" }, link: "/dashboard/executive/", severity: "critical" },
];

export interface DemoNotifyInput {
  to: DemoTarget;
  template?: TemplateId;
  /** For `custom` (or console use): plain text or text per language. */
  title?: string | LocalizedText;
  body?: string | LocalizedText;
  link?: string;
  severity?: Notification["severity"];
}

function currentActor(db: DB): User | null {
  const id = useSession.getState().userId;
  return id ? (db.users[id] ?? null) : null;
}

const asText = (v: string | LocalizedText | undefined): LocalizedText => (typeof v === "string" ? { fr: v } : (v ?? { fr: "" }));

/** Deliver a notification to every user matching `to`. Returns the number of recipients. */
export function sendDemoNotification(input: DemoNotifyInput): number {
  const db = getDB();
  const users = resolveTarget(db, input.to);
  if (!users.length) return 0;
  const tpl = NOTIFY_TEMPLATES.find((t) => t.id === input.template);
  const title: MessageRef = tpl && input.template !== "custom" ? tpl.title : { key: "comms.notif.customTitle", params: { text: asText(input.title) } };
  const body: MessageRef = tpl && input.template !== "custom" ? tpl.body : { key: "comms.notif.customBody", params: { text: asText(input.body ?? input.title) } };
  mutateDB((d) => {
    for (const u of users) {
      appendNotification(d, { userId: u.id, type: "demo", title, body, link: input.link ?? tpl?.link ?? "/notifications/", severity: input.severity ?? tpl?.severity ?? "info" });
    }
    appendAudit(d, currentActor(db), { action: "notification.simulate", entityType: "notification", meta: { to: input.to, template: input.template ?? "custom", recipients: users.length } });
  });
  return users.length;
}

export interface DemoAnnounceInput {
  title: string | LocalizedText;
  body?: string | LocalizedText;
  category?: AnnouncementCategory;
  sites?: Audience["sites"];
  roles?: Audience["roles"];
  pinned?: boolean;
  requireAck?: boolean;
  authorId?: Id;
}

/** Publish an announcement immediately (fan-out notifications included). Returns its id. */
export function demoAnnounce(input: DemoAnnounceInput): Id {
  const db = getDB();
  const author = (input.authorId && db.users[input.authorId]) || currentActor(db) || Object.values(db.users).find((u) => u.testAccountCode === "A1");
  const id = newId("ann");
  const at = nowISO();
  mutateDB((d) => {
    const ann: Announcement = {
      id,
      title: asText(input.title),
      body: asText(input.body ?? input.title),
      category: input.category ?? "info",
      priority: input.category === "urgent" ? "important" : "normal",
      pinned: !!input.pinned,
      audience: { sites: input.sites ?? "all", roles: input.roles ?? "all" },
      authorId: author?.id ?? "",
      siteId: Array.isArray(input.sites) && input.sites.length === 1 ? (input.sites[0] ?? null) : null,
      status: "draft",
      requireAck: !!input.requireAck,
      reads: {},
      acks: {},
      reactions: {},
      createdAt: at,
    };
    d.announcements[id] = ann;
    const count = publishInDraft(d, id, at);
    appendAudit(d, author ?? null, { action: "announcement.publish", entityType: "announcement", entityId: id, siteId: ann.siteId ?? undefined, meta: { recipients: count, demo: true } });
  });
  return id;
}

const timers = new Set<number>();

/** Scripted sequence (~60 s) so pop-ups can be shown live to an audience. */
export function runDemoScenario(targetUserId: Id): void {
  for (const t of timers) window.clearTimeout(t);
  timers.clear();
  const to = `user:${targetUserId}`;
  const steps: [number, () => void][] = [
    [0, () => demoAnnounce({
      title: { fr: "Bienvenue dans la démonstration HLV", en: "Welcome to the HLV demo", ar: "مرحبًا بكم في عرض منصة HLV" },
      body: { fr: "Les notifications arrivent en temps réel sur tous les onglets ouverts.", en: "Notifications arrive in real time on every open tab.", ar: "تصل الإشعارات في الوقت الفعلي إلى كل علامات التبويب المفتوحة." },
      category: "celebration",
    })],
    [10, () => sendDemoNotification({ to, template: "leaveApproved" })],
    [20, () => sendDemoNotification({ to, template: "slotReminder" })],
    [32, () => sendDemoNotification({ to, template: "certificateIssued" })],
    [45, () => sendDemoNotification({ to, template: "kpiAlert" })],
    [58, () => demoAnnounce({
      title: { fr: "Coupure d'eau à 15:00 — site de Hammamet", en: "Water cut at 15:00 — Hammamet site", ar: "انقطاع الماء على الساعة 15:00 — موقع الحمامات" },
      body: { fr: "Les cuisines pédagogiques seront fermées de 15:00 à 16:30.", en: "Training kitchens will be closed from 15:00 to 16:30.", ar: "ستُغلق المطابخ التعليمية من 15:00 إلى 16:30." },
      category: "urgent",
      sites: ["site_hm"],
      pinned: true,
    })],
  ];
  for (const [sec, fn] of steps) timers.add(window.setTimeout(fn, sec * 1000));
}

export interface HlvDemoApi {
  notify: (input: DemoNotifyInput) => number;
  announce: (input: DemoAnnounceInput) => Id;
  scenario: (userEmail?: string) => void;
  templates: TemplateId[];
  help: string;
}

/** `window.hlvDemo` for presenters (browser console). */
export function installDemoApi(): void {
  const api: HlvDemoApi = {
    notify: sendDemoNotification,
    announce: demoAnnounce,
    scenario: (userEmail) => {
      const db = getDB();
      const target = userEmail ? resolveTarget(db, userEmail)[0] : currentActor(db);
      if (target) runDemoScenario(target.id);
    },
    templates: NOTIFY_TEMPLATES.map((t) => t.id),
    help: `hlvDemo.notify({ to: "rh@hlv.tn" | "role:trainer" | "site:site_hm" | "all", template?: "leaveApproved" | …, title?, body?, link?, severity? })
hlvDemo.announce({ title, body?, category?: "info"|"event"|"hr"|"training"|"urgent"|"celebration", sites?: "all" | ["site_hm"], roles?: "all" | ["employee"], pinned?, requireAck? })
hlvDemo.scenario(email?)  — scripted 60 s sequence of live pop-ups`,
  };
  (window as unknown as { hlvDemo: HlvDemoApi }).hlvDemo = api;
}
