import { Globe } from "lucide-react";
import { useTranslation } from "react-i18next";
import { LANGUAGES } from "@/i18n";

/** Compact language picker; a native <select> keeps it accessible and mobile-friendly. */
export function LanguageSwitcher({ dark, className = "" }: { dark?: boolean; className?: string }) {
  const { i18n, t } = useTranslation();
  return (
    <label className={`btn btn-sm relative cursor-pointer focus-within:outline-2 focus-within:outline-primary/60 ${dark ? "btn-night" : "btn-ghost"} ${className}`}>
      <Globe className="size-3.5 opacity-70" strokeWidth={1.75} />
      <span className="uppercase tracking-wide">{i18n.resolvedLanguage}</span>
      <select
        aria-label={t("common.language")}
        value={i18n.resolvedLanguage}
        onChange={(e) => i18n.changeLanguage(e.target.value)}
        className="absolute inset-0 cursor-pointer opacity-0"
      >
        {LANGUAGES.map((l) => (
          <option key={l.code} value={l.code}>
            {l.label}
          </option>
        ))}
      </select>
    </label>
  );
}
