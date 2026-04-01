"use client";

import { useRouter } from "next/navigation";
import { Locale } from "@/lib/i18n";
import { useI18n } from "@/components/providers/i18n-provider";
import { Globe } from "lucide-react";

export function LanguageSwitcher() {
  const { locale, setLocale, t } = useI18n();
  const router = useRouter();

  return (
    <div className="flex items-center gap-1.5">
      <Globe className="h-4 w-4 text-muted-foreground" />
      <select
        value={locale}
        onChange={(event) => {
          setLocale(event.target.value as Locale);
          router.refresh();
        }}
        aria-label={t("app.language")}
        className="text-sm bg-transparent border-none outline-none cursor-pointer text-muted-foreground"
      >
        <option value="pt-PT">{t("app.languagePortuguese")}</option>
        <option value="en">{t("app.languageEnglish")}</option>
      </select>
    </div>
  );
}
