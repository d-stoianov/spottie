import { StrictMode } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import "./index.css";
import { i18n, initAnalytics } from "@spottie/ui";
import { Landing } from "./Landing";
import { LEGAL, LegalPage, type LegalDoc } from "./Legal";
import { langPath } from "./urls";

// Every language has its own prerendered page (/, /nl/, /de/, …; see scripts/prerender.mjs).
// A visitor on "/" whose language isn't English goes to their page, so the HTML matches what React renders.
// /privacy, /terms, /cookies, /about, /faq and /contact are English-only pages; everything else is the landing page.
const legal = (Object.keys(LEGAL) as LegalDoc[]).find((d) => location.pathname.replace(/\/$/, "") === `/${d}`);
const lng = i18n.resolvedLanguage ?? "en";
if (!legal && location.pathname === "/" && lng !== "en") {
  location.replace(langPath(lng) + location.search + location.hash);
} else {
  // Switching language opens that language's page (its own URL, title and description).
  i18n.on("languageChanged", (next) => {
    if (!legal && langPath(next) !== location.pathname) location.assign(langPath(next) + location.hash);
  });
  initAnalytics("landing");

  const root = document.getElementById("root")!;
  const app = (
    <StrictMode>
      {legal ? <LegalPage doc={legal} /> : <Landing />}
    </StrictMode>
  );
  // Production pages arrive prerendered: hydrate them. `vite dev` serves an empty root: render.
  // (Check for elements: the dev page still holds the <!--app--> placeholder comment.)
  if (root.firstElementChild) hydrateRoot(root, app);
  else createRoot(root).render(app);
}
