"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useAuth, signInHref } from "@/lib/auth";

/**
 * Typed AI help costs tokens, so it needs an account. Browsing and filling in
 * the form stay open; this replaces only the place where a question is typed.
 */
export function SignedInOnly({ children, tone = "panel" }: { children: ReactNode; tone?: "panel" | "page" }) {
  const { isAuthenticated, isLoading } = useAuth();
  if (isAuthenticated || isLoading) return <>{children}</>;
  const panel = tone === "panel";
  return (
    <div
      className={panel ? "border-t border-sidebar-border p-4 text-[13px]" : "m-3 rounded-2xl border border-input bg-card p-4 text-[14px]"}
      data-testid="prompt-sign-in-for-help"
    >
      <p className="font-semibold">Sign in to ask the AI helper</p>
      <p className={panel ? "mt-1 text-sidebar-foreground/70" : "mt-1 text-muted-foreground"}>
        Typed and spoken help is limited to practice accounts. The form, field checks and county lookup keep working without one, and your answers stay on this device.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Link href={signInHref()} className={panel ? "rounded-full bg-sidebar-primary px-4 py-1.5 font-semibold text-sidebar-primary-foreground" : "rounded-full bg-primary px-4 py-1.5 font-semibold text-primary-foreground"} data-testid="link-sign-in-for-help">Sign in</Link>
        <Link href={signInHref(undefined, "signup")} className={panel ? "rounded-full border border-sidebar-border px-4 py-1.5 font-semibold" : "rounded-full border border-input px-4 py-1.5 font-semibold"}>Create an account</Link>
      </div>
    </div>
  );
}
