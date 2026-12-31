import { describe, expect, it } from "vitest";
import { monthPeriod } from "@/domain/rules/kpi";
import {
  INTENTS, accessFor, insightProvider, matchIntent, scopedSnapshot, type Insight, type InsightContext,
} from "@/domain/rules/insights";
import type { DB, MessageRef, User } from "@/domain/types";
import { ruleFor } from "@/features/nav/routes";
import ar from "@/messages/ar/assistant.json";
import en from "@/messages/en/assistant.json";
import fr from "@/messages/fr/assistant.json";
import { AS_OF, EXECUTIVE, HM, MANAGER_HM, SS, TRAINING_ALL, buildFixture } from "./steering-fixture";

const db = buildFixture();

function ctxFor(user: User, source: DB = db): InsightContext {
  const { sites, access } = accessFor(user, "all");
  return { db: scopedSnapshot(source, sites, access), sites, access, period: monthPeriod("2027-01"), asOf: AS_OF };
}

const MESSAGES = { fr, en, ar } as const;

function lookup(tree: unknown, key: string): unknown {
  return key.split(".").reduce<unknown>((node, part) => (node && typeof node === "object" ? (node as Record<string, unknown>)[part] : undefined), tree);
}

function refsOf(i: Insight): MessageRef[] {
  return [i.title, i.body, ...i.sourceRefs.map((s) => s.label)];
}

describe("RuleInsightProvider — executive (all sites)", () => {
  const ctx = ctxFor(EXECUTIVE);
  const insights = insightProvider.generate(ctx);
  const rules = new Set(insights.map((i) => i.rule));

  it("fires the expected rules on the fixture", () => {
    for (const r of [
      "data.missing_import", "trn.low_fill", "trn.fill_vs_target", "hr.consecutive_unjustified", "trn.low_attendance_learner", "trn.low_satisfaction",
      "trn.conflicts", "trn.trainer_overload", "hr.contract_ending", "data.duplicates",
    ] as const) expect(rules, r).toContain(r);
  });

  it("reports the SS 12/01 missing import with a link to that day", () => {
    const miss = insights.find((i) => i.rule === "data.missing_import");
    expect(miss).toMatchObject({ siteId: SS, severity: "critical" });
    expect(miss?.body.params).toMatchObject({ n: 1, date: "2027-01-12" });
    expect(miss?.sourceRefs.map((s) => s.href)).toContain(`/dashboard/site/?id=${SS}`);
    expect(insights.some((i) => i.rule === "data.missing_import" && i.siteId === HM)).toBe(false);
  });

  it("answers « Quels écarts ce mois-ci ? » with ≥ 3 sourced insights incl. missing import and low fill", () => {
    const a = insightProvider.answer(ctx, "Quels écarts ce mois-ci ?");
    expect(a.intent).toBe("ecarts");
    expect(a.insights.length).toBeGreaterThanOrEqual(3);
    expect(a.insights.map((i) => i.rule)).toEqual(expect.arrayContaining(["data.missing_import", "trn.low_fill"]));
    expect(a.insights.find((i) => i.rule === "trn.low_fill")?.sourceRefs[0]?.href).toBe("/training/session/?id=ses_b");
    // Insights are ordered by severity.
    expect(a.insights[0]?.severity).toBe("critical");
  });

  it("links every source to a mapped route", () => {
    for (const i of insights)
      for (const s of i.sourceRefs) {
        expect(s.href, s.href).toMatch(/^\/[a-z/-]+\/(\?.*)?$/);
        expect(ruleFor(s.href), s.href).toBeDefined();
      }
  });

  it("lowers confidence when the data behind an answer is incomplete", () => {
    expect(insightProvider.answerIntent(ctx, "qualite_donnees").confidence).not.toBe("high");
  });

  it("builds a 3–5 bullet monthly synthesis", () => {
    const s = insightProvider.synthesis(ctx);
    expect(s.bullets.length).toBeGreaterThanOrEqual(3);
    expect(s.bullets.length).toBeLessThanOrEqual(5);
  });

  it("is deterministic", () => {
    expect(insightProvider.generate(ctxFor(EXECUTIVE))).toEqual(insights);
  });
});

describe("scope [IA-03]", () => {
  it("gives a Hammamet site manager only HM data and insights", () => {
    const ctx = ctxFor(MANAGER_HM);
    expect(Object.values(ctx.db.timeEntries).every((e) => e.siteId === HM)).toBe(true);
    expect(Object.values(ctx.db.sessions).every((s) => s.siteId === HM)).toBe(true);
    expect(Object.keys(ctx.db.users)).toHaveLength(0);
    const answer = insightProvider.answer(ctx, "Quels écarts ce mois-ci ?");
    const all = insightProvider.generate(ctx);
    expect(all.length).toBeGreaterThan(0);
    for (const i of [...all, ...answer.insights]) {
      expect(i.siteId ?? HM).toBe(HM);
      expect(JSON.stringify(i)).not.toContain(SS);
    }
    expect(answer.insights.map((i) => i.rule)).toContain("trn.low_fill");
    expect(answer.insights.map((i) => i.rule)).not.toContain("data.missing_import");
  });

  it("gives no HR insight to a training-only account", () => {
    const insights = insightProvider.generate(ctxFor(TRAINING_ALL));
    expect(insights.length).toBeGreaterThan(0);
    expect(insights.some((i) => i.domain === "hr" || i.rule === "data.missing_import")).toBe(false);
    expect(Object.keys(ctxFor(TRAINING_ALL).db.employees)).toHaveLength(0);
  });

  it("respects the site switcher", () => {
    const { sites, access } = accessFor(EXECUTIVE, HM);
    const ctx: InsightContext = { db: scopedSnapshot(db, sites, access), sites, access, period: monthPeriod("2027-01"), asOf: AS_OF };
    expect(insightProvider.generate(ctx).every((i) => (i.siteId ?? HM) === HM)).toBe(true);
  });
});

describe("intent matching (FR / EN / AR)", () => {
  it("maps the same question in the three languages to the same intent and insights", () => {
    const ctx = ctxFor(EXECUTIVE);
    const questions = ["Quels écarts ce mois-ci ?", "What are the gaps this month?", "ما هي الفوارق هذا الشهر؟"];
    const answers = questions.map((q) => insightProvider.answer(ctx, q));
    for (const a of answers) expect(a.intent).toBe("ecarts");
    expect(answers[1]?.insights.map((i) => i.id)).toEqual(answers[0]?.insights.map((i) => i.id));
    expect(answers[2]?.insights.map((i) => i.id)).toEqual(answers[0]?.insights.map((i) => i.id));
  });

  it("maps every suggested prompt to its intent in every language", () => {
    for (const lang of ["fr", "en", "ar"] as const)
      for (const intent of INTENTS) expect(matchIntent(MESSAGES[lang].prompts[intent]), `${lang}:${intent}`).toBe(intent);
  });

  it("normalises Arabic (diacritics, alef/ya/ta marbuta) and accents", () => {
    expect(matchIntent("مُلَخَّصُ الشَّهْرِ")).toBe("synthese");
    expect(matchIntent("جودة البيانات")).toBe("qualite_donnees");
    expect(matchIntent("QUALITÉ DES DONNÉES")).toBe("qualite_donnees");
    expect(matchIntent("bonjour")).toBeNull();
  });

  it("falls back to a help answer for unknown questions", () => {
    const a = insightProvider.answer(ctxFor(EXECUTIVE), "Quelle heure est-il ?");
    expect(a.intent).toBeNull();
    expect(a.paragraphs[0]?.key).toBe("assistant.answer.fallback");
  });
});

describe("templates", () => {
  const FORBIDDEN = /licenci|sanction|faute|renvoi|dismiss|misconduct|fire[ds]?\b|فصل|عقوب|طرد/i;

  function strings(node: unknown, path = ""): [string, string][] {
    if (typeof node === "string") return [[path, node]];
    if (node && typeof node === "object") return Object.entries(node).flatMap(([k, v]) => strings(v, path ? `${path}.${k}` : k));
    return [];
  }

  for (const lang of ["fr", "en", "ar"] as const) {
    it(`never recommends a sanction or judges a person (${lang})`, () => {
      for (const [path, text] of strings(MESSAGES[lang])) expect(text, `${lang}:${path}`).not.toMatch(FORBIDDEN);
    });
  }

  it("phrases HR insights as points to verify", () => {
    expect(fr.insights.consecutiveUnjustified.title).toMatch(/point à vérifier/i);
    expect(en.insights.consecutiveUnjustified.title).toMatch(/point to check/i);
    expect(ar.insights.consecutiveUnjustified.title).toContain("للتحقق");
  });

  it("has every key produced by the rules in fr, en and ar", () => {
    const ctx = ctxFor(EXECUTIVE);
    const refs = [
      ...insightProvider.generate(ctx).flatMap(refsOf),
      ...INTENTS.flatMap((i) => insightProvider.answerIntent(ctx, i).paragraphs),
      ...insightProvider.answerIntent(ctx, null).paragraphs,
    ];
    for (const r of refs)
      for (const lang of ["fr", "en", "ar"] as const) expect(typeof lookup(MESSAGES[lang], r.key.replace(/^assistant\./, "")), `${lang}:${r.key}`).toBe("string");
  });
});
