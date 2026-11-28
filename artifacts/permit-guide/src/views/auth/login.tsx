import { type FormEvent, useEffect, useState } from "react";
import { LogIn } from "lucide-react";
import { getConfig, login } from "@/lib/api";
import { returnToFromLocation, signInHref } from "@/lib/auth";
import type { AppConfig } from "@/lib/types";
import { AuthShell, ErrorText, FIELD, PRIMARY, SECONDARY } from "./auth-shell";
import { continueWithGoogle } from "./google";
import { authErrorMessage } from "./messages";

const SOCIAL_FAILED = "Google sign-in did not finish. If this email already has a password account, sign in with your password instead.";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(() => new URLSearchParams(window.location.search).get("error") === "social" ? SOCIAL_FAILED : "");
  const [config, setConfig] = useState<AppConfig | null>(null);

  useEffect(() => { getConfig().then(setConfig).catch(() => setConfig(null)); }, []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError("");
    try {
      await login(email.trim(), password);
      // A full load so every page re-reads the session and the rotated CSRF cookie.
      window.location.href = returnToFromLocation();
      return;
    } catch (e) {
      setError(authErrorMessage(e, "login"));
    }
    setBusy(false);
  };

  return (
    <AuthShell title="Sign in to save your drafts">
      <form onSubmit={submit} noValidate>
        <label className="block text-[14px] font-semibold" htmlFor="sign-in-email">Email</label>
        <input id="sign-in-email" type="email" autoComplete="email" required value={email}
          onChange={e => setEmail(e.target.value)} className={FIELD} data-testid="input-email" />
        <label className="mt-4 block text-[14px] font-semibold" htmlFor="sign-in-password">Password</label>
        <input id="sign-in-password" type="password" autoComplete="current-password" required value={password}
          onChange={e => setPassword(e.target.value)} className={FIELD} data-testid="input-password" />
        {error && <ErrorText>{error}</ErrorText>}
        <button type="submit" disabled={busy || !email.trim() || !password} className={PRIMARY} data-testid="button-sign-in-submit">
          <LogIn className="h-4 w-4" aria-hidden />{busy ? "Please wait…" : "Sign in"}
        </button>
      </form>
      {config?.social_providers.includes("google") && (
        <div className="mt-5 border-t border-border pt-5">
          <button type="button" onClick={continueWithGoogle} className={SECONDARY} data-testid="button-provider-google">Continue with Google</button>
        </div>
      )}
      {config?.signup_enabled !== false && (
        <p className="mt-5 text-[14px]">
          No practice account yet?{" "}
          <a href={signInHref(returnToFromLocation(), "signup")} className="font-semibold text-primary underline underline-offset-4" data-testid="link-signup">Create one</a>
        </p>
      )}
    </AuthShell>
  );
}
