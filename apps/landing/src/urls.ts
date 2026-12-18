import { i18n } from "@spottie/ui";

/** The app (app.spottie.co) that every call to action opens. Set at build time via VITE_APP_URL. */
const APP_URL = (import.meta.env.VITE_APP_URL ?? (import.meta.env.DEV ? "http://app.spottie.localhost:7101" : "https://app.spottie.co")).replace(/\/$/, "");

/** Where the landing site lives; canonical URLs, hreflang and the sitemap use it. */
export const SITE_URL = "https://spottie.co";

/** Link into the app, carrying the page's language along (?lang=). Works while prerendering too. */
export const appUrl = (path: string) => {
  const url = new URL(path, APP_URL);
  const lang = i18n.resolvedLanguage;
  if (lang && lang !== "en") url.searchParams.set("lang", lang);
  return url.href;
};

/** The landing page's path for a language: "/" for English, "/nl/" for Dutch, … */
export const langPath = (lng: string) => (lng === "en" ? "/" : `/${lng}/`);
