import { useEffect, useState } from "react";
import { useAuthContext } from "@/lib/auth-context";
import { returnToFromLocation, signInHref } from "@/lib/auth";
import { AuthShell } from "./auth-shell";

const ERRORS: Record<string, string> = {
  email_taken_by_password: "This email already has a practice account with a password. Sign in with your password instead.",
  email_taken_by_provider: "This email already uses Google. Continue with Google instead.",
  email_taken_no_method: "An account with this email exists but has no sign-in method.",
  signup_closed: "Account creation is closed right now.",
  access_code_required: "A pilot access code is required.",
  access_code_invalid: "That access code is not valid.",
};
const FALLBACK = "Google sign-in did not finish. If this email already has a password account, sign in with your password instead.";

/** Where Google sign-in lands. Confirms the session, then returns to the page the resident started from. */
export default function AuthCallbackPage() {
  const { refresh } = useAuthContext();
  const [error] = useState(() => {
    const code = new URLSearchParams(window.location.search).get("error");
    return code ? ERRORS[code] ?? FALLBACK : "";
  });

  useEffect(() => {
    if (error) return;
    refresh().finally(() => { window.location.replace(returnToFromLocation()); });
  }, [error, refresh]);

  if (!error) return <div className="min-h-[100dvh] p-6"><p role="status">Signing you in…</p></div>;
  return (
    <AuthShell title="Sign in to save your drafts">
      <p role="alert" className="rounded-xl bg-destructive/10 px-3 py-2 text-[14px] text-destructive" data-testid="text-sign-in-error">{error}</p>
      <a href={signInHref(returnToFromLocation())} className="mt-4 inline-flex font-semibold text-primary underline underline-offset-4">Back to sign in</a>
    </AuthShell>
  );
}
