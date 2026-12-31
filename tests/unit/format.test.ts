import { describe, expect, it } from "vitest";
import { createFormatters } from "@/lib/i18n";

const NOW = Date.parse("2027-01-15T09:30:00+01:00");

describe("formatters (pinned locales)", () => {
  it("English dates are day-first (en-GB), not US", () => {
    expect(createFormatters("en", () => NOW).date("2027-01-25")).toBe("25/01/2027");
  });

  it("Arabic uses Western digits whatever the device ICU default", () => {
    const f = createFormatters("ar", () => NOW);
    expect(f.date("2027-01-25")).toMatch(/25.*01.*2027/);
    expect(f.number(1234)).not.toMatch(/[٠-٩]/);
    expect(f.pct(0.87)).not.toMatch(/[٠-٩]/);
  });

  it("times use the business time zone (Africa/Tunis) on a 24 h clock", () => {
    expect(createFormatters("fr", () => NOW).time("2027-01-15T08:15:00Z")).toBe("09:15");
  });

  it("relative times are measured against the demo clock", () => {
    expect(createFormatters("fr", () => NOW).relative("2027-01-15T07:30:00+01:00")).toBe("il y a 2 heures");
  });
});
