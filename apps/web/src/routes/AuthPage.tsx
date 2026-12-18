import { useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { Button, ErrorNote, Input, Logo } from "@/components/ui";
import { authClient } from "@/lib/auth";
import { useMe } from "@/lib/queries";

export function AuthPage({ mode }: { mode: "sign-in" | "sign-up" }) {
  const { data: me } = useMe();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const signUp = mode === "sign-up";

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    // While in the demo, signing up or in links the anonymous user, so their album comes along.
    const res = signUp
      ? await authClient.signUp.email({ name: name || email.split("@")[0]!, email, password })
      : await authClient.signIn.email({ email, password });
    setBusy(false);
    if (res.error) return setError(res.error.message ?? "Something went wrong");
    await qc.invalidateQueries();
    navigate("/app");
  };

  return (
    <div className="backdrop flex min-h-dvh items-center justify-center p-4">
      <div className="w-full max-w-md">
      <div className="window p-8">
        <Link to="/" className="focus-ring mb-8 inline-flex rounded-lg">
          <Logo />
        </Link>
        <h1 className="text-2xl font-semibold">{signUp ? "Create your account" : "Welcome back"}</h1>
        <p className="mb-6 mt-1 text-sm text-muted">
          {signUp
            ? me?.isAnonymous
              ? "Your demo album will move to your new account."
              : "Free: 3 albums, 500 photos each, bulk imports."
            : "Sign in to manage your albums."}
        </p>
        {me?.googleEnabled && (
          <>
            <Button
              variant="secondary"
              className="w-full"
              onClick={() => authClient.signIn.social({ provider: "google", callbackURL: "/app" })}
            >
              <GoogleIcon /> Continue with Google
            </Button>
            <div className="my-5 flex items-center gap-3 text-xs text-muted">
              <span className="h-px flex-1 bg-line" /> or <span className="h-px flex-1 bg-line" />
            </div>
          </>
        )}
        <form onSubmit={submit} className="space-y-4">
          {signUp && <Input label="Name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />}
          <Input label="Email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
          <Input
            label="Password"
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={signUp ? "new-password" : "current-password"}
            hint={signUp ? "At least 8 characters" : undefined}
          />
          <ErrorNote error={error} />
          <Button type="submit" className="w-full" loading={busy}>
            {signUp ? "Create account" : "Sign in"}
          </Button>
        </form>
      </div>
      <p className="mt-6 text-center text-sm text-ink/70">
        {signUp ? "Already have an account? " : "New to spot.me? "}
        <Link to={signUp ? "/sign-in" : "/sign-up"} className="focus-ring rounded font-medium text-ink underline underline-offset-4">
          {signUp ? "Sign in" : "Create one"}
        </Link>
      </p>
      </div>
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-4" aria-hidden>
      <path fill="#EA4335" d="M12 10.2v3.9h5.5c-.24 1.4-1.7 4.1-5.5 4.1-3.3 0-6-2.7-6-6.1s2.7-6.1 6-6.1c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.5 14.6 2.5 12 2.5 6.8 2.5 2.6 6.7 2.6 12s4.2 9.5 9.4 9.5c5.4 0 9-3.8 9-9.2 0-.6-.1-1.1-.2-1.6H12z" />
    </svg>
  );
}
