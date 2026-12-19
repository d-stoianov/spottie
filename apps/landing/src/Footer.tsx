import { useTranslation } from "react-i18next";
import { Logo } from "@spottie/ui";
import { OPERATOR_CITY, SUPPORT_EMAIL, usePageLabel, type SitePage } from "./site";

/** Footer links, in reading order: about the product first, then the legal pages. */
const LINKS: SitePage[] = ["about", "faq", "contact", "privacy", "terms", "cookies"];

/** Site footer for the landing and its other pages: logo, tagline and page links; below, copyright, place and support email. */
export function Footer({ bordered = false }: { bordered?: boolean }) {
  const { t } = useTranslation();
  const label = usePageLabel();
  return (
    <footer className={`px-6 py-6 text-sm text-muted sm:px-10 ${bordered ? "border-t border-line" : ""}`}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Logo className="scale-90" />
        <span>{t("landing.footer")}</span>
      </div>
      <nav aria-label={t("landing.pages.label")} className="mt-4 flex flex-wrap gap-x-5 gap-y-2">
        {LINKS.map((p) => (
          <a key={p} href={`/${p}`} className="hover:text-ink">
            {label(p)}
          </a>
        ))}
      </nav>
      <div className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-line pt-4 text-[13px]">
        <span>{t("landing.copyright", { year: new Date().getFullYear() })}</span>
        <span aria-hidden>·</span>
        <span>{OPERATOR_CITY}</span>
        <span aria-hidden>·</span>
        <a href={`mailto:${SUPPORT_EMAIL}`} className="hover:text-ink">
          {SUPPORT_EMAIL}
        </a>
      </div>
    </footer>
  );
}
