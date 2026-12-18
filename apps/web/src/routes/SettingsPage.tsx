import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Crown } from "lucide-react";
import { useNavigate } from "react-router";
import { Avatar, Button, ButtonLink, Card, CardHeader, Chip, PageSpinner } from "@/components/ui";
import { authClient, DRIVE_SCOPE } from "@/lib/auth";
import { useMe } from "@/lib/queries";

export function SettingsPage() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const navigate = useNavigate();
  if (!me) return <PageSpinner />;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="text-2xl font-semibold">Settings</h1>
      <Card className="p-6">
        <CardHeader title="Account" />
        <div className="flex items-center gap-4">
          <Avatar name={me.isAnonymous ? "Guest" : me.name} className="size-14 text-base" />
          <div className="min-w-0 flex-1">
            <p className="font-medium">{me.isAnonymous ? "Demo account" : me.name}</p>
            <p className="text-[15px] text-muted">{me.isAnonymous ? "Not saved. Create an account to keep your album." : me.email}</p>
          </div>
          {me.isAnonymous ? (
            <ButtonLink to="/sign-up">Create free account</ButtonLink>
          ) : (
            <Button
              variant="secondary"
              onClick={async () => {
                await authClient.signOut();
                qc.clear();
                navigate("/");
              }}
            >
              Sign out
            </Button>
          )}
        </div>
      </Card>

      <Card className="p-6">
        <CardHeader title="Plan" action={<Chip>{me.tier === "DEMO" ? "Demo" : me.tier === "PRO" ? "Pro" : "Free"}</Chip>} />
        <ul className="space-y-2 text-[15px]">
          {[
            `${me.limits.albums >= 1000 ? "Unlimited" : me.limits.albums} album${me.limits.albums === 1 ? "" : "s"}`,
            `${me.limits.photosPerAlbum.toLocaleString()} photos per album`,
            me.limits.imports ? "Google Drive, zip and link imports" : "Browser uploads only",
            "Unlimited guest selfie searches",
          ].map((t) => (
            <li key={t} className="flex items-center gap-2.5">
              <CheckCircle2 className="size-[18px] fill-ok text-white" /> {t}
            </li>
          ))}
        </ul>
        {me.tier !== "PRO" && (
          <div className="mt-5 flex items-center justify-between gap-4 rounded-2xl bg-gradient-to-br from-[#ece8ff] to-[#fde8f6] p-4">
            <span className="flex items-center gap-3">
              <span className="grid size-9 place-items-center rounded-lg bg-gradient-to-br from-[#a99bff] to-[#7d6bf5] text-white">
                <Crown className="size-[18px]" />
              </span>
              <span>
                <span className="block font-semibold">Pro</span>
                <span className="text-[13px] text-muted">Unlimited albums, 20,000 photos each</span>
              </span>
            </span>
            <a href="mailto:hello@spotme.app?subject=spot.me%20Pro" className="focus-ring rounded-xl bg-white px-4 py-2 text-sm font-semibold text-primary">
              Upgrade Now
            </a>
          </div>
        )}
      </Card>

      {!me.isAnonymous && (
        <Card className="p-6">
          <CardHeader title="Connected sources" />
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="font-medium">Google Drive</p>
              <p className="text-[13px] text-muted">
                {!me.googleEnabled ? "Not configured on this server." : me.googleDriveConnected ? "Connected: import any folder you can open." : "Connect to import folders."}
              </p>
            </div>
            {me.googleEnabled && !me.googleDriveConnected && (
              <Button variant="secondary" onClick={() => authClient.linkSocial({ provider: "google", scopes: [DRIVE_SCOPE], callbackURL: "/app/settings" })}>
                Connect
              </Button>
            )}
            {me.googleDriveConnected && <Chip>Connected</Chip>}
          </div>
        </Card>
      )}
    </div>
  );
}
