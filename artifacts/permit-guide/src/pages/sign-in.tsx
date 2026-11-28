import { type FormEvent, useEffect, useState } from "react";
import { ArrowLeft, LogIn, UserPlus } from "lucide-react";
import { readCsrfToken } from "@workspace/api-client-react";
import { ALLAUTH, allauth, fetchCurrentUser, safeReturnPath, type AuthUser } from "@/lib/auth";

type Mode = "signin" | "signup";
type Provider = { id: string; name: string };

function returnTo() {
  return safeReturnPath(new URLSearchParams(window.location.search).get("returnTo"));
}

const FAILURE = "Sign-in is unavailable right now. Your drafts in this browser are unchanged; please try again.";

function messageFrom(result: Awaited<ReturnType<typeof allauth>>, mode: Mode) {
  const errors = result.data?.errors;
  if (errors?.length) return errors.map(e => e.message).join(" ");
  if (result.status === 409) return "You are already signed in. Reload the page to continue.";
  if (result.status === 429) return "Too many attempts. Wait a few minutes and try again.";
  if (result.status === 401 && mode === "signup") return "Check your email to confirm your address, then sign in.";
  return FAILURE;
}

/** Google uses a full-page form POST so allauth can redirect to Google and back. */
function startProvider(provider: string) {
  const form = document.createElement("form");
  form.method = "POST";
  form.action = `${ALLAUTH}/auth/provider/redirect`;
  const fields: Record<string, string> = {
    provider, process: "login",
    callback_url: new URL(returnTo(), window.location.origin).toString(),
    csrfmiddlewaretoken: readCsrfToken() ?? "",
  };
  for (const [name, value] of Object.entries(fields)) {
    const input = document.createElement("input");
    input.type = "hidden"; input.name = name; input.value = value;
    form.appendChild(input);
  }
  document.body.appendChild(form);
  form.submit();
}

export default function SignInPage() {
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(() =>
    new URLSearchParams(window.location.search).get("error") === "social"
      ? "Google sign-in did not finish. If this email already has a password account, sign in with your password instead."
      : "");
  const [user, setUser] = useState<AuthUser | null | undefined>(undefined);
  const [providers, setProviders] = useState<Provider[]>([]);

  useEffect(() => {
    // Loads the current user (and the CSRF cookie) before any form is sent.
    fetchCurrentUser().then(setUser).catch(() => setUser(null));
    allauth("GET", "/config").then(result => {
      const config = result.data?.data as { socialaccount?: { providers?: Provider[] } } | undefined;
      setProviders(config?.socialaccount?.providers ?? []);
    }).catch(() => setProviders([]));
  }, []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError("");
    try {
      const result = await allauth("POST", mode === "signin" ? "/auth/login" : "/auth/signup", { email: email.trim(), password });
      if (result.status === 200) {
        window.location.href = returnTo();
        return;
      }
      setError(messageFrom(result, mode));
    } catch {
      setError(FAILURE);
    }
    setBusy(false);
  };

  const field = "mt-1 w-full rounded-xl border border-input bg-background px-3 py-2.5 text-[15px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
  const back = returnTo();

  return (
    <div className="paper-grain relative min-h-[100dvh]">
      <header className="relative z-10 bg-sidebar text-sidebar-foreground">
        <div className="bg-sidebar-primary text-sidebar-primary-foreground">
          <p className="mx-auto max-w-6xl px-5 py-1.5 text-center text-[12px] font-semibold tracking-wide">
            Practice space · Not a City of Pittsburgh account · Nothing here is filed, paid or verified
          </p>
        </div>
        <div className="mx-auto max-w-xl px-5 pb-14 pt-6">
          <a href={back}
            className="inline-flex items-center gap-1.5 text-[13px] font-semibold underline-offset-4 hover:underline" data-testid="link-sign-in-back">
            <ArrowLeft className="h-4 w-4" aria-hidden />Back without signing in
          </a>
          <h1 className="font-display mt-6 text-[40px] leading-[1.02] md:text-[52px]">
            {mode === "signin" ? "Sign in to save your drafts" : "Create a practice account"}
          </h1>
          <p className="mt-3 text-[15px] leading-relaxed text-sidebar-foreground/75">
            An account keeps named projects, practice answers and supporting files private to you across devices, and unlocks pilot voice help. It is separate from your OneStopPGH City login.
          </p>
        </div>
      </header>

      <main className="relative z-10 mx-auto -mt-8 max-w-xl px-5 pb-20">
        <div className="rounded-2xl border border-card-border bg-card p-6 shadow-sm">
          {user === undefined ? (
            <p role="status" className="text-muted-foreground">Checking whether you are signed in…</p>
          ) : user ? (
            <div data-testid="text-signed-in">
              <p>You are signed in{user.email ? ` as ${user.email}` : ""}.</p>
              <a href={back} className="mt-4 inline-flex rounded-full bg-primary px-4 py-2 text-[14px] font-semibold text-primary-foreground">Continue</a>
            </div>
          ) : (
            <>
              <div role="tablist" aria-label="Account" className="mb-5 grid grid-cols-2 gap-1 rounded-full bg-muted p-1 text-[14px] font-semibold">
                {(["signin", "signup"] as const).map(m => (
                  <button key={m} type="button" role="tab" aria-selected={mode === m} data-testid={`tab-${m}`}
                    onClick={() => { setMode(m); setError(""); }}
                    className={`rounded-full px-3 py-2 ${mode === m ? "bg-background shadow-sm" : "text-muted-foreground"}`}>
                    {m === "signin" ? "Sign in" : "Create account"}
                  </button>
                ))}
              </div>
              <form onSubmit={submit} noValidate>
                <label className="block text-[14px] font-semibold" htmlFor="sign-in-email">Email</label>
                <input id="sign-in-email" type="email" autoComplete="email" required value={email}
                  onChange={e => setEmail(e.target.value)} className={field} data-testid="input-email" />
                <label className="mt-4 block text-[14px] font-semibold" htmlFor="sign-in-password">Password</label>
                <input id="sign-in-password" type="password" required value={password}
                  autoComplete={mode === "signin" ? "current-password" : "new-password"}
                  onChange={e => setPassword(e.target.value)} className={field} data-testid="input-password" />
                {mode === "signup" && <p className="mt-1.5 text-[12.5px] text-muted-foreground">At least 8 characters, not a common password, and not only numbers.</p>}
                {error && <p role="alert" className="mt-4 rounded-xl bg-destructive/10 px-3 py-2 text-[14px] text-destructive" data-testid="text-sign-in-error">{error}</p>}
                <button type="submit" disabled={busy || !email.trim() || !password}
                  className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-full bg-primary px-4 py-2.5 text-[15px] font-semibold text-primary-foreground disabled:opacity-50" data-testid="button-sign-in-submit">
                  {mode === "signin" ? <LogIn className="h-4 w-4" aria-hidden /> : <UserPlus className="h-4 w-4" aria-hidden />}
                  {busy ? "Please wait…" : mode === "signin" ? "Sign in" : "Create account"}
                </button>
              </form>
              {providers.length > 0 && (
                <div className="mt-5 border-t border-border pt-5">
                  {providers.map(p => (
                    <button key={p.id} type="button" onClick={() => startProvider(p.id)} data-testid={`button-provider-${p.id}`}
                      className="inline-flex w-full items-center justify-center rounded-full border border-border px-4 py-2.5 text-[15px] font-semibold hover:bg-muted">
                      Continue with {p.name}
                    </button>
                  ))}
                </div>
              )}
              <p className="mt-5 text-[12.5px] leading-relaxed text-muted-foreground">
                Guests can still use every simulator; answers then stay in this browser only.
              </p>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
