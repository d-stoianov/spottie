import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { Mark } from "@/components/ui";

export function NotFound() {
  const { t } = useTranslation();
  return (
    <div className="backdrop grid min-h-dvh place-items-center p-4">
      <div className="window w-full max-w-md p-10 text-center">
        <Mark className="mx-auto size-24" />
        <h1 className="mt-6 text-3xl">{t("notFound.title")}</h1>
        <p className="mt-2 text-muted">{t("notFound.body")}</p>
        <Link to="/" className="btn btn-md btn-primary mt-6">
          {t("notFound.home")}
        </Link>
      </div>
    </div>
  );
}
