import i18n from "i18next";
import LanguageDetector from "i18next-browser-languagedetector";
import { initReactI18next } from "react-i18next";
import de from "./locales/de.json";
import en from "./locales/en.json";
import es from "./locales/es.json";
import nl from "./locales/nl.json";
import ru from "./locales/ru.json";
import uk from "./locales/uk.json";

/** Supported UI languages. See docs/I18N.md before adding one. */
export const LANGUAGES = [
  { code: "en", label: "English" },
  { code: "nl", label: "Nederlands" },
  { code: "de", label: "Deutsch" },
  { code: "es", label: "Español" },
  { code: "uk", label: "Українська" },
  { code: "ru", label: "Русский" },
] as const;

export type LanguageCode = (typeof LANGUAGES)[number]["code"];

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: { en: { translation: en }, nl: { translation: nl }, de: { translation: de }, es: { translation: es }, uk: { translation: uk }, ru: { translation: ru } },
    fallbackLng: "en",
    supportedLngs: LANGUAGES.map((l) => l.code),
    nonExplicitSupportedLngs: true, // "nl-BE" → "nl"
    interpolation: { escapeValue: false }, // React escapes already
    detection: {
      // The landing site has a path per language (spottie.co/nl/); then ?lang=uk (shareable links),
      // the saved choice, the browser. App paths never start with a language code, so "path" is inert there.
      order: ["path", "querystring", "localStorage", "navigator"],
      lookupFromPathIndex: 0,
      lookupQuerystring: "lang",
      lookupLocalStorage: "spottie:lang",
      caches: ["localStorage"],
    },
  });

const setHtmlLang = (lng: string) => {
  if (typeof document === "undefined") return; // prerendering the landing site in Node
  document.documentElement.lang = lng;
  document.title = i18n.t("meta.title");
  document.querySelector('meta[name="description"]')?.setAttribute("content", i18n.t("meta.description"));
};
setHtmlLang(i18n.resolvedLanguage ?? "en");
i18n.on("languageChanged", setHtmlLang);

export default i18n;

/** Locale-aware formatting that follows the selected UI language. */
export const fmt = {
  n: (value: number) => value.toLocaleString(i18n.resolvedLanguage),
  /** Euro prices: "€29.99", "29,99 €"; whole amounts drop the cents ("€0"). Follows the language. */
  eur: (value: number) =>
    new Intl.NumberFormat(i18n.resolvedLanguage, { style: "currency", currency: "EUR", minimumFractionDigits: Number.isInteger(value) ? 0 : 2, maximumFractionDigits: 2 }).format(value),
  /** Plan storage sizes, given in GB: "100 GB", and under 1 GB in MB ("500 MB", "500 МБ"). */
  storage: (gb: number) =>
    new Intl.NumberFormat(i18n.resolvedLanguage, { style: "unit", unit: gb < 1 ? "megabyte" : "gigabyte", maximumFractionDigits: 1 }).format(gb < 1 ? gb * 1000 : gb),
  date: (iso: string) => new Date(iso).toLocaleDateString(i18n.resolvedLanguage, { day: "numeric", month: "short", year: "numeric" }),
  /** "14 Jun 2026, 21:37": capture times, where the hour matters. */
  dateTime: (iso: string) => new Date(iso).toLocaleString(i18n.resolvedLanguage, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }),
  /**
   * Capture times come from EXIF, which has no timezone: the worker stores the camera's wall clock
   * as if it were UTC. Format them in UTC so 18:24 on the camera reads 18:24 everywhere.
   */
  captureTime: (iso: string) => new Date(iso).toLocaleString(i18n.resolvedLanguage, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }),
  captureDay: (iso: string) => new Date(iso).toLocaleDateString(i18n.resolvedLanguage, { dateStyle: "long", timeZone: "UTC" }),
  captureHour: (iso: string) => new Date(iso).toLocaleTimeString(i18n.resolvedLanguage, { hour: "2-digit", minute: "2-digit", timeZone: "UTC" }),
  longDate: (iso: string) => new Date(iso).toLocaleDateString(i18n.resolvedLanguage, { dateStyle: "long" }),
  /** "3 days left" / "Today" / "2 days ago", from the event date. */
  relativeDay: (iso: string | null) => {
    if (!iso) return null;
    const day = 86_400_000;
    const diff = Math.round((new Date(iso).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / day);
    if (diff === 0) return i18n.t("time.today");
    return diff > 0 ? i18n.t("time.daysLeft", { count: diff }) : i18n.t("time.daysAgo", { count: -diff });
  },
};
