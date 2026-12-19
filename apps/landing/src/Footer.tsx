import { useTranslation } from "react-i18next";
import { Logo } from "@spottie/ui";

export const SUPPORT_EMAIL = "support@spottie.co";
/** Where spottie is run from (shown in the footer and the privacy policy). */
export const OPERATOR_PLACE = "1066 AZ Amsterdam, the Netherlands";

/** Site footer for the landing and legal pages: logo, tagline and links; below, copyright, place and support email. */
export function Footer({ bordered = false }: { bordered?: boolean }) {
  const { t } = useTranslation();
  return (
    <footer className={`px-6 py-6 text-sm text-muted sm:px-10 ${bordered ? "border-t border-line" : ""}`}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Logo className="scale-90" />
        <span className="flex flex-wrap items-center gap-x-5 gap-y-1">
          <span>{t("landing.footer")}</span>
          <a href="/privacy" className="hover:text-ink">
            {t("common.privacy")}
          </a>
          <a href="/terms" className="hover:text-ink">
            {t("common.terms")}
          </a>
        </span>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-line pt-4 text-[13px]">
        <span>{t("landing.copyright", { year: new Date().getFullYear() })}</span>
        <span aria-hidden>·</span>
        <span>1066 AZ Amsterdam</span>
        <span aria-hidden>·</span>
        <a href={`mailto:${SUPPORT_EMAIL}`} className="hover:text-ink">
          {SUPPORT_EMAIL}
        </a>
      </div>
    </footer>
  );
}
