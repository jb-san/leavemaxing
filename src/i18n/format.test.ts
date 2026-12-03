import { describe, expect, it } from "vitest";
import { fromIso } from "~/lib/dates";
import { formatDayMonthLocale, formatOneDecimal, formatRangeLocale, formatShortLocale } from "./format";

describe("localized date and number formatting", () => {
  it("writes Swedish dates without ordinal dots", () => {
    const friday = fromIso("2027-05-07");
    expect(formatDayMonthLocale("sv-SE", friday)).toBe("7 maj");
    expect(formatShortLocale("sv-SE", friday)).toBe("fre 7 maj");
    expect(formatRangeLocale("sv-SE", fromIso("2027-05-06"), fromIso("2027-05-09"))).toBe("6–9 maj");
    expect(formatRangeLocale("sv-SE", fromIso("2026-12-31"), fromIso("2027-01-10"))).toBe("31 dec – 10 jan");
    expect(formatDayMonthLocale("de-DE", friday)).toBe("7. Mai");
  });

  it("uses the locale's decimal separator and keeps one fractional digit", () => {
    expect(formatOneDecimal("sv-SE", 2.32)).toBe("2,3");
    expect(formatOneDecimal("sv-SE", 2.75)).toBe("2,8");
    expect(formatOneDecimal("de-DE", 4)).toBe("4,0");
    expect(formatOneDecimal("en", 2.32)).toBe("2.3");
  });
});
