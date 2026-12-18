import { useTranslation } from "react-i18next";
import { resetAnalytics } from "@spottie/ui";
import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Crown } from "lucide-react";
import { Avatar, Button, ButtonLink, Card, CardHeader, Chip, PageSpinner } from "@/components/ui";
import { LANDING_URL } from "@/lib/urls";
import { authClient, connectGoogle, DRIVE_SCOPE, PHOTOS_PICKER_SCOPE } from "@/lib/auth";
import { useMe } from "@/lib/queries";
import { fmt } from "@/i18n";
import { PLAN_PRICING } from "@spottie/shared";

export function SettingsPage() {
  const { t } = useTranslation();
  const { data: me } = useMe();
  const qc = useQueryClient();
  if (!me) return <PageSpinner />;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="text-2xl font-semibold">{t("settings.title")}</h1>
      <Card className="p-6">
        <CardHeader title={t("settings.account")} />
        <div className="flex items-center gap-4">
          <Avatar name={me.isAnonymous ? t("shell.guest") : me.name} className="size-14 text-base" />
          <div className="min-w-0 flex-1">
            <p className="font-medium">{me.isAnonymous ? t("shell.demoAccount") : me.name}</p>
            <p className="text-[15px] text-muted">{me.isAnonymous ? t("settings.notSavedHint") : me.email}</p>
          </div>
          {me.isAnonymous ? (
            <ButtonLink to="/sign-up">{t("common.createFreeAccount")}</ButtonLink>
          ) : (
            <Button
              variant="secondary"
              onClick={async () => {
                await authClient.signOut();
                resetAnalytics();
                qc.clear();
                window.location.assign(LANDING_URL);
              }}
            >
              {t("common.signOut")}
            </Button>
          )}
        </div>
      </Card>

      <Card className="p-6">
        <CardHeader title={t("settings.plan")} action={<Chip>{t(`settings.tier.${me.tier}`)}</Chip>} />
        <ul className="space-y-2 text-[15px]">
          {[
            me.limits.albums >= 1000 ? t("settings.unlimitedAlbums") : t("settings.albums", { count: me.limits.albums }),
            t("settings.photosPerAlbum", { count: me.limits.photosPerAlbum }),
            me.limits.imports ? t("settings.importsAll") : t("settings.browserOnly"),
            t("settings.unlimitedSearches"),
          ].map((t) => (
            <li key={t} className="flex items-center gap-2.5">
              <CheckCircle2 className="size-[18px] fill-ok text-white" /> {t}
            </li>
          ))}
        </ul>
        {me.tier !== "PRO" && (
          <div className="mt-5 flex items-center justify-between gap-4 rounded-2xl bg-ink p-4 text-white">
            <span className="flex items-center gap-3">
              <span className="grid size-9 place-items-center rounded-xl bg-white/10 text-primary">
                <Crown className="size-[18px]" strokeWidth={2} />
              </span>
              <span>
                <span className="block font-semibold">{t("settings.pro")}</span>
                <span className="text-[13px] text-white/70">{t("settings.proPitch", { price: fmt.eur(PLAN_PRICING.PRO.eurPerMonth), storage: fmt.n(PLAN_PRICING.PRO.storageGb), extraPrice: fmt.eur(PLAN_PRICING.EXTRA_STORAGE.eurPerMonth), extraGb: fmt.n(PLAN_PRICING.EXTRA_STORAGE.storageGb) })}</span>
              </span>
            </span>
            <a href="mailto:hello@spottie.co?subject=spottie%20Pro" className="btn btn-md btn-primary">
              {t("common.upgradeNow")}
            </a>
          </div>
        )}
      </Card>

      {!me.isAnonymous && (
        <Card className="p-6">
          <CardHeader title={t("settings.sources")} />
          <div className="flex items-center justify-between gap-4 border-b border-line pb-4">
            <div>
              <p className="font-medium">Google Photos</p>
              <p className="text-[13px] text-muted">
                {!me.googleEnabled ? t("settings.notConfigured") : me.googlePhotosConnected ? t("settings.photosConnected") : t("settings.photosConnect")}
              </p>
            </div>
            {me.googleEnabled && !me.googlePhotosConnected && (
              <Button variant="secondary" onClick={() => connectGoogle(PHOTOS_PICKER_SCOPE, { drive: me.googleDriveConnected, photos: false }, "/settings")}>
                {t("common.connect")}
              </Button>
            )}
            {me.googlePhotosConnected && <Chip>{t("common.connected")}</Chip>}
          </div>
          <div className="flex items-center justify-between gap-4 pt-4">
            <div>
              <p className="font-medium">Google Drive</p>
              <p className="text-[13px] text-muted">
                {!me.googleEnabled ? t("settings.notConfigured") : me.googleDriveConnected ? t("settings.driveConnected") : t("settings.driveConnect")}
              </p>
            </div>
            {me.googleEnabled && !me.googleDriveConnected && (
              <Button variant="secondary" onClick={() => connectGoogle(DRIVE_SCOPE, { drive: false, photos: me.googlePhotosConnected }, "/settings")}>
                {t("common.connect")}
              </Button>
            )}
            {me.googleDriveConnected && <Chip>{t("common.connected")}</Chip>}
          </div>
        </Card>
      )}
    </div>
  );
}
