// Prerendering entry (Node): one static HTML page per language. Built with `vite build --ssr`, used by scripts/prerender.mjs.
import { renderToString } from "react-dom/server";
import { PLAN_PRICING } from "@spottie/shared";
import { i18n, LANGUAGES } from "@spottie/ui";
import { Landing } from "./Landing";

export const languages = LANGUAGES.map((l) => l.code);
export const pricing = PLAN_PRICING;

export async function render(lng: string) {
  await i18n.changeLanguage(lng);
  return {
    html: renderToString(<Landing />),
    title: i18n.t("meta.title"),
    description: i18n.t("meta.description"),
    // For JSON-LD offers: plan names in this language.
    free: i18n.t("landing.pricing.free.name"),
    pro: i18n.t("landing.pricing.pro.name"),
  };
}
