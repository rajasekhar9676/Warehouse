import { describe, it, expect } from "vitest";
import {
  buildCsv,
  csvEscape,
  formatBoxNumber,
  formatQuantity,
  isValidTimezone,
} from "@/lib/utils";
import { createOpaqueQrToken } from "@/lib/inventory-service";

describe("Utility helpers", () => {
  it("formats sequential box numbers with zero padding", () => {
    expect(formatBoxNumber(1)).toBe("BOX-00001");
    expect(formatBoxNumber(42)).toBe("BOX-00042");
    expect(formatBoxNumber(100000)).toBe("BOX-100000");
  });

  it("formats quantities cleanly without trailing zeroes", () => {
    expect(formatQuantity("10.00")).toBe("10");
    expect(formatQuantity("12.50")).toBe("12.5");
    expect(formatQuantity(25)).toBe("25");
  });

  it("escapes CSV cells safely", () => {
    expect(csvEscape('A4 "Copy", Paper')).toBe('"A4 ""Copy"", Paper"');
    const csv = buildCsv(["Box", "Qty"], [["BOX-00001", 10]]);
    expect(csv).toBe("Box,Qty\r\nBOX-00001,10");
  });

  it("validates IANA timezones", () => {
    expect(isValidTimezone("Asia/Kolkata")).toBe(true);
    expect(isValidTimezone("UTC")).toBe(true);
    expect(isValidTimezone("Not/A_Timezone")).toBe(false);
  });

  it("generates unique opaque QR tokens containing no predictable business data", () => {
    const tokens = new Set<string>();
    for (let i = 0; i < 100; i++) {
      const tok = createOpaqueQrToken();
      expect(tok.startsWith("SF-")).toBe(true);
      expect(tok.length).toBeGreaterThan(25);
      tokens.add(tok);
    }
    expect(tokens.size).toBe(100);
  });
});
