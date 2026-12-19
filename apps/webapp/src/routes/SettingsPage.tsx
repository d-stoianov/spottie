import { useTranslation } from "react-i18next";
import { resetAnalytics } from "@spottie/ui";
import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, CreditCard, Crown } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import type { MeDto } from "@spottie/shared";
import { Avatar, Button, ButtonLink, Card, CardHeader, Chip, ErrorNote, PageSpinner } from "@/components/ui";
import { PRO_MAILTO, useBilling } from "@/lib/billing";
import { api } from "@/lib/api";
import { GoogleLogo } from "@/components/GoogleLogo";
import { appUrl } from "@/lib/urls";
import { LANDING_URL } from "@/lib/urls";
import { authClient, connectGoogle, DRIVE_SCOPE, PHOTOS_PICKER_SCOPE } from "@/lib/auth";
import { useMe } from "@/lib/queries";
import { fmt } from "@/i18n";
import { PLAN_PRICING } from "@spottie/shared";

export function SettingsPage() {
  const { t } = useTranslation();
  const { data: me } = useMe();
  const qc = useQueryClient();
  const billing = useBilling();
  const [params, setParams] = useSearchParams();
  const returned = params.get("billing");
  const autoUpgrade = useRef(false);

  // Back from Stripe Checkout: the webhook flips the plan within seconds, so refresh until it shows.
  useEffect(() => {
    if (returned !== "success") return;
    const timer = setInterval(() => qc.invalidateQueries({ queryKey: ["me"] }), 2000);
    const stop = setTimeout(() => clearInterval(timer), 30_000);
    return () => (clearInterval(timer), clearTimeout(stop));
  }, [returned, qc]);

  // ?upgrade=pro (from the landing page's Pro button) goes straight to Checkout once.
  useEffect(() => {
    if (!me || autoUpgrade.current || params.get("upgrade") !== "pro") return;
    autoUpgrade.current = true;
    setParams((p) => (p.delete("upgrade"), p), { replace: true });
    if (me.billing.enabled && !me.isAnonymous && me.tier !== "PRO") billing.upgrade();
  }, [me, params, setParams, billing]);

  if (!me) return <PageSpinner />;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="text-2xl font-semibold">{t("settings.title")}</h1>
      {returned === "success" && (
        <p className="rounded-2xl border border-ok/25 bg-ok/10 px-4 py-3 text-[15px] text-ink">
          {me.tier === "PRO" ? t("billing.welcomePro") : t("billing.activating")}
        </p>
      )}
      {returned === "cancelled" && <p className="rounded-2xl border border-line bg-white px-4 py-3 text-[15px] text-muted">{t("billing.cancelled")}</p>}
      <Card className="p-6">
        <CardHeader title={t("settings.account")} />
        <div className="flex items-center gap-4">
          <Avatar name={me.isAnonymous ? t("shell.guest") : me.name} src={me.avatarUrl} className="size-14 text-base" />
          <div className="min-w-0 flex-1">
            <p className="font-medium">{me.isAnonymous ? t("shell.demoAccount") : me.name}</p>
            <p className="text-[15px] text-muted">{me.isAnonymous ? t("settings.notSavedHint") : me.email}</p>
            {!me.isAnonymous && <PhotoActions me={me} />}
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
        {!me.isAnonymous && me.googleEnabled && <GoogleSignInRow me={me} />}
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
            {me.billing.enabled && !me.isAnonymous ? (
              <Button onClick={billing.upgrade} loading={billing.busy === "checkout"}>
                {t("common.upgradeNow")}
              </Button>
            ) : me.isAnonymous ? (
              <ButtonLink to="/sign-up">{t("common.createFreeAccount")}</ButtonLink>
            ) : (
              <a href={PRO_MAILTO} className="btn btn-md btn-primary">
                {t("common.upgradeNow")}
              </a>
            )}
          </div>
        )}
        {me.tier !== "PRO" && <div className="mt-3"><ErrorNote error={billing.error} /></div>}
      </Card>

      {!me.isAnonymous && (me.billing.enabled || me.billing.hasAccount) && <BillingCard me={me} billing={billing} />}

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

/** Subscription status, renewal, and Stripe's portal for card, invoices and billing details (address, VAT ID). */
function BillingCard({ me, billing }: { me: MeDto; billing: ReturnType<typeof useBilling> }) {
  const { t } = useTranslation();
  const { status, periodEnd, cancelAtPeriodEnd, hasAccount } = me.billing;
  const date = periodEnd ? fmt.longDate(periodEnd) : "";
  const line =
    status === "past_due"
      ? t("billing.pastDue")
      : me.tier === "PRO" && status && periodEnd
        ? cancelAtPeriodEnd
          ? t("billing.ends", { date })
          : t("billing.renews", { date, price: fmt.eur(PLAN_PRICING.PRO.eurPerMonth) })
        : me.tier === "PRO"
          ? t("billing.manualPro")
          : status === "canceled"
            ? t("billing.ended")
            : t("billing.none");
  return (
    <Card className="p-6">
      <CardHeader title={t("billing.title")} />
      <div className="flex items-start gap-4">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary-soft text-coral">
          <CreditCard className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className={`text-[15px] ${status === "past_due" ? "font-medium text-danger" : "text-ink"}`}>{line}</p>
          <p className="mt-1 text-[13.5px] text-muted">{t("billing.detailsHint")}</p>
        </div>
        {hasAccount && (
          <Button variant="secondary" onClick={billing.manage} loading={billing.busy === "portal"}>
            {t("billing.manage")}
          </Button>
        )}
      </div>
      <div className="mt-3">
        <ErrorNote error={me.tier === "PRO" ? billing.error : null} />
      </div>
    </Card>
  );
}

/** Link Google so "Continue with Google" signs into this account; unlink only if a password remains. */
function GoogleSignInRow({ me }: { me: MeDto }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [params] = useSearchParams();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Better Auth sends errors back on the callback URL, e.g. ?error=account_already_linked_to_different_user.
  const callbackError = params.get("error");
  const shownError =
    error ?? (callbackError ? (callbackError.includes("already_linked") ? t("settings.googleTaken") : t("settings.googleFailed")) : null);

  const link = async () => {
    setBusy(true);
    setError(null);
    const res = await authClient.linkSocial({ provider: "google", callbackURL: appUrl("/settings") });
    if (res.error) {
      setBusy(false);
      setError(res.error.message ?? t("common.somethingWrong"));
    }
  };
  const unlink = async () => {
    if (!me.googleAccountId) return;
    setBusy(true);
    setError(null);
    const res = await authClient.unlinkAccount({ accountId: me.googleAccountId });
    setBusy(false);
    if (res.error) return setError(res.error.message ?? t("common.somethingWrong"));
    await qc.invalidateQueries({ queryKey: ["me"] });
  };

  return (
    <div className="mt-5 border-t border-line pt-5">
      <div className="flex items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-line bg-white">
            <GoogleLogo className="size-5" />
          </span>
          <div className="min-w-0">
            <p className="font-medium">{t("settings.googleSignIn")}</p>
            <p className="text-[13px] text-muted">
              {me.googleLinked
                ? me.hasPassword
                  ? me.googleDriveConnected || me.googlePhotosConnected
                    ? t("settings.googleLinkedImports")
                    : t("settings.googleLinked")
                  : t("settings.googleOnly")
                : t("settings.googleLink")}
            </p>
          </div>
        </div>
        {me.googleLinked ? (
          me.hasPassword ? (
            <Button variant="secondary" onClick={unlink} loading={busy}>
              {t("settings.googleUnlink")}
            </Button>
          ) : (
            <Chip>{t("common.connected")}</Chip>
          )
        ) : (
          <Button variant="secondary" onClick={link} loading={busy}>
            {t("settings.googleLinkButton")}
          </Button>
        )}
      </div>
      {shownError && (
        <div className="mt-3">
          <ErrorNote error={shownError} />
        </div>
      )}
    </div>
  );
}

/** Profile photo: upload one, use the Google picture, or remove it (initials). */
function PhotoActions({ me }: { me: MeDto }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<"upload" | "google" | "remove" | null>(null);
  const [error, setError] = useState<unknown>(null);

  const run = async (kind: "upload" | "google" | "remove", request: () => Promise<unknown>) => {
    setBusy(kind);
    setError(null);
    try {
      await request();
      await qc.invalidateQueries({ queryKey: ["me"] });
    } catch (e) {
      setError(e);
    } finally {
      setBusy(null);
    }
  };
  const upload = (file: File) => {
    if (file.size > 8 * 1024 * 1024) return setError(t("settings.photoTooBig"));
    const form = new FormData();
    form.append("file", file);
    run("upload", () => api("/me/avatar", { method: "POST", body: form }));
  };

  const link = "focus-ring rounded text-[13px] font-medium disabled:opacity-50";
  return (
    <div className="mt-1.5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <button type="button" className={`${link} text-coral hover:underline`} disabled={!!busy} onClick={() => input.current?.click()}>
          {busy === "upload" ? t("settings.photoUploading") : me.avatarUrl ? t("settings.photoChange") : t("settings.photoUpload")}
        </button>
        {me.canUseGooglePhoto && (
          <button type="button" className={`${link} text-ink/70 hover:text-ink`} disabled={!!busy} onClick={() => run("google", () => api("/me/avatar/google", { method: "POST" }))}>
            {t("settings.photoGoogle")}
          </button>
        )}
        {me.avatarUrl && (
          <button type="button" className={`${link} text-muted hover:text-ink`} disabled={!!busy} onClick={() => run("remove", () => api("/me/avatar", { method: "DELETE" }))}>
            {t("settings.photoRemove")}
          </button>
        )}
      </div>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif,image/heic,image/heif"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) upload(file);
        }}
      />
      {error ? (
        <div className="mt-2">
          <ErrorNote error={error} />
        </div>
      ) : null}
    </div>
  );
}

