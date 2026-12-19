import { useTranslation } from "react-i18next";
import { useState } from "react";
import { useLocation } from "react-router";
import type { MeDto } from "@spottie/shared";
import { ButtonLink, Button, Mark } from "./ui";
import { GoogleLogo } from "./GoogleLogo";
import { authClient } from "@/lib/auth";
import { appUrl } from "@/lib/urls";

/**
 * For demo (anonymous) users: sign up to keep what they made. Signing up with Google or email
 * moves their albums, photos and imports into the new account (Better Auth anonymous linking).
 */
export function DemoBanner({ me, className = "" }: { me: MeDto; className?: string }) {
  const { t } = useTranslation();
  const location = useLocation();
  const [busy, setBusy] = useState(false);
  if (!me.isAnonymous) return null;
  const here = location.pathname + location.search;

  return (
    <div className={`peek relative flex flex-col gap-4 overflow-hidden rounded-[22px] bg-ink p-5 text-white sm:flex-row sm:items-center sm:p-6 ${className}`}>
      <Mark dark className="size-12 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="font-[family-name:var(--font-display)] text-[19px] font-bold leading-tight">{t("demo.bannerTitle")}</p>
        <p className="mt-1 text-[14px] text-white/75">{t("demo.bannerBody")}</p>
      </div>
      <div className="flex flex-wrap gap-2.5">
        {me.googleEnabled && (
          <Button
            variant="secondary"
            loading={busy}
            onClick={async () => {
              setBusy(true);
              await authClient.signIn.social({ provider: "google", callbackURL: appUrl(here) });
            }}
          >
            <GoogleLogo /> {t("auth.google")}
          </Button>
        )}
        <ButtonLink to={`/sign-up?next=${encodeURIComponent(here)}`}>{t("demo.signUpEmail")}</ButtonLink>
      </div>
    </div>
  );
}
