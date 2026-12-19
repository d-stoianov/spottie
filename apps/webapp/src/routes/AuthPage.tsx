import { Trans, useTranslation } from "react-i18next";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { Button, ErrorNote, Input, Logo } from "@/components/ui";
import { GoogleLogo } from "@/components/GoogleLogo";
import { authClient } from "@/lib/auth";
import { LANDING_URL, appUrl } from "@/lib/urls";
import { useMe } from "@/lib/queries";
import { api } from "@/lib/api";

const GOOGLE_HINT_KEY = "spottie:google-sign-in";

export function AuthPage({ mode }: { mode: "sign-in" | "sign-up" }) {
  const { t } = useTranslation();
  const { data: me } = useMe();
  // Signed-out visitors have no /me, so ask the public endpoint whether Google sign-in is on.
  // Until it answers, assume what it said last time (Google is on in production), so the button doesn't pop in a moment after the page.
  const { data: options } = useQuery({
    queryKey: ["auth-options"],
    queryFn: async () => {
      const res = await api<{ google: boolean }>("/public/auth-options");
      localStorage.setItem(GOOGLE_HINT_KEY, res.google ? "1" : "0");
      return res;
    },
    staleTime: Infinity,
  });
  const showGoogle = options?.google ?? me?.googleEnabled ?? localStorage.getItem(GOOGLE_HINT_KEY) !== "0";
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // After sign-up (or signing in unconfirmed) the API emails a 6-digit code; the session starts once it's confirmed.
  const [step, setStep] = useState<"form" | "code">("form");
  const signUp = mode === "sign-up";
  // Where to go after signing in (e.g. /settings?upgrade=pro). Only paths inside the app, never another site.
  const [params] = useSearchParams();
  const rawNext = params.get("next") ?? "";
  const next = rawNext.startsWith("/") && !rawNext.startsWith("//") && !rawNext.includes("\\") ? rawNext : "/";
  const keepNext = next !== "/" ? `?next=${encodeURIComponent(next)}` : "";

  const enter = async () => {
    await qc.invalidateQueries();
    navigate(next);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    // While in the demo, confirming the new account links the anonymous user, so their album comes along.
    const res = signUp
      ? await authClient.signUp.email({ name: name || email.split("@")[0]!, email, password })
      : await authClient.signIn.email({ email, password });
    setBusy(false);
    if (res.error?.code === "EMAIL_NOT_VERIFIED") return setStep("code");
    if (res.error) return setError(res.error.message ?? t("common.somethingWrong"));
    if (!res.data?.token) return setStep("code");
    await enter();
  };

  if (step === "code") return <CodeStep email={email} onDone={enter} onBack={() => setStep("form")} />;

  return (
    <div className="backdrop flex min-h-dvh items-center justify-center p-4">
      <div className="w-full max-w-md">
      <div className="window p-8">
        <a href={LANDING_URL} className="focus-ring mb-8 inline-flex rounded-lg">
          <Logo />
        </a>
        <h1 className="text-2xl font-semibold">{signUp ? t("auth.createTitle") : t("auth.welcomeBack")}</h1>
        <p className="mb-6 mt-1 text-sm text-muted">
          {signUp
            ? me?.isAnonymous
              ? t("auth.demoMoves")
              : t("auth.freePitch")
            : t("auth.signInHint")}
        </p>
        {showGoogle && (
          <>
            <Button
              variant="secondary"
              className="w-full"
              onClick={() => authClient.signIn.social({ provider: "google", callbackURL: appUrl(next) })}
            >
              <GoogleLogo /> {t("auth.google")}
            </Button>
            <div className="my-5 flex items-center gap-3 text-xs text-muted">
              <span className="h-px flex-1 bg-line" /> {t("auth.or")} <span className="h-px flex-1 bg-line" />
            </div>
          </>
        )}
        <form onSubmit={submit} className="space-y-4">
          {signUp && <Input label={t("auth.name")} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />}
          <Input label={t("auth.email")} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
          <Input
            label={t("auth.password")}
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={signUp ? "new-password" : "current-password"}
            hint={signUp ? t("auth.passwordHint") : undefined}
          />
          <ErrorNote error={error} />
          <Button type="submit" className="w-full" loading={busy}>
            {signUp ? t("auth.createAccount") : t("common.signIn")}
          </Button>
          {signUp && (
            <p className="text-center text-xs leading-relaxed text-muted">
              <Trans
                i18nKey="auth.agree"
                components={{
                  terms: <a href={`${LANDING_URL}/terms`} target="_blank" rel="noreferrer" className="font-medium text-ink underline underline-offset-2" />,
                  privacy: <a href={`${LANDING_URL}/privacy`} target="_blank" rel="noreferrer" className="font-medium text-ink underline underline-offset-2" />,
                }}
              />
            </p>
          )}
        </form>
      </div>
      <p className="mt-6 text-center text-sm text-ink/70">
        {signUp ? t("auth.haveAccount") : t("auth.newHere")}{" "}
        <Link to={`${signUp ? "/sign-in" : "/sign-up"}${keepNext}`} className="focus-ring rounded font-medium text-ink underline underline-offset-4">
          {signUp ? t("common.signIn") : t("auth.createOne")}
        </Link>
      </p>
      </div>
    </div>
  );
}

/** Enter the 6-digit code from the email; confirming signs the user in. */
function CodeStep({ email, onDone, onBack }: { email: string; onDone: () => Promise<void>; onBack: () => void }) {
  const { t } = useTranslation();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resent, setResent] = useState(false);

  const verify = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await authClient.emailOtp.verifyEmail({ email, otp: code.trim() });
    if (res.error) {
      setBusy(false);
      return setError(res.error.code === "INVALID_OTP" || res.error.code === "OTP_EXPIRED" ? t("auth.codeInvalid") : (res.error.message ?? t("common.somethingWrong")));
    }
    await onDone();
  };

  const resend = async () => {
    setError(null);
    const res = await authClient.emailOtp.sendVerificationOtp({ email, type: "email-verification" });
    if (res.error) return setError(res.error.message ?? t("common.somethingWrong"));
    setResent(true);
  };

  return (
    <div className="backdrop flex min-h-dvh items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="window p-8">
          <a href={LANDING_URL} className="focus-ring mb-8 inline-flex rounded-lg">
            <Logo />
          </a>
          <h1 className="text-2xl font-semibold">{t("auth.checkEmail")}</h1>
          <p className="mb-6 mt-1 text-sm text-muted">{t("auth.codeSent", { email })}</p>
          <form onSubmit={verify} className="space-y-4">
            <Input
              label={t("auth.code")}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              inputMode="numeric"
              autoComplete="one-time-code"
              required
              minLength={6}
              maxLength={6}
              autoFocus
              className="text-center font-[family-name:var(--font-display)] font-bold"
              style={{ height: 56, fontSize: 26, letterSpacing: "0.4em" }}
            />
            <ErrorNote error={error} />
            <Button type="submit" className="w-full" loading={busy} disabled={code.length !== 6}>
              {t("auth.confirm")}
            </Button>
          </form>
          <div className="mt-5 flex items-center justify-between text-sm">
            <button type="button" onClick={resend} className="focus-ring rounded font-medium text-coral hover:underline">
              {resent ? t("auth.codeResent") : t("auth.resend")}
            </button>
            <button type="button" onClick={onBack} className="focus-ring rounded text-muted hover:text-ink">
              {t("auth.changeEmail")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
