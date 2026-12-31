import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type Browser, type BrowserContext, type BrowserContextOptions, type Page } from "@playwright/test";
import { buildSeed, TEST_ACCOUNTS, TEST_PASSWORD } from "../src/data/seed";
import type { Locale } from "../src/domain/types";
import type { HlvDemoApi } from "../src/features/comms/demo";
import assistant from "../src/messages/fr/assistant.json";
import common from "../src/messages/fr/common.json";
import hr from "../src/messages/fr/hr.json";
import lms from "../src/messages/fr/lms.json";
import nav from "../src/messages/fr/nav.json";
import news from "../src/messages/fr/news.json";
import training from "../src/messages/fr/training.json";

// Deck screenshots (real seed data, French UI unless noted). Each flow starts from a fresh
// context (= fresh seed); flows that need two layouts at once keep a mobile and a desktop
// context in step by copying the persisted DB between them (see `syncDB`).

declare global {
  interface Window {
    /** Presenter console API installed by the app shell (src/features/comms/demo.ts). */
    hlvDemo?: HlvDemoApi;
  }
}

const OUT = path.join(__dirname, "..", "public", "deck", "shots");
const SEED = buildSeed();
const SESSION_KEY = "hlv-session";
const DB_KEY = "hlv-db";

const MOBILE: BrowserContextOptions = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const DESKTOP: BrowserContextOptions = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1.5 };

const CAPTIONS: Record<string, string> = {
  "login-m": "Écran de connexion sur mobile, trilingue FR / EN / AR.",
  "login-d": "Écran de connexion sur poste de travail.",
  "accounts-m": "Comptes de démonstration : un profil par rôle et par site.",
  "leave-home-m": "Ines (agente administrative, Sousse) : soldes de congés et historique de ses demandes.",
  "leave-form-m": "Nouvelle demande de congé payé : jours ouvrés calculés en direct et solde après la demande.",
  "leave-submitted-m": "Demande envoyée : confirmation et demande listée « Soumise » avec son circuit de validation.",
  "leave-inbox-d": "Amira (responsable de site) : demandes de congé à valider pour Sousse.",
  "leave-inbox-m": "La même boîte de validation sur mobile.",
  "leave-detail-d": "Détail de la demande : circuit d'approbation, solde, chevauchements d'équipe et actions Approuver / Refuser.",
  "leave-approved-site-m": "Étape site approuvée : la demande attend maintenant la validation RH.",
  "leave-hr-d": "Nadia (RH groupe) approuve l'étape RH.",
  "leave-approved-d": "Demande approuvée : circuit complet et piste d'audit.",
  "leave-notif-m": "Ines reçoit en direct la notification « Congé approuvé ».",
  "leave-refuse-m": "Refus d'une seconde demande : le commentaire est obligatoire.",
  "leave-refused-m": "Ines voit sa demande refusée avec le commentaire du responsable.",
  "payroll-line-d": "Variables de paie de janvier (Sousse) recalculées : la ligne d'Ines reprend les 2 jours de congé payé approuvés.",
  "calendar-d": "Planning des absences de l'équipe.",
  "session-new-d": "Création d'une session de formation : contrôle des conflits (formateurs, salles, jours fériés).",
  "planning-d": "Planning des séances de formation.",
  "conflicts-d": "Conflits de planification détectés (C1 à C4) avec suggestions de résolution.",
  "session-detail-d": "Détail d'une session : participants, présences, progression et attestations.",
  "teach-today-m": "Yosra (formatrice) : ses séances du jour.",
  "teach-qr-m": "Pointage des présences : QR code et code à 6 caractères renouvelés toutes les 30 s.",
  "checkin-m": "Rami (apprenant) a saisi le code : présence enregistrée.",
  "learn-home-ar-m": "Espace apprenant de Rami en arabe (interface de droite à gauche).",
  "lesson-m": "Leçon HACCP (HYG-100) dans le lecteur de cours.",
  "quiz-m": "Évaluation finale HACCP : une question par écran.",
  "quiz-result-m": "Résultat du quiz : score, réussite et correction détaillée.",
  "certificate-d": "Attestation de formation au format A4, avec code de vérification.",
  "news-d": "Fil d'actualités du groupe sur poste de travail.",
  "news-m": "Fil d'actualités sur mobile (responsable de site Hammamet).",
  "compose-d": "Rédaction d'une annonce : ciblage de l'audience avec nombre de destinataires en direct et aperçu.",
  "toast-m": "Une annonce publiée depuis un autre poste apparaît en direct.",
  "simulator-d": "Simulateur de notifications pour les démonstrations.",
  "exec-d": "Tableau de bord de la direction : indicateurs consolidés des deux sites.",
  "site-m": "Tableau de bord du site de Hammamet sur mobile.",
  "assistant-d": "Assistant : réponse à « Quels écarts ce mois-ci ? » à partir des données.",
  "hr-dash-d": "Tableau de bord RH : effectifs, absences, contrats et paie.",
  "access-m": "« Mes accès » : rôles et périmètre du responsable de site de Hammamet.",
  "forbidden-m": "Accès refusé à un dossier de Sousse (tentative journalisée).",
  "matrix-d": "Matrice des rôles et permissions.",
  "quick-m": "Accès rapide du responsable formation sur mobile.",
  "sites-d": "Les sites du groupe : Hammamet, Sousse et Nabeul (regroupé).",
};

const account = (code: string) => {
  const a = TEST_ACCOUNTS.find((x) => x.code === code);
  if (!a) throw new Error(`unknown account ${code}`);
  return a;
};

// ───────────── Plumbing ─────────────

test.beforeAll(() => mkdirSync(OUT, { recursive: true }));
test.afterAll(() => {
  const shots = Object.entries(CAPTIONS)
    .filter(([name]) => existsSync(path.join(OUT, `${name}.jpg`)))
    .map(([name, caption]) => ({ name, file: `${name}.jpg`, caption }));
  writeFileSync(path.join(OUT, "manifest.json"), `${JSON.stringify(shots, null, 2)}\n`);
});

async function newContext(browser: Browser, kind: "m" | "d", locale = "fr-FR"): Promise<BrowserContext> {
  return browser.newContext({ ...(kind === "m" ? MOBILE : DESKTOP), baseURL: "http://localhost:4173", locale, timezoneId: "Africa/Tunis" });
}

/** A tab with its own session: logged out at first, UI language pinned to `locale`. */
async function newTab(context: BrowserContext, locale: Locale = "fr"): Promise<Page> {
  const page = await context.newPage();
  await page.addInitScript(
    ([key, lang]) => {
      const raw = sessionStorage.getItem(key);
      const s = raw ? (JSON.parse(raw) as { state: Record<string, unknown>; version: number }) : { state: { userId: null, activeRole: null, activeSiteId: "all" }, version: 0 };
      if (s.state.locale !== lang) {
        s.state.locale = lang;
        sessionStorage.setItem(key, JSON.stringify(s));
      }
    },
    [SESSION_KEY, locale] as const,
  );
  return page;
}

async function signIn(context: BrowserContext, code: string, locale: Locale = "fr"): Promise<Page> {
  const page = await newTab(context, locale);
  await page.goto("/login/");
  await page.locator("#email").fill(account(code).email);
  await page.locator("#password").fill(TEST_PASSWORD);
  await page.locator("form button[type=submit]").click();
  await page.waitForURL(/\/home\/$/);
  return page;
}

/** Navigate inside the app shell and wait for the page to be there. */
async function open(page: Page, url: string) {
  await page.goto(url);
  await expect(page.locator("main#main")).toBeVisible();
}

async function shot(page: Page, name: string) {
  if (!(name in CAPTIONS)) throw new Error(`no caption for ${name}`);
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(800); // entrance animations (fade/slide ≤ 400 ms)
  // No focus ring / selected text from the last interaction.
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    getSelection()?.removeAllRanges();
  });
  await page.screenshot({ path: path.join(OUT, `${name}.jpg`), type: "jpeg", quality: 85, animations: "disabled", caret: "hide" });
}

/**
 * Copy the persisted DB from one context to another. The write happens on a static (non-app)
 * page of the target origin, so every app tab of the target context gets a `storage` event and
 * re-hydrates live, exactly like a cross-tab change (live notifications included).
 */
async function syncDB(from: Page, to: BrowserContext) {
  const raw = await from.evaluate((k) => localStorage.getItem(k), DB_KEY);
  if (!raw) throw new Error("nothing persisted yet");
  const bridge = await to.newPage();
  await bridge.goto("/icon.svg");
  await bridge.evaluate(([k, v]) => localStorage.setItem(k, v), [DB_KEY, raw] as const);
  await bridge.close();
}

const toast = (page: Page, text: string | RegExp) => page.locator("[data-sonner-toast]").filter({ hasText: text });

// ───────────── Login ─────────────

test("login", async ({ browser }) => {
  for (const kind of ["m", "d"] as const) {
    const ctx = await newContext(browser, kind);
    const page = await newTab(ctx);
    await page.goto("/login/");
    await expect(page.locator("#email")).toBeVisible();
    await shot(page, `login-${kind}`);
    if (kind === "m") {
      await page.goto("/login/accounts/");
      await expect(page.getByText(account("A1").email).first()).toBeVisible();
      await shot(page, "accounts-m");
    }
    await ctx.close();
  }
});

// ───────────── Leave scenario ─────────────

test("leave", async ({ browser }) => {
  const M = await newContext(browser, "m");
  const D = await newContext(browser, "d");
  const ines = await signIn(M, "A12");
  const inesName = account("A12").fullName;

  // Ines: balances, then a CP request for Mon 25 – Tue 26 Jan.
  await open(ines, "/me/leave/");
  await expect(ines.getByRole("heading", { name: hr.leave.balancesTitle })).toBeVisible();
  await shot(ines, "leave-home-m");
  await ines.getByRole("button", { name: hr.leave.newRequest }).last().click();
  const form = ines.getByRole("dialog", { name: hr.leave.newRequest });
  await form.getByLabel(common.labels.from, { exact: true }).fill("2027-01-25");
  await form.getByLabel(common.labels.to, { exact: true }).fill("2027-01-26");
  await expect(form.getByText(hr.leave.workingDays).locator("xpath=following-sibling::div[1]")).toHaveText("2");
  await shot(ines, "leave-form-m");
  await form.getByRole("button", { name: common.actions.submit }).click();
  await expect(toast(ines, hr.leave.submitted)).toBeVisible();
  await shot(ines, "leave-submitted-m");

  // Amira (site manager, Sousse) sees it in her inbox, on desktop and on mobile.
  await syncDB(ines, D);
  const amiraD = await signIn(D, "A4");
  await open(amiraD, "/hr/leave/");
  const cardD = amiraD.getByRole("link").filter({ hasText: inesName }).filter({ hasText: "25 janv." }).first();
  await expect(cardD).toBeVisible();
  await shot(amiraD, "leave-inbox-d");
  await cardD.click();
  await amiraD.waitForURL(/\/hr\/leave\/view\/\?id=/);
  const requestId = new URL(amiraD.url()).searchParams.get("id") ?? "";
  await expect(amiraD.getByRole("button", { name: hr.actions.approve })).toBeVisible();
  await shot(amiraD, "leave-detail-d");

  const amira = await signIn(M, "A4");
  await open(amira, "/hr/leave/");
  await expect(amira.getByRole("link").filter({ hasText: inesName }).filter({ hasText: "25 janv." }).first()).toBeVisible();
  await shot(amira, "leave-inbox-m");
  await open(amira, `/hr/leave/view/?id=${requestId}`);
  await amira.getByRole("button", { name: hr.actions.approve }).click();
  await amira.getByRole("dialog").getByRole("button", { name: common.actions.confirm }).click();
  await expect(toast(amira, hr.leave.approvedToast)).toBeVisible();
  await expect(amira.getByRole("button", { name: hr.actions.approve })).toHaveCount(0);
  await shot(amira, "leave-approved-site-m");

  // Nadia (group HR) approves the HR step on desktop; Ines gets the live notification.
  await syncDB(amira, D);
  const nadia = await signIn(D, "A5");
  await open(nadia, `/hr/leave/view/?id=${requestId}`);
  await nadia.getByRole("button", { name: hr.actions.approve }).click();
  const approve = nadia.getByRole("dialog", { name: hr.leave.approveTitle });
  await expect(approve).toBeVisible();
  await shot(nadia, "leave-hr-d");
  await approve.getByRole("button", { name: common.actions.confirm }).click();
  await expect(toast(nadia, hr.leave.approvedToast)).toBeVisible();
  await nadia.locator("[data-sonner-toast]").first().waitFor({ state: "detached", timeout: 15_000 });
  await shot(nadia, "leave-approved-d");

  await open(ines, "/me/leave/");
  await syncDB(nadia, M);
  const notif = ines.locator("[data-sonner-toast]").first();
  await expect(notif).toBeVisible();
  await shot(ines, "leave-notif-m");

  // A second request (exceptional leave, with its document) refused by Amira with a comment.
  await notif.waitFor({ state: "detached", timeout: 15_000 });
  await ines.getByRole("button", { name: hr.leave.newRequest }).last().click();
  const form2 = ines.getByRole("dialog", { name: hr.leave.newRequest });
  await form2.getByLabel(hr.leave.type).selectOption({ label: "Congé exceptionnel" });
  await form2.getByLabel(common.labels.from, { exact: true }).fill("2027-02-02");
  await form2.getByLabel(common.labels.to, { exact: true }).fill("2027-02-03");
  await form2.locator("input[type=file]").setInputFiles({ name: "convocation-mariage.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n%demo\n") });
  await form2.getByRole("button", { name: common.actions.submit }).click();
  await expect(toast(ines, hr.leave.submitted)).toBeVisible();

  await open(amira, "/hr/leave/");
  await amira.getByRole("link").filter({ hasText: inesName }).filter({ hasText: "2 févr." }).first().click();
  await amira.waitForURL(/\/hr\/leave\/view\/\?id=/);
  await amira.getByRole("button", { name: hr.actions.reject }).click();
  const refuse = amira.getByRole("dialog", { name: hr.leave.rejectTitle });
  await refuse.getByLabel(common.labels.reasonRequired).fill("Clôture comptable ces deux jours : merci de décaler d'une semaine.");
  await shot(amira, "leave-refuse-m");
  await refuse.getByRole("button", { name: hr.actions.reject }).click();
  await expect(toast(amira, hr.leave.rejectedToast)).toBeVisible();

  await open(ines, "/me/leave/");
  await ines.getByRole("button").filter({ hasText: "02/02/2027" }).first().click();
  const detail = ines.getByRole("dialog", { name: hr.leave.requestTitle });
  await expect(detail.getByText("Clôture comptable")).toBeVisible();
  await ines.locator("[data-sonner-toast]").first().waitFor({ state: "detached", timeout: 15_000 }).catch(() => undefined);
  await shot(ines, "leave-refused-m");

  // Payroll variables for January (Sousse) picked up the 2 approved paid-leave days.
  await syncDB(ines, D);
  await open(nadia, "/hr/payroll/period/?id=pp_ss_202701");
  await nadia.getByRole("button", { name: hr.payroll.recompute }).first().click();
  await expect(toast(nadia, hr.payroll.recomputed)).toBeVisible();
  const row = nadia.getByRole("row").filter({ hasText: inesName });
  await row.click();
  await expect(nadia.getByRole("dialog")).toBeVisible();
  await shot(nadia, "payroll-line-d");

  await open(nadia, "/hr/leave/");
  await nadia.getByRole("tab", { name: hr.leave.tabCalendar }).click();
  await shot(nadia, "calendar-d");
  await M.close();
  await D.close();
});

// ───────────── Training back-office (desktop) ─────────────

test("training", async ({ browser }) => {
  const D = await newContext(browser, "d");
  const mgr = await signIn(D, "A7");
  const T = training;

  await open(mgr, "/training/session/new/");
  const next = mgr.getByRole("button", { name: common.actions.next });
  await mgr.getByPlaceholder(T.catalog.search).fill("SOF-100");
  await mgr.getByRole("button", { name: /SOF-100/ }).click();
  await next.click();
  await mgr.getByRole("button", { name: /HLV Sousse/ }).click();
  await mgr.getByLabel(T.new.capacity).fill("12");
  await mgr.getByRole("button", { name: /^Salle 2\b/ }).click();
  await next.click();
  const lead = mgr.getByRole("button", { name: T.new.lead, exact: true });
  await mgr.locator("div").filter({ hasText: "Mehdi Chaabane" }).filter({ has: lead }).last().getByRole("button", { name: T.new.lead, exact: true }).click();
  await next.click();
  await mgr.getByLabel(T.new.startDate).and(mgr.locator("input[type=date]")).fill("2027-01-26");
  const weekday = new Intl.DateTimeFormat("fr", { weekday: "short", timeZone: "Africa/Tunis" });
  for (let w = 1; w <= 6; w++) {
    const btn = mgr.getByRole("button", { name: weekday.format(new Date(Date.UTC(2027, 0, 3 + w, 12))), exact: true });
    if ((await btn.getAttribute("aria-pressed")) !== String(w >= 2 && w <= 4)) await btn.click();
  }
  await mgr.getByRole("button", { name: T.new.generate }).click();
  await next.click();
  await expect(mgr.getByText(T.conflict.noneTitle)).toBeVisible();
  await shot(mgr, "session-new-d");

  await open(mgr, "/training/planning/");
  await shot(mgr, "planning-d");
  await open(mgr, "/training/conflicts/");
  await shot(mgr, "conflicts-d");
  await open(mgr, "/training/session/?id=ses_hm_013&tab=participants");
  await expect(mgr.getByRole("table")).toBeVisible();
  await shot(mgr, "session-detail-d");

  const cert = Object.values(SEED.certificates).find((c) => c.status === "issued");
  if (!cert) throw new Error("no certificate in the seed");
  await open(mgr, `/learn/certificate/?id=${cert.id}`);
  await expect(mgr.getByText(cert.number).first()).toBeVisible();
  await shot(mgr, "certificate-d");
  await D.close();
});

// ───────────── Trainer + learner (mobile) ─────────────

test("teach and learn", async ({ browser }) => {
  const M = await newContext(browser, "m");
  const yosra = await signIn(M, "A10");
  await open(yosra, "/teach/");
  const start = yosra.getByRole("button", { name: lms.teach.cta.start });
  await expect(start.first()).toBeVisible();
  await shot(yosra, "teach-today-m");
  await yosra.locator("div").filter({ hasText: "Service en salle" }).filter({ has: start }).last().getByRole("button", { name: lms.teach.cta.start }).click();
  await yosra.waitForURL(/\/teach\/slot\/\?id=/);
  await yosra.getByRole("button", { name: lms.teach.slot.qrMode }).click();
  const qr = yosra.getByRole("dialog", { name: lms.teach.qr.title });
  await expect(qr).toBeVisible();
  await yosra.locator("[data-sonner-toast]").first().waitFor({ state: "detached", timeout: 15_000 }).catch(() => undefined);
  await shot(yosra, "teach-qr-m");
  const code = ((await qr.getByLabel(lms.teach.qr.codeLabel).textContent()) ?? "").trim();

  const rami = await signIn(M, "A13");
  await open(rami, "/learn/checkin/");
  await rami.locator("#checkin-code").fill(code);
  await rami.getByRole("button", { name: lms.learn.checkin.validate }).click();
  await expect(rami.getByRole("heading", { name: /Présence enregistrée/ })).toBeVisible();
  await shot(rami, "checkin-m");

  const AR = await newContext(browser, "m", "ar-TN");
  const ramiAr = await signIn(AR, "A13", "ar");
  await open(ramiAr, "/learn/");
  await expect(ramiAr.locator("html")).toHaveAttribute("dir", "rtl");
  await shot(ramiAr, "learn-home-ar-m");
  await AR.close();

  const enr = "enr_hm_017_01";
  await open(rami, `/learn/lesson/?enrollment=${enr}&lesson=les_hyg100_07`);
  await expect(rami.getByRole("heading", { level: 1 })).toHaveText(SEED.lessons["les_hyg100_07"]?.title.fr ?? "");
  await shot(rami, "lesson-m");

  const quiz = SEED.quizzes["quiz_hyg100_final"];
  if (!quiz) throw new Error("seed changed");
  await open(rami, `/learn/lesson/?enrollment=${enr}&lesson=les_hyg100_08`);
  await rami.getByRole("button", { name: lms.learn.quiz.start }).click();
  for (const [i, q] of quiz.questions.entries()) {
    const role = q.type === "multiple" ? "checkbox" : "radio";
    for (const optId of q.correct) await rami.getByRole(role, { name: q.options.find((o) => o.id === optId)?.label.fr ?? optId, exact: true }).click();
    if (i === 0) await shot(rami, "quiz-m");
    await rami.getByRole("button", { name: i === quiz.questions.length - 1 ? lms.learn.quiz.submit : lms.learn.quiz.next, exact: true }).click();
  }
  await expect(rami.getByText(lms.learn.quiz.passed)).toBeVisible();
  await rami.evaluate(() => window.scrollTo(0, 0));
  await shot(rami, "quiz-result-m");
  await M.close();
});

// ───────────── Communication ─────────────

test("communication", async ({ browser }) => {
  const D = await newContext(browser, "d");
  const admin = await signIn(D, "A1");
  await open(admin, "/news/");
  await shot(admin, "news-d");

  await open(admin, "/news/new/");
  const field = (label: string) => admin.getByLabel(new RegExp(`^${label}\\*?$`));
  await field(news.compose.fields.title).fill("Journée portes ouvertes à Sousse le 6 février");
  await field(news.compose.fields.body).fill("Visites des cuisines pédagogiques, ateliers de démonstration et rencontres avec les formateurs, de 9 h à 16 h.");
  await admin.getByRole("heading", { name: new RegExp(news.compose.steps.audience) }).scrollIntoViewIfNeeded();
  await admin.evaluate(() => window.scrollBy(0, -80));
  await shot(admin, "compose-d");

  await open(admin, "/settings/notify/");
  await shot(admin, "simulator-d");
  await D.close();

  const M = await newContext(browser, "m");
  const karim = await signIn(M, "A3");
  await open(karim, "/news/");
  await shot(karim, "news-m");
  const sender = await signIn(M, "A1");
  await open(sender, "/home/");
  await sender.waitForFunction(() => !!window.hlvDemo);
  await sender.evaluate(() =>
    window.hlvDemo?.announce({
      title: "Coupure d'eau ce vendredi de 14 h à 16 h — Hammamet",
      body: "Les cuisines pédagogiques seront fermées pendant l'intervention.",
      category: "urgent",
      sites: ["site_hm"],
    }),
  );
  await expect(karim.locator("[data-sonner-toast]").first()).toBeVisible();
  await shot(karim, "toast-m");
  await M.close();
});

// ───────────── Steering, access, shell ─────────────

test("steering and access", async ({ browser }) => {
  const D = await newContext(browser, "d");
  const dg = await signIn(D, "A2");
  await open(dg, "/dashboard/executive/");
  await shot(dg, "exec-d");
  await open(dg, "/assistant/");
  await dg.getByLabel(assistant.inputLabel).fill("Quels écarts ce mois-ci ?");
  await dg.getByLabel(assistant.inputLabel).press("Enter");
  await expect(dg.locator("ol > li").last()).not.toContainText("Quels écarts ce mois-ci ?");
  // Frame the question with the start of the answer, once the auto-scroll to the end is over.
  await dg.waitForTimeout(1500);
  await dg.locator("ol > li").filter({ hasText: "Quels écarts ce mois-ci ?" }).last().evaluate((el) => {
    el.scrollIntoView({ block: "start", behavior: "instant" });
    window.scrollBy({ top: -96, behavior: "instant" });
  });
  await shot(dg, "assistant-d");

  const nadia = await signIn(D, "A5");
  await open(nadia, "/dashboard/hr/");
  await shot(nadia, "hr-dash-d");

  const admin = await signIn(D, "A1");
  await open(admin, "/settings/access/");
  await shot(admin, "matrix-d");
  await open(admin, "/sites/");
  await shot(admin, "sites-d");
  await D.close();

  const M = await newContext(browser, "m");
  const karim = await signIn(M, "A3");
  await open(karim, "/dashboard/site/");
  await shot(karim, "site-m");
  await open(karim, "/me/access/");
  await shot(karim, "access-m");
  await open(karim, "/hr/employees/view/?id=emp_ss_010");
  await expect(karim.getByTestId("forbidden")).toBeVisible();
  await shot(karim, "forbidden-m");

  const mgr = await signIn(M, "A7");
  await open(mgr, "/home/");
  await mgr.getByRole("button", { name: nav.quick.open }).click();
  await expect(mgr.getByRole("dialog", { name: nav.quick.title })).toBeVisible();
  await shot(mgr, "quick-m");
  await M.close();
});
