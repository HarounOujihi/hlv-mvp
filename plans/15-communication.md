# 15 — Communication: announcements timeline + live notifications

Two capabilities requested for the MVP:
1. **Announcements ("Fil d'actualité")**: the administration (or a manager) posts news and every targeted person (all staff, one site, one department, some roles, learners…) sees it in a timeline.
2. **Notifications that visibly work in the demo**: real-time in-app pop-ups, a badge, optional system (browser) notifications, automatic reminders driven by the demo clock, and a **simulator** to fire any notification on demand.

## 1. Data model (`src/domain/types.ts`)

- [ ] **Announcement**: `id`, `title: LocalizedText`, `body: LocalizedText` (markdown), `category: info|event|hr|training|urgent|celebration`, `priority: normal|important`, `pinned`, `audience: Audience`, `authorId`, `siteId: Id | null` (site of the author's scope; null = group-wide), `status: draft|scheduled|published|archived`, `scheduledFor?`, `publishedAt?`, `expiresAt?`, `requireAck`, `event?: { date, start?, end?, location: LocalizedText }`, `reads: Record<UserId, ISODateTime>`, `acks: Record<UserId, ISODateTime>`, `reactions: Record<UserId, "like"|"celebrate"|"thanks">`, `createdAt`.
- [ ] **Audience**: `{ sites: "all" | Id[]; roles: "all" | RoleKey[]; departmentKinds?: DepartmentKind[] }`. Recipients are resolved at read and publish time (`domain/rules/audience.ts`): active users holding one of the roles whose site (employee site, learner site, trainer sites, role-scope sites) intersects the sites, and, when `departmentKinds` is set, only employees of those departments.
- [ ] **Notification** gains `dedupeKey?` so automatic reminders are created only once.
- [ ] `DB.announcements`.

## 2. Permissions & routes

| Permission | Roles |
|---|---|
| `announcement.read` | every active account |
| `announcement.publish` | group_admin (all), executive (all), site_manager (own site), hr_manager (scope), training_manager (scope) |
| `notification.simulate` | group_admin, executive (demo tools) |

- [ ] Publishers can target only sites inside their `announcement.publish` scope; group-wide (`sites: "all"`) requires an all-sites scope.
- [ ] Routes: `/news/` (feed, any account), `/news/view/?id=` (detail; the account must be in the audience or be the author/a publisher in scope), `/news/new/?id=` (compose/edit; `announcement.publish`), `/settings/notify/` (simulator; `notification.simulate`).
- [ ] Nav: "Actualités" in "Mon espace" for everyone, and in the mobile bottom tabs for employee, trainer and learner.

## 3. Announcements timeline (`/news/`)

- [ ] Timeline grouped by day ("Aujourd'hui", "Hier", date). Pinned and urgent items sit on top in a highlighted strip.
- [ ] Card: category chip + colour, author avatar + role, site chip or "Tout le groupe", relative time, title, excerpt (markdown), event block (date, time, place, "Ajouter au calendrier" .ics download), reactions bar (like/celebrate/thanks with counts), "J'ai lu et compris" button when `requireAck`, unread dot.
- [ ] Opening a card marks it read (`reads[userId]`).
- [ ] Filters: chips per category + "Non lus"; search.
- [ ] Authors and publishers see stats on their posts: reach (recipients), read %, ack % with the list of who hasn't acknowledged, and can edit/archive/pin.
- [ ] Compose (mobile stepper / desktop two-pane with live preview): title + body with `LocalizedTextInput` (FR required; EN/AR optional, with fallback to FR), category, priority, pin, require-ack, event fields, audience picker (sites in scope, roles, department kinds) with a **live recipient count and preview list**, publish now / schedule (date-time on the demo clock) / save draft.
- [ ] Publishing creates one notification per recipient (`news.notif.*` keys) and an audit entry. Urgent items use `severity: critical`.
- [ ] Expired items drop off the feed and stay visible to their authors.

## 4. Live notifications

- [ ] **NotificationCenter** (in the app shell): watches the shared store; any new notification for the signed-in account shows a toast (title, body, "Ouvrir" action) and, when the tab is hidden and the user has granted permission, a **system notification** (Web Notifications API via `lib/platform`; Capacitor Local Notifications later). Works across tabs through the cross-tab sync, so a post in tab A pops up in tab B.
- [ ] `/me/`: toggle "Notifications du système" (asks for browser permission and stores the preference per device).
- [ ] **Scheduler** (runs every 15 s in every open tab; idempotent through `dedupeKey`):
  - [ ] publishes scheduled announcements whose `scheduledFor ≤ now()` and notifies their audience;
  - [ ] "Séance dans 60 min — présence à saisir" to the trainer of each scheduled slot starting within 60 minutes;
  - [ ] "Demande de congé en attente depuis plus de 48 h" to the current approver.
- [ ] **Simulator** (`/settings/notify/`): pick a target (one account, a role, a site, or everyone), pick a template (leave submitted/approved, slot reminder, low-fill session, certificate issued, payroll step, B2B request, new announcement, custom text in three languages), severity, and an optional delay (now / +10 s / +30 s on the demo clock). Plus "Rejouer le scénario de démo", which fires a scripted sequence over about 60 seconds (announcement → leave approval → slot reminder → certificate) to show pop-ups live.
- [ ] **Console script** for presenters: `window.hlvDemo.notify({ to: "rh@hlv.tn" | "role:trainer" | "site:site_hm" | "all", title, body, link, severity })`, `window.hlvDemo.announce({...})`, `window.hlvDemo.scenario()`. Available in demo mode only.

## 5. Demo data

- [ ] About 12 announcements from Oct 2026 to Jan 2027 covering every category: group-wide welcome note, HM-only kitchen hygiene reminder (requireAck), SS language-lab opening (event), HR payroll calendar (roles: employees), training newsletter (learners + trainers), an urgent water-cut notice at HM today (pinned), the 14/01 holiday, and one announcement **scheduled for 15/01/2027 10:00** so the scheduler publishes it live during the demo. Each has a realistic read/ack/reaction spread. Content is in FR/EN/AR.
- [ ] Notifications that link to these announcements.

## 6. Tests

- [ ] Unit: audience resolution (site/role/department filters, learners and trainers, disabled accounts excluded), publisher scope guard, scheduler idempotence (`dedupeKey`), notification fan-out count.
- [ ] e2e: A1 posts an HM-only announcement → A3 (HM) sees it and gets a toast; A4 (SS) does not; read/ack counters update for the author.

## DoD

- [ ] A post in tab A shows as a toast in tab B (another account in the audience) within about 2 seconds, and appears in B's feed and bell.
- [ ] The scheduled 10:00 announcement publishes by itself when the demo clock passes 10:00.
- [ ] The simulator and the console script deliver to the chosen target only.
