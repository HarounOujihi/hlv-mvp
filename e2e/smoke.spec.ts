import { expect, test, type BrowserContext, type Locator, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { buildSeed, TEST_ACCOUNTS, TEST_PASSWORD } from "../src/data/seed";
import { lessonsOfCourse } from "../src/domain/rules/training";
import type { Quiz } from "../src/domain/types";
import common from "../src/messages/fr/common.json";
import enums from "../src/messages/fr/enums.json";
import lms from "../src/messages/fr/lms.json";
import org from "../src/messages/fr/org.json";
import training from "../src/messages/fr/training.json";

// Core flows driven through the UI against the static export (plans/12). Every account runs in
// French (the per-tab session locale is pinned before each navigation) so labels come from fr/*.json.
const SEED = buildSeed();
const SESSION_KEY = "hlv-session";
const DB_KEY = "hlv-db";

const account = (code: string) => {
  const a = TEST_ACCOUNTS.find((x) => x.code === code);
  if (!a) throw new Error(`unknown account ${code}`);
  return a;
};

/** ICU-free placeholder substitution for simple messages (`{name}`). */
const fmt = (msg: string, params: Record<string, string | number>) => msg.replace(/\{(\w+)\}/g, (m, k: string) => (k in params ? String(params[k]) : m));
const pct = (ratio: number) => new RegExp(new Intl.NumberFormat("fr", { style: "percent" }).format(ratio).replace(/\s/g, "\\s?"));
const exact = (s: string) => new RegExp(`^${s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\*?$`);

// ───────────── Page plumbing ─────────────

let pageErrors: string[] = [];
test.beforeEach(() => {
  pageErrors = [];
});
test.afterEach(() => {
  expect(pageErrors, "uncaught page errors").toEqual([]);
});

/** A tab with its own (sessionStorage) session: logged out at first, always French. */
async function newTab(context: BrowserContext): Promise<Page> {
  const page = await context.newPage();
  page.on("pageerror", (e) => pageErrors.push(`${page.url()}: ${e.message}`));
  await page.addInitScript((key) => {
    const raw = sessionStorage.getItem(key);
    const s = raw ? (JSON.parse(raw) as { state: Record<string, unknown>; version: number }) : { state: { userId: null, activeRole: null, activeSiteId: "all" }, version: 0 };
    if (s.state.locale !== "fr") {
      s.state.locale = "fr";
      sessionStorage.setItem(key, JSON.stringify(s));
    }
  }, SESSION_KEY);
  return page;
}

async function openAs(context: BrowserContext, code: string): Promise<Page> {
  const page = await newTab(context);
  await page.goto("/login/");
  await page.locator("#email").fill(account(code).email);
  await page.locator("#password").fill(TEST_PASSWORD);
  await page.locator("form button[type=submit]").click();
  await page.waitForURL(/\/home\/$/);
  return page;
}

/** Innermost element of `selector` containing `text` and `inner`. */
function cardWith(page: Page, text: string | RegExp, inner: Locator, selector = "div"): Locator {
  return page.locator(selector).filter({ hasText: text }).filter({ has: inner }).last();
}

/** A1 re-anchors the shared demo clock (`/settings/demo/`); every tab follows through storage sync. */
async function setDemoClock(admin: Page, date: string, time: string) {
  await admin.goto("/settings/demo/");
  await admin.getByLabel(exact(org.demo.date)).fill(date);
  await admin.getByLabel(exact(org.demo.time)).fill(time);
  await admin.getByRole("button", { name: org.demo.applyDate, exact: true }).click();
  await expect(admin.getByText(org.demo.dateApplied.split("{")[0] ?? "").first()).toBeVisible();
}

// ───────────── LMS helpers ─────────────

async function answerQuiz(page: Page, quiz: Quiz) {
  await page.getByRole("button", { name: lms.learn.quiz.start }).click();
  for (const [i, q] of quiz.questions.entries()) {
    const role = q.type === "multiple" ? "checkbox" : "radio";
    for (const optId of q.correct) {
      const label = q.options.find((o) => o.id === optId)?.label.fr ?? optId;
      await page.getByRole(role, { name: label, exact: true }).click();
    }
    const last = i === quiz.questions.length - 1;
    await page.getByRole("button", { name: last ? lms.learn.quiz.submit : lms.learn.quiz.next, exact: true }).click();
  }
  await expect(page.getByText(lms.learn.quiz.passed)).toBeVisible();
  await expect(page.getByText("100%").first()).toBeVisible();
}

/** Complete one lesson the way a learner does (button, scrubbing the video, or the quiz). */
async function completeLesson(page: Page, enrollmentId: string, lessonId: string) {
  const lesson = SEED.lessons[lessonId];
  if (!lesson) throw new Error(`unknown lesson ${lessonId}`);
  await page.goto(`/learn/lesson/?enrollment=${enrollmentId}&lesson=${lessonId}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(lesson.title.fr);
  const content = lesson.content;
  if (content.kind === "quiz") {
    const quiz = SEED.quizzes[content.quizId];
    if (!quiz) throw new Error(`unknown quiz ${content.quizId}`);
    await answerQuiz(page, quiz);
  } else if (content.kind === "video") {
    // Scrub to the end of the video, as a learner dragging the progress bar.
    await page.locator("video").evaluate((v: HTMLVideoElement) => {
      const { promise, resolve } = Promise.withResolvers<void>();
      const seek = () => {
        v.currentTime = v.duration * 0.95;
        resolve();
      };
      if (v.readyState >= 1) seek();
      else v.addEventListener("loadedmetadata", seek, { once: true });
      return promise;
    });
  } else if (content.kind === "article") {
    // Articles complete once read to the end.
    await page.getByText(lms.learn.lesson.endOfArticle).scrollIntoViewIfNeeded();
  } else {
    await page.getByRole("button", { name: lms.learn.lesson.markDone }).click();
  }
  await expect(page.getByText(lms.learn.lesson.done, { exact: true }).first()).toBeVisible();
}

const metric = (page: Page, label: string) => page.getByText(label, { exact: true }).locator("xpath=following-sibling::div[1]");

// ───────────── 1. REC-03 ─────────────

test("REC-03: create a session, enrol, take attendance over 3 slots, close with a certificate", async ({ context }) => {
  test.slow();
  const T = training;
  const course = SEED.courses["crs_sof100"];
  const site = SEED.sites["site_ss"];
  const mehdi = SEED.trainers["trn_ext_01"];
  const salma = SEED.learners["lrn_ss_001"];
  if (!course || !site || !mehdi || !salma) throw new Error("seed changed");
  const mehdiName = `${mehdi.firstName} ${mehdi.lastName}`;
  const salmaName = `${salma.firstName} ${salma.lastName}`;
  const other = { first: "Test", last: "Absent", phone: "+216 20 000 111" };
  const otherName = `${other.first} ${other.last}`;

  // ── A7 creates the session with the stepper
  const mgr = await openAs(context, "A7");
  await mgr.goto("/training/session/new/");
  const next = mgr.getByRole("button", { name: common.actions.next });
  await mgr.getByPlaceholder(T.catalog.search).fill(course.code);
  await mgr.getByRole("button", { name: new RegExp(course.code) }).click();
  await next.click();

  await mgr.getByRole("button", { name: new RegExp(site.name.fr) }).click();
  await mgr.getByLabel(exact(T.new.capacity)).fill("12");
  await mgr.getByRole("button", { name: /^Salle 2\b/ }).click();
  await next.click();

  const lead = mgr.getByRole("button", { name: T.new.lead, exact: true });
  await cardWith(mgr, mehdiName, lead).getByRole("button", { name: T.new.lead, exact: true }).click();
  await expect(cardWith(mgr, mehdiName, lead).getByRole("button", { name: T.new.lead, exact: true })).toHaveClass(/bg-brand|primary/);
  await next.click();

  await mgr.getByLabel(exact(T.new.startDate)).and(mgr.locator("input[type=date]")).fill("2027-01-26");
  const weekday = new Intl.DateTimeFormat("fr", { weekday: "short", timeZone: "Africa/Tunis" });
  for (let w = 1; w <= 6; w++) {
    const day = weekday.format(new Date(Date.UTC(2027, 0, 3 + w, 12)));
    const btn = mgr.getByRole("button", { name: day, exact: true });
    const wanted = w >= 2 && w <= 4; // Tue, Wed, Thu
    if ((await btn.getAttribute("aria-pressed")) !== String(wanted)) await btn.click();
    await expect(btn).toHaveAttribute("aria-pressed", String(wanted));
  }
  await mgr.getByRole("button", { name: T.new.generate }).click();
  const slotDates = mgr.getByRole("textbox", { name: common.labels.date, exact: true }).or(mgr.locator(`input[type=date][aria-label="${common.labels.date}"]`));
  await expect(slotDates).toHaveCount(3);
  for (const [i, d] of ["2027-01-26", "2027-01-27", "2027-01-28"].entries()) await expect(slotDates.nth(i)).toHaveValue(d);
  await next.click();

  // Conflicts: Mehdi's morning slot in Hammamet leaves enough travel time; Salle 2 is free.
  await expect(mgr.getByText(T.conflict.noneTitle)).toBeVisible();
  await expect(next).toBeEnabled();
  await next.click();

  await mgr.getByRole("button", { name: T.new.saveOpen }).click();
  await mgr.waitForURL(/\/training\/session\/\?id=/);
  const sessionId = new URL(mgr.url()).searchParams.get("id") ?? "";
  expect(sessionId).not.toBe("");
  await expect(mgr.getByRole("heading", { level: 1 })).toHaveText(course.title.fr);
  await expect(mgr.getByText(T.session.enrollmentOpen, { exact: true }).last()).toBeVisible();

  // ── Enrol Salma + quick-create a learner
  await mgr.getByRole("tab", { name: new RegExp(T.session.tabs.participants) }).click();
  await mgr.getByRole("button", { name: T.participants.add }).click();
  const addSheet = mgr.getByRole("dialog");
  await addSheet.getByPlaceholder(T.learners.search).fill(salma.firstName);
  await addSheet.getByRole("button", { name: new RegExp(salmaName) }).click();
  await addSheet.getByRole("button", { name: T.participants.enroll, exact: true }).click();
  await expect(mgr.getByRole("link", { name: salmaName })).toBeVisible();

  await mgr.getByRole("button", { name: T.learners.quickCreate }).click();
  const createSheet = mgr.getByRole("dialog");
  await createSheet.getByLabel(exact(common.labels.firstName)).fill(other.first);
  await createSheet.getByLabel(exact(common.labels.lastName)).fill(other.last);
  await createSheet.getByLabel(exact(common.labels.phone)).fill(other.phone);
  await createSheet.getByRole("button", { name: common.actions.create, exact: true }).click();
  await expect(mgr.getByRole("link", { name: otherName })).toBeVisible();

  // ── Salma follows the course online (lessons + final quiz)
  const learner = await openAs(context, "A14");
  await learner.goto("/learn/courses/");
  await learner
    .getByRole("link")
    .filter({ hasText: course.title.fr })
    .filter({ hasNotText: enums.enrollmentStatus.completed })
    .click();
  await learner.waitForURL(/\/learn\/course\/\?enrollment=/);
  const enrollmentId = new URL(learner.url()).searchParams.get("enrollment") ?? "";
  for (const lesson of lessonsOfCourse(SEED, course.id)) await completeLesson(learner, enrollmentId, lesson.id);
  await learner.goto(`/learn/course/?enrollment=${enrollmentId}`);
  await expect(metric(learner, lms.learn.course.bestScore)).toHaveText("100%");

  // ── Each day at 14:05: Mehdi starts the slot, takes the roll call, closes it
  const admin = await openAs(context, "A1");
  const trainer = await openAs(context, "A11");
  const toggle = (name: string) => trainer.getByRole("button", { name: fmt(lms.teach.slot.toggleFor, { name }) });
  for (const [day, date] of ["2027-01-26", "2027-01-27", "2027-01-28"].entries()) {
    await setDemoClock(admin, date, "14:05");
    await trainer.goto("/teach/");
    const start = trainer.getByRole("button", { name: lms.teach.cta.start });
    await cardWith(trainer, course.title.fr, start).getByRole("button", { name: lms.teach.cta.start }).click();
    await trainer.waitForURL(/\/teach\/slot\/\?id=/);
    await expect(trainer.getByText(lms.teach.slot.started)).toBeVisible();

    await toggle(salmaName).click();
    await expect(toggle(salmaName)).toContainText(enums.attendanceStatus.present);
    if (day === 0) {
      // present → late → absent
      for (const status of ["present", "late", "absent"] as const) {
        await toggle(otherName).click();
        await expect(toggle(otherName)).toContainText(enums.attendanceStatus[status]);
      }
    }
    await trainer.getByRole("button", { name: lms.teach.cta.close, exact: true }).click();
    const confirm = trainer.getByRole("dialog");
    await expect(confirm.getByText(lms.teach.slot.closeTitle)).toBeVisible();
    await confirm.getByRole("button", { name: lms.teach.cta.close, exact: true }).click();
    await expect(trainer.getByText(lms.teach.slot.closed)).toBeVisible();
    await expect(toggle(otherName)).toContainText(enums.attendanceStatus.absent);
    await expect(toggle(otherName)).toBeDisabled();

    if (day === 0) {
      // ── A7: the report shows the attendance of the first slot
      await mgr.goto(`/training/session/?id=${sessionId}&tab=report`);
      const kpi = (label: string) => cardWith(mgr, label, mgr.getByText(label, { exact: true }));
      await expect(kpi(T.report.slotsDelivered)).toContainText(/1\s*\/\s*3/);
      await expect(kpi(T.kpi.attendanceRate)).toContainText(pct(0.5));
      await expect(mgr.getByRole("row").filter({ hasText: salmaName })).toContainText(pct(1));
      await expect(mgr.getByRole("row").filter({ hasText: otherName })).toContainText(pct(0));
    }
  }

  // ── A7 closes the session: Salma is certified, the absent learner is not
  await mgr.goto(`/training/session/?id=${sessionId}`);
  await mgr.getByRole("button", { name: T.session.close, exact: true }).click();
  const sheet = mgr.getByRole("dialog");
  await expect(sheet.getByRole("heading", { name: T.close.title })).toBeVisible();
  const evalBox = sheet.getByRole("checkbox");
  if (await evalBox.count()) await evalBox.click();
  await expect(sheet.locator("li").filter({ hasText: salmaName })).toContainText(T.close.willCertify);
  await expect(sheet.locator("li").filter({ hasText: otherName })).not.toContainText(T.close.willCertify);
  await sheet.getByRole("button", { name: T.close.action, exact: true }).click();
  await expect(mgr.getByText(/1 attestation émise/)).toBeVisible();
  const kpi = (label: string) => cardWith(mgr, label, mgr.getByText(label, { exact: true }));
  await expect(kpi(T.report.certificates)).toContainText("1");
  await expect(kpi(T.report.slotsDelivered)).toContainText(/3\s*\/\s*3/);
  await mgr.getByRole("tab", { name: new RegExp(T.session.tabs.participants) }).click();
  await expect(mgr.getByText(enums.certificateStatus.issued).filter({ visible: true })).toHaveCount(1);
});

// ───────────── 2. QR / code check-in across tabs ─────────────

test("attendance code check-in across two tabs updates the trainer's live counter", async ({ context }) => {
  const slot = SEED.slots["slot_hm_013_14"];
  const rami = SEED.learners["lrn_hm_001"];
  const course = SEED.courses["crs_hot101"];
  if (!slot || !rami || !course) throw new Error("seed changed");
  const ramiName = `${rami.firstName} ${rami.lastName}`;

  const yosra = await openAs(context, "A10");
  await yosra.goto("/teach/");
  const start = yosra.getByRole("button", { name: lms.teach.cta.start });
  await cardWith(yosra, course.title.fr, start).getByRole("button", { name: lms.teach.cta.start }).click();
  await yosra.waitForURL(new RegExp(`/teach/slot/\\?id=${slot.id}`));
  await yosra.getByRole("button", { name: lms.teach.slot.qrMode }).click();
  const qr = yosra.getByRole("dialog", { name: lms.teach.qr.title });
  const counter = qr.locator("[aria-live=polite]");
  await expect(counter).toHaveText(/^0\s*\/\s*\d+$/);
  const code = ((await qr.getByLabel(lms.teach.qr.codeLabel).textContent()) ?? "").trim();
  expect(code).toMatch(/^[A-Z0-9]{6}$/);

  const learner = await openAs(context, "A13");
  await learner.goto("/learn/checkin/");
  await learner.locator("#checkin-code").fill(code);
  await learner.getByRole("button", { name: lms.learn.checkin.validate }).click();
  await expect(learner.getByRole("heading", { name: new RegExp(`${lms.learn.checkin.okTitle}|${lms.learn.checkin.lateTitle.replace(/[()]/g, "\\$&")}`) })).toBeVisible();

  // Cross-tab storage sync: the trainer tab sees the check-in without reloading.
  await expect(counter).toHaveText(/^1\s*\/\s*\d+$/);
  await expect(qr.getByText(ramiName)).toBeVisible();
  await qr.getByRole("button", { name: lms.teach.qr.close }).click();
  await expect(yosra.getByRole("button", { name: fmt(lms.teach.slot.toggleFor, { name: ramiName }) })).toContainText(
    new RegExp(`${enums.attendanceStatus.present}|${enums.attendanceStatus.late}`),
  );
});

// ───────────── 3. LMS lesson + quiz ─────────────

test("learner completes a lesson and passes the final quiz; progress survives a reload", async ({ context, isMobile }) => {
  const course = SEED.courses["crs_hyg100"];
  const article = SEED.lessons["les_hyg100_07"];
  const quizLesson = SEED.lessons["les_hyg100_08"];
  if (!course || !article || !quizLesson) throw new Error("seed changed");
  const total = lessonsOfCourse(SEED, course.id).length;

  const page = await openAs(context, "A13");
  await page.goto("/learn/");
  await page.getByRole("link").filter({ hasText: course.title.fr }).first().click();
  await page.waitForURL(/\/learn\/course\/\?enrollment=/);
  const enrollmentId = new URL(page.url()).searchParams.get("enrollment") ?? "";
  const lessonsDone = metric(page, lms.learn.course.lessons);
  await expect(lessonsDone).toHaveText(`5/${total}`);

  // Open the article and mark it complete. On a phone the end of the article is below the fold,
  // so the sticky "mark as done" button does it; on desktop the whole article fits and reading it completes it.
  await page.goto(`/learn/lesson/?enrollment=${enrollmentId}&lesson=${article.id}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(article.title.fr);
  if (isMobile) {
    await page.getByRole("button", { name: lms.learn.lesson.markDone }).click();
    await expect(page.getByText(lms.learn.lesson.completed)).toBeVisible();
  }
  await expect(page.getByText(lms.learn.lesson.done, { exact: true }).first()).toBeVisible();
  await page.goto(`/learn/course/?enrollment=${enrollmentId}`);
  await expect(lessonsDone).toHaveText(`6/${total}`);

  // Final quiz with the seeded correct answers.
  await completeLesson(page, enrollmentId, quizLesson.id);
  await page.goto(`/learn/course/?enrollment=${enrollmentId}`);
  await expect(lessonsDone).toHaveText(`7/${total}`);
  await expect(metric(page, lms.learn.course.bestScore)).toHaveText("100%");

  await page.reload();
  await expect(lessonsDone).toHaveText(`7/${total}`);
  await expect(metric(page, lms.learn.course.bestScore)).toHaveText("100%");
});

// ───────────── 4. Detail pages with real ids + out-of-scope deep links ─────────────

test("detail pages render real records; out-of-scope deep links are refused and audited", async ({ context }) => {
  const consoleErrors: string[] = [];
  const watch = (page: Page) => page.on("console", (m) => m.type() === "error" && consoleErrors.push(`${page.url()}: ${m.text()}`));
  const emp = SEED.employees["emp_hm_010"];
  const ses = SEED.sessions["ses_hm_013"];
  const crs = SEED.courses["crs_hyg100"];
  const trn = SEED.trainers["trn_ext_01"];
  const lrn = SEED.learners["lrn_hm_001"];
  const req = SEED.b2bRequests["b2b_01"];
  const period = SEED.payrollPeriods["pp_hm_202701"];
  const site = SEED.sites["site_ss"];
  const ann = SEED.announcements["ann_02"];
  if (!emp || !ses || !crs || !trn || !lrn || !req || !period || !site || !ann) throw new Error("seed changed");
  const sesCourse = SEED.courses[ses.courseId];
  const company = SEED.companies[req.companyId];
  const periodSite = SEED.sites[period.siteId];
  const month = new Intl.DateTimeFormat("fr", { month: "long", year: "numeric", timeZone: "Africa/Tunis" }).format(new Date(`${period.month}-15T12:00:00Z`));

  const cases: { code: string; path: string; title: string | RegExp }[] = [
    { code: "A5", path: `/hr/employees/view/?id=${emp.id}`, title: `${emp.firstName} ${emp.lastName}` },
    { code: "A5", path: `/hr/payroll/period/?id=${period.id}`, title: new RegExp(`${periodSite?.name.fr} · ${month}`, "i") },
    { code: "A7", path: `/training/session/?id=${ses.id}`, title: sesCourse?.title.fr ?? "?" },
    { code: "A7", path: `/training/course/?id=${crs.id}`, title: crs.title.fr },
    { code: "A7", path: `/training/trainer/?id=${trn.id}`, title: `${trn.firstName} ${trn.lastName}` },
    { code: "A7", path: `/training/learner/?id=${lrn.id}`, title: `${lrn.firstName} ${lrn.lastName}` },
    { code: "A7", path: `/training/b2b/request/?id=${req.id}`, title: company?.name ?? "?" },
    { code: "A1", path: `/sites/view/?id=${site.id}`, title: site.name.fr },
    { code: "A1", path: `/news/view/?id=${ann.id}`, title: ann.title.fr },
  ];
  const tabs = new Map<string, Page>();
  for (const c of cases) {
    let page = tabs.get(c.code);
    if (!page) {
      page = await openAs(context, c.code);
      watch(page);
      tabs.set(c.code, page);
    }
    await page.goto(c.path);
    await expect(page.getByRole("heading", { level: 1 }), c.path).toContainText(c.title);
    await expect(page.getByTestId("forbidden"), c.path).toHaveCount(0);
    await expect(page.getByText(common.states.notFoundTitle), c.path).toHaveCount(0);
  }
  expect(consoleErrors).toEqual([]);

  // A3 (Hammamet only) deep-links to Sousse records.
  const denied = [
    { path: `/hr/employees/view/?id=emp_ss_010`, id: "emp_ss_010" },
    { path: `/training/session/?id=ses_ss_009`, id: "ses_ss_009" },
  ];
  expect(SEED.employees["emp_ss_010"]?.siteId).toBe("site_ss");
  expect(SEED.sessions["ses_ss_009"]?.siteId).toBe("site_ss");
  const karim = await openAs(context, "A3");
  for (const d of denied) {
    await karim.goto(d.path);
    await expect(karim.getByTestId("forbidden"), d.path).toBeVisible();
  }

  const admin = tabs.get("A1") ?? (await openAs(context, "A1"));
  for (const d of denied) {
    await admin.goto("/audit/");
    await admin.getByPlaceholder(org.audit.search).fill(d.id);
    // Feed cards on a phone, table rows on desktop.
    const entry = admin.locator("li, tr").filter({ visible: true }).filter({ hasText: org.audit.actions.access.denied }).filter({ hasText: account("A3").fullName });
    await expect(entry.first(), d.id).toBeVisible();
  }
});

// ───────────── 5. Backup round trip ─────────────

test("backup export → change → import restores the previous state and keeps storage small", async ({ context }) => {
  const admin = await openAs(context, "A1");
  const renamed = "Service renommé E2E";

  await admin.goto("/settings/demo/");
  const [download] = await Promise.all([admin.waitForEvent("download"), admin.getByRole("button", { name: org.demo.export }).click()]);
  const file = await download.path();
  expect(JSON.parse(await readFile(file, "utf8")).meta.seedVersion).toBe(SEED.meta.seedVersion);

  // Visible change: rename a Sousse department.
  const site = SEED.sites["site_ss"];
  if (!site) throw new Error("seed changed");
  await admin.goto(`/sites/view/?id=${site.id}`);
  await admin.getByRole("tab", { name: org.siteView.tabs.departments }).click();
  await admin.getByRole("tabpanel").getByRole("button", { name: common.actions.edit }).first().click();
  const sheet = admin.getByRole("dialog", { name: org.departments.editTitle });
  await sheet.getByLabel(org.departments.customName).fill(renamed);
  await sheet.getByRole("button", { name: common.actions.save, exact: true }).click();
  await expect(admin.getByText(renamed)).toBeVisible();

  // Restore the backup taken before the change.
  await admin.goto("/settings/demo/");
  const [chooser] = await Promise.all([admin.waitForEvent("filechooser"), admin.getByRole("button", { name: org.demo.import }).click()]);
  await chooser.setFiles({ name: download.suggestedFilename(), mimeType: "application/json", buffer: await readFile(file) });
  const summary = admin.getByRole("dialog", { name: org.demo.summaryTitle });
  await expect(summary).toBeVisible();
  await summary.getByRole("button", { name: org.demo.restore, exact: true }).click();
  await expect(admin.getByText(org.demo.restored)).toBeVisible();

  await admin.reload();
  await expect(admin.getByRole("heading", { level: 1 })).toHaveText(org.demo.title);
  await admin.goto(`/sites/view/?id=${site.id}`);
  await admin.getByRole("tab", { name: org.siteView.tabs.departments }).click();
  await expect(admin.getByRole("tabpanel").getByRole("button", { name: common.actions.edit }).first()).toBeVisible();
  await expect(admin.getByText(renamed)).toHaveCount(0);

  const size = await admin.evaluate((key) => (localStorage.getItem(key) ?? "").length, DB_KEY);
  expect(size).toBeGreaterThan(0);
  expect(size).toBeLessThan(200_000);
});
