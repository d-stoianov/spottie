import { useTranslation } from "react-i18next";

/** Site-wide facts shared by the footer and the pages (kept apart from both so neither imports the other). */
export const SUPPORT_EMAIL = "support@spottie.co";
/** Where spottie is run from: postcode and city (the footer), and with the country (privacy policy, about, contact). */
export const OPERATOR_CITY = "1066 AZ Amsterdam";
export const OPERATOR_PLACE = `${OPERATOR_CITY}, the Netherlands`;

/** The site's pages besides the landing page (Legal.tsx), each at /<name>. */
export type SitePage = "privacy" | "terms" | "cookies" | "about" | "faq" | "contact";

/** A page's short name, for the header and footer links. */
export function usePageLabel() {
  const { t } = useTranslation();
  return (page: SitePage) => (page === "privacy" || page === "terms" ? t(`common.${page}`) : t(`landing.pages.${page}`));
}
