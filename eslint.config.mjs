import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// Physical-direction utilities break Arabic (RTL); use logical ones (ms/me/ps/pe/start/end/text-start/text-end).
const PHYSICAL_CLASS = String.raw`(^|\s)(-?m[lr]-|p[lr]-|-?left-|-?right-|text-left|text-right|rounded-[lr]-|rounded-[tb][lr]-|border-[lr]-|border-[lr](\s|$)|dark:)`;

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["src/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "CallExpression[callee.object.name='Date'][callee.property.name='now']",
          message: "Business time comes from the demo clock: use now()/today() from @/lib/clock.",
        },
        {
          selector: "NewExpression[callee.name='Date'][arguments.length=0]",
          message: "Business time comes from the demo clock: use new Date(now()) from @/lib/clock.",
        },
        {
          selector: `JSXAttribute[name.name='className'] Literal[value=/${PHYSICAL_CLASS}/]`,
          message: "Use logical Tailwind utilities (ms/me/ps/pe/start/end/text-start/text-end) for RTL, and no dark: variants.",
        },
        {
          selector: `JSXAttribute[name.name='className'] TemplateElement[value.raw=/${PHYSICAL_CLASS}/]`,
          message: "Use logical Tailwind utilities (ms/me/ps/pe/start/end/text-start/text-end) for RTL, and no dark: variants.",
        },
      ],
    },
  },
  {
    // Seed generation and the clock itself legitimately read/compose dates.
    files: ["src/data/seed/**", "src/lib/clock.ts", "src/features/comms/scheduler.ts", "src/data/actions.ts", "src/data/store.ts", "tests/**", "e2e/**"],
    rules: { "no-restricted-syntax": "off" },
  },
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts", "playwright-report/**", "test-results/**"]),
]);

export default eslintConfig;
