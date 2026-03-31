import { enDictionary } from "@/lib/i18n/dictionaries/en";
import { ptPTDictionary } from "@/lib/i18n/dictionaries/pt-PT";
import { ptPTExtraDictionary } from "@/lib/i18n/dictionaries/pt-PT-extra";

export const LOCALE_COOKIE_NAME = "irri_locale";

export const SUPPORTED_LOCALES = ["pt-PT", "en"] as const;

export type Locale = (typeof SUPPORTED_LOCALES)[number];

export const DEFAULT_LOCALE: Locale = "pt-PT";

export type TranslateValues = Record<string, string | number | null | undefined>;
export type TranslateFn = (key: string, values?: TranslateValues, fallback?: string) => string;

const dictionaries: Record<Locale, Record<string, string>> = {
  "pt-PT": {
    ...ptPTDictionary,
    ...ptPTExtraDictionary,
  },
  en: enDictionary,
};

export function isSupportedLocale(value?: string | null): value is Locale {
  return SUPPORTED_LOCALES.includes(value as Locale);
}

export function normalizeLocale(value?: string | null): Locale {
  if (!value) return DEFAULT_LOCALE;

  if (isSupportedLocale(value)) {
    return value;
  }

  if (value.toLowerCase().startsWith("pt")) {
    return "pt-PT";
  }

  if (value.toLowerCase().startsWith("en")) {
    return "en";
  }

  return DEFAULT_LOCALE;
}

function interpolate(template: string, values?: TranslateValues) {
  if (!values) return template;

  return template.replaceAll(/\{(\w+)\}/g, (_, token: string) => {
    const raw = values[token];
    return raw === undefined || raw === null ? "" : String(raw);
  });
}

export function translate(locale: Locale, key: string, values?: TranslateValues, fallback?: string) {
  const localized = dictionaries[locale]?.[key];
  const defaultLocalized = dictionaries[DEFAULT_LOCALE]?.[key];
  const resolved = localized ?? defaultLocalized ?? fallback ?? key;

  return interpolate(resolved, values);
}

export function createTranslator(locale: Locale): TranslateFn {
  return (key, values, fallback) => translate(locale, key, values, fallback);
}

export function humanizeCode(value: string) {
  return value
    .replaceAll("_", " ")
    .toLowerCase()
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

export function translateCode(
  t: TranslateFn,
  prefix: string,
  code?: string | null,
  fallback?: string,
) {
  if (!code) return fallback ?? "—";
  return t(`${prefix}.${code}`, undefined, fallback ?? humanizeCode(code));
}
