/** The app (app.spottie.co) that every call to action opens. Set at build time via VITE_APP_URL. */
const APP_URL = (import.meta.env.VITE_APP_URL ?? (import.meta.env.DEV ? "http://localhost:5173" : "https://app.spottie.co")).replace(/\/$/, "");

/** Link into the app, carrying the chosen language along (?lang=). */
export const appUrl = (path: string) => {
  const url = new URL(path, APP_URL);
  const lang = document.documentElement.lang;
  if (lang && lang !== "en") url.searchParams.set("lang", lang);
  return url.href;
};
