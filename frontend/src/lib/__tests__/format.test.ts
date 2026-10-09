import { describe, expect, it } from "vitest";

import {
  formatJalaliDate,
  formatToman,
  formatTomanCompact,
  toEnDigits,
  toFaDigits,
} from "@/lib/format";

describe("format helpers", () => {
  it("converts digits both ways", () => {
    expect(toFaDigits("09:30")).toBe("۰۹:۳۰");
    expect(toEnDigits("۰۹۱۲٣٤")).toBe("091234");
  });

  it("formats Toman with Persian digits and separators", () => {
    expect(formatToman(1250000)).toBe("۱٬۲۵۰٬۰۰۰ تومان");
    expect(formatToman(null)).toBe("—");
    expect(formatTomanCompact(5_500_000)).toBe("۵٫۵ میلیون تومان");
    expect(formatTomanCompact(480_000)).toBe("۴۸۰ هزار تومان");
  });

  it("formats Jalali dates in Tehran time", () => {
    // 2026-10-09 is 17 Mehr 1405.
    expect(formatJalaliDate("2026-10-09T08:00:00Z")).toBe("۱۷ مهر ۱۴۰۵");
  });
});

describe("formatDecimal", () => {
  it("uses the Persian decimal separator", async () => {
    const { formatDecimal } = await import("@/lib/format");
    expect(formatDecimal(4.8)).toBe("۴٫۸");
    expect(formatDecimal(10, 2)).toBe("۱۰٫۰۰");
  });
});
