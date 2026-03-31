"use client";

import { useRouter } from "next/navigation";
import { Locale } from "@/lib/i18n";
import { useI18n } from "@/components/providers/i18n-provider";

export function LanguageSwitcher() {
  const { locale, setLocale, t } = useI18n();
  const router = useRouter();

  return (
    <label className="language-switcher">
      <span>{t("app.language")}</span>
      <select
        value={locale}
        onChange={(event) => {
          setLocale(event.target.value as Locale);
          router.refresh();
        }}
        aria-label={t("app.language")}
      >
        <option value="pt-PT">{t("app.languagePortuguese")}</option>
        <option value="en">{t("app.languageEnglish")}</option>
      </select>
    </label>
  );
}
