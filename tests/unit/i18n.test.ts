import { describe, expect, it } from "vitest";
import { createTranslator } from "use-intl";
import { frMessages, type Messages } from "@/messages";
import { arMessages } from "@/messages/ar";
import { enMessages } from "@/messages/en";

type Tree = { [k: string]: string | Tree };

function flatten(tree: Tree, prefix = ""): Map<string, string> {
  const out = new Map<string, string>();
  for (const [k, v] of Object.entries(tree)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (typeof v === "string") out.set(key, v);
    else for (const [kk, vv] of flatten(v, key)) out.set(kk, vv);
  }
  return out;
}

/** Top-level ICU argument names ({name}, {n, plural, …}) — nested plural bodies excluded. */
function argNames(msg: string): string[] {
  const names = new Set<string>();
  let depth = 0;
  for (let i = 0; i < msg.length; i++) {
    const ch = msg[i];
    if (ch === "{") {
      if (depth === 0) {
        const m = /^\{\s*([A-Za-z_][\w]*)/.exec(msg.slice(i));
        if (m?.[1]) names.add(m[1]);
      }
      depth++;
    } else if (ch === "}") depth--;
  }
  return [...names].sort();
}

const asTree = (m: Messages) => m as unknown as Tree;
const fr = flatten(asTree(frMessages));
const locales = { en: flatten(asTree(enMessages)), ar: flatten(asTree(arMessages)) };

describe("i18n catalogue", () => {
  it.each(Object.entries(locales))("%s has exactly the French key set", (_, msgs) => {
    expect([...msgs.keys()].sort()).toEqual([...fr.keys()].sort());
  });

  it.each(Object.entries(locales))("%s uses the same ICU arguments as French", (_, msgs) => {
    for (const [key, value] of fr) {
      expect(argNames(msgs.get(key) ?? ""), key).toEqual(argNames(value));
    }
  });

  it("has no empty strings", () => {
    for (const [loc, msgs] of [["fr", fr], ...Object.entries(locales)] as const) {
      for (const [key, value] of msgs) expect(value.trim(), `${loc}:${key}`).not.toBe("");
    }
  });

  it.each([
    ["fr", frMessages],
    ["en", enMessages],
    ["ar", arMessages],
  ] as const)("%s messages are valid ICU and format with sample arguments", (locale, messages) => {
    const errors: string[] = [];
    const t = createTranslator({ locale, messages, onError: (e) => errors.push(e.message) });
    const dynamicT = t as unknown as (key: string, params?: Record<string, string | number>) => string;
    for (const [key, value] of flatten(asTree(messages))) {
      const params = Object.fromEntries(argNames(value).map((n) => [n, 3]));
      dynamicT(key, params);
    }
    expect(errors).toEqual([]);
  });

  it("Arabic plurals use the dual and few forms", () => {
    const t = createTranslator({ locale: "ar", messages: arMessages, namespace: "common.units" });
    expect(t("days", { n: 2 })).toBe("يومان");
    expect(t("days", { n: 3 })).toBe("3 أيام");
    expect(t("days", { n: 11 })).toBe("11 يومًا");
  });
});
