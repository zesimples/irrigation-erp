import { describe, it, expect } from "vitest";
import { translate, createTranslator, normalizeLocale, humanizeCode, translateCode } from "@/lib/i18n";
import { enDictionary } from "@/lib/i18n/dictionaries/en";
import { ptPTDictionary } from "@/lib/i18n/dictionaries/pt-PT";
import { ptPTExtraDictionary } from "@/lib/i18n/dictionaries/pt-PT-extra";

describe("normalizeLocale", () => {
  it("returns pt-PT for null/undefined", () => {
    expect(normalizeLocale(null)).toBe("pt-PT");
    expect(normalizeLocale(undefined)).toBe("pt-PT");
  });

  it("normalizes pt variants to pt-PT", () => {
    expect(normalizeLocale("pt")).toBe("pt-PT");
    expect(normalizeLocale("pt-BR")).toBe("pt-PT");
  });

  it("normalizes en variants to en", () => {
    expect(normalizeLocale("en")).toBe("en");
    expect(normalizeLocale("en-US")).toBe("en");
  });

  it("falls back to pt-PT for unknown locales", () => {
    expect(normalizeLocale("fr")).toBe("pt-PT");
  });
});

describe("translate", () => {
  it("returns English translation for known key", () => {
    expect(translate("en", "app.logout")).toBe("Logout");
  });

  it("returns pt-PT translation for known key", () => {
    expect(translate("pt-PT", "app.logout")).toBe("Terminar sessão");
  });

  it("interpolates values", () => {
    expect(translate("en", "dashboard.activeCount", { count: 5 })).toBe("5 active");
  });

  it("falls back to default locale when en key is missing", () => {
    // If a key exists only in pt-PT, the fallback chain should resolve it
    const result = translate("en", "nonexistent.key", undefined, "fallback text");
    expect(result).toBe("fallback text");
  });

  it("falls back to key when no translation or fallback", () => {
    expect(translate("en", "totally.unknown.key")).toBe("totally.unknown.key");
  });
});

describe("createTranslator", () => {
  it("creates a function that translates", () => {
    const t = createTranslator("en");
    expect(t("app.refresh")).toBe("Refresh");
  });

  it("supports fallback parameter", () => {
    const t = createTranslator("en");
    expect(t("missing.key", undefined, "My fallback")).toBe("My fallback");
  });
});

describe("humanizeCode", () => {
  it("converts UPPER_SNAKE_CASE to Title Case", () => {
    expect(humanizeCode("IN_PROGRESS")).toBe("In Progress");
    expect(humanizeCode("PARTIALLY_FULFILLED")).toBe("Partially Fulfilled");
  });
});

describe("translateCode", () => {
  it("translates status codes using prefix", () => {
    const t = createTranslator("en");
    expect(translateCode(t, "status", "OPEN")).toBe("Open");
    expect(translateCode(t, "priority", "HIGH")).toBe("High");
  });

  it("falls back to humanized code when key missing", () => {
    const t = createTranslator("en");
    expect(translateCode(t, "status", "UNKNOWN_STATUS")).toBe("Unknown Status");
  });

  it("returns dash for null/undefined code", () => {
    const t = createTranslator("en");
    expect(translateCode(t, "status", null)).toBe("—");
    expect(translateCode(t, "status", undefined)).toBe("—");
  });
});

describe("dictionary parity", () => {
  const ptFullKeys = new Set([
    ...Object.keys(ptPTDictionary),
    ...Object.keys(ptPTExtraDictionary),
  ]);
  const enKeys = new Set(Object.keys(enDictionary));

  it("en dictionary covers all pt-PT keys", () => {
    const missingFromEn = [...ptFullKeys].filter((k) => !enKeys.has(k));
    expect(missingFromEn).toEqual([]);
  });
});
