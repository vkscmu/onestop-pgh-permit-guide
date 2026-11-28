import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { useAuthContext } from "@/lib/auth-context";
import { returnToFromLocation } from "@/lib/auth";

export const FIELD = "mt-1 w-full rounded-xl border border-input bg-background px-3 py-2.5 text-[15px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
export const PRIMARY = "mt-5 inline-flex w-full items-center justify-center gap-2 rounded-full bg-primary px-4 py-2.5 text-[15px] font-semibold text-primary-foreground disabled:opacity-50";
export const SECONDARY = "inline-flex w-full items-center justify-center rounded-full border border-border px-4 py-2.5 text-[15px] font-semibold hover:bg-muted disabled:opacity-50";

export function ErrorText({ children, testId = "text-sign-in-error" }: { children: ReactNode; testId?: string }) {
  return <p role="alert" className="mt-4 rounded-xl bg-destructive/10 px-3 py-2 text-[14px] text-destructive" data-testid={testId}>{children}</p>;
}

/**
 * OneStopPGH branding around the template's login/signup forms. Shows the
 * form only to guests; a signed-in resident gets a link back instead.
 */
export function AuthShell({ title, children }: { title: string; children: ReactNode }) {
  const { user, loading } = useAuthContext();
  const back = returnToFromLocation();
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
          <h1 className="font-display mt-6 text-[40px] leading-[1.02] md:text-[52px]">{title}</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-sidebar-foreground/75">
            An account keeps named projects, practice answers and supporting files private to you across devices, and unlocks pilot voice help. It is separate from your OneStopPGH City login.
          </p>
        </div>
      </header>

      <main className="relative z-10 mx-auto -mt-8 max-w-xl px-5 pb-20">
        <div className="rounded-2xl border border-card-border bg-card p-6 shadow-sm">
          {loading ? (
            <p role="status" className="text-muted-foreground">Checking whether you are signed in…</p>
          ) : user ? (
            <div data-testid="text-signed-in">
              <p>You are signed in{user.email ? ` as ${user.email}` : ""}.</p>
              <a href={back} className="mt-4 inline-flex rounded-full bg-primary px-4 py-2 text-[14px] font-semibold text-primary-foreground">Continue</a>
            </div>
          ) : (
            <>
              {children}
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
