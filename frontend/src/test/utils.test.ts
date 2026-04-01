import { describe, it, expect } from "vitest";
import { cn, toNumber, toCurrency } from "@/lib/utils";

describe("cn", () => {
  it("merges class names", () => {
    expect(cn("px-2", "py-3")).toBe("px-2 py-3");
  });

  it("handles conditional classes", () => {
    expect(cn("base", false && "hidden", "visible")).toBe("base visible");
  });

  it("resolves Tailwind conflicts", () => {
    expect(cn("px-2", "px-4")).toBe("px-4");
  });
});

describe("toNumber", () => {
  it("parses numbers", () => {
    expect(toNumber(42)).toBe(42);
    expect(toNumber("3.14")).toBe(3.14);
  });

  it("returns fallback for non-numbers", () => {
    expect(toNumber(null as unknown as string, 0)).toBe(0);
    expect(toNumber(undefined as unknown as string, 0)).toBe(0);
    expect(toNumber("not a number", 0)).toBe(0);
  });
});

describe("toCurrency", () => {
  it("formats number as currency", () => {
    const result = toCurrency(1234.56, "EUR");
    // Format varies by locale but should contain the number
    expect(result).toContain("1");
    expect(result).toContain("234");
  });
});
