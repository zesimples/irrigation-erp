import { cookies } from "next/headers";
import { createTranslator, LOCALE_COOKIE_NAME, normalizeLocale } from "@/lib/i18n";

export async function getServerLocale() {
  const cookieStore = await cookies();
  const candidate = cookieStore.get(LOCALE_COOKIE_NAME)?.value;
  return normalizeLocale(candidate);
}

export async function getServerI18n() {
  const locale = await getServerLocale();
  return {
    locale,
    t: createTranslator(locale),
  };
}
