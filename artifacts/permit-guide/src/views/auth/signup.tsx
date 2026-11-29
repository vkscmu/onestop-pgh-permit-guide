import { type FormEvent, useEffect, useState } from "react";
import { UserPlus } from "lucide-react";
import { getConfig, getEmailStatus, signup, validateAccessCode } from "@/lib/api";
import { returnToFromLocation, signInHref } from "@/lib/auth";
import type { AppConfig } from "@/lib/types";
import { AuthShell, ErrorText, FIELD, PRIMARY, SECONDARY } from "./auth-shell";
import { continueWithGoogle } from "./google";
import { authErrorMessage } from "./messages";

export default function SignupPage() {
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  // A shared sign-up link carries the code (?code=...), so the invitee does not retype it.
  const [accessCode, setAccessCode] = useState(() =>
    typeof window === "undefined" ? "" : (new URLSearchParams(window.location.search).get("code") ?? "").trim().toUpperCase().slice(0, 64));
  const [accessCodeValid, setAccessCodeValid] = useState(false);
  const [accessCodeError, setAccessCodeError] = useState("");
  const [emailHint, setEmailHint] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => { getConfig().then(setConfig).catch(() => setConfig(null)); }, []);

  const requiresAccessCode = config?.signup_requires_access_code ?? false;
  // Validate a code that arrived in the link, as if the field had been blurred.
  useEffect(() => {
    if (!accessCode || !requiresAccessCode) return;
    void validateAccessCode(accessCode).then(() => setAccessCodeValid(true), (e) => setAccessCodeError(authErrorMessage(e, "signup")));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requiresAccessCode]);
  const googleOffered = config?.social_providers.includes("google") ?? false;
  const loginHref = signInHref(returnToFromLocation(), "login");

  const checkEmail = async () => {
    if (!email.trim()) return;
    const status = await getEmailStatus(email.trim()).catch(() => null);
    setEmailHint(!status?.exists ? "" : status.method === "google"
      ? "This email already uses Google. Continue with Google instead."
      : "This email already has a practice account. Sign in with your password instead.");
  };

  const checkAccessCode = async () => {
    if (!accessCode.trim()) return;
    try {
      await validateAccessCode(accessCode.trim());
      setAccessCodeValid(true);
    } catch (e) {
      setAccessCodeValid(false);
      setAccessCodeError(authErrorMessage(e, "signup"));
    }
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError("");
    try {
      await signup(email.trim(), password, requiresAccessCode ? accessCode.trim() : undefined);
      window.location.href = returnToFromLocation();
      return;
    } catch (e) {
      setError(authErrorMessage(e, "signup"));
    }
    setBusy(false);
  };

  if (config && !config.signup_enabled) {
    return (
      <AuthShell title="Create a practice account">
        <p data-testid="text-signup-closed">Account creation is closed right now.</p>
        <a href={loginHref} className="mt-4 inline-flex font-semibold text-primary underline underline-offset-4">Sign in instead</a>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Create a practice account">
      <form onSubmit={submit} noValidate>
        <label className="block text-[14px] font-semibold" htmlFor="sign-up-email">Email</label>
        <input id="sign-up-email" type="email" autoComplete="email" required value={email}
          onChange={e => { setEmail(e.target.value); setEmailHint(""); }} onBlur={checkEmail}
          className={FIELD} data-testid="input-email" aria-describedby={emailHint ? "sign-up-email-hint" : undefined} />
        {emailHint && <p id="sign-up-email-hint" className="mt-1.5 text-[13px] text-foreground" data-testid="text-email-hint">{emailHint} <a href={loginHref} className="font-semibold underline underline-offset-4">Sign in</a></p>}
        <label className="mt-4 block text-[14px] font-semibold" htmlFor="sign-up-password">Password</label>
        <input id="sign-up-password" type="password" autoComplete="new-password" required value={password}
          onChange={e => setPassword(e.target.value)} className={FIELD} data-testid="input-password" aria-describedby="sign-up-password-rules" />
        <p id="sign-up-password-rules" className="mt-1.5 text-[12.5px] text-muted-foreground">At least 8 characters, not a common password, and not only numbers.</p>
        {requiresAccessCode && <>
          <label className="mt-4 block text-[14px] font-semibold" htmlFor="sign-up-access-code">Pilot access code</label>
          <input id="sign-up-access-code" type="text" autoComplete="off" required value={accessCode}
            onChange={e => { setAccessCode(e.target.value); setAccessCodeValid(false); setAccessCodeError(""); }}
            onBlur={checkAccessCode} className={FIELD} data-testid="input-access-code" />
          {accessCodeError && <ErrorText testId="text-access-code-error">{accessCodeError}</ErrorText>}
        </>}
        {error && <ErrorText>{error}</ErrorText>}
        <button type="submit" disabled={busy || !email.trim() || !password || (requiresAccessCode && !accessCodeValid)}
          className={PRIMARY} data-testid="button-sign-in-submit">
          <UserPlus className="h-4 w-4" aria-hidden />{busy ? "Please wait…" : "Create account"}
        </button>
      </form>
      {googleOffered && (
        <div className="mt-5 border-t border-border pt-5">
          <button type="button" onClick={continueWithGoogle} disabled={requiresAccessCode && !accessCodeValid}
            className={SECONDARY} data-testid="button-provider-google">Continue with Google</button>
        </div>
      )}
      <p className="mt-5 text-[14px]">
        Already have a practice account?{" "}
        <a href={loginHref} className="font-semibold text-primary underline underline-offset-4" data-testid="link-login">Sign in</a>
      </p>
    </AuthShell>
  );
}
