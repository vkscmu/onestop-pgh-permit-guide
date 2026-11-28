"use client";

import { useCallback } from "react";
import { basePath } from "./config";
import { useAuthContext } from "./auth-context";
import type { User } from "./types";

export type AuthUser = User;

function root() {
  return basePath() || "/";
}

/**
 * A same-origin path inside this app, or the app root. Used both to build the
 * sign-in link and, again, before redirecting after sign-in, so a crafted
 * ?returnTo= cannot send a resident to another site.
 */
export function safeReturnPath(path: string | null | undefined): string {
  const base = root();
  if (!path || !path.startsWith("/") || path.startsWith("//") || /[\\\r\n]/.test(path)) return base;
  try {
    const url = new URL(path, "https://permit-guide.invalid");
    if (url.origin !== "https://permit-guide.invalid") return base;
    if (base !== "/" && url.pathname !== base && !url.pathname.startsWith(`${base}/`)) return base;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return base;
  }
}

/** The ?returnTo= value on the current URL, made safe. */
export function returnToFromLocation(): string {
  return safeReturnPath(new URLSearchParams(window.location.search).get("returnTo"));
}

function currentPath() {
  const { pathname, search, hash } = window.location;
  return safeReturnPath(`${pathname}${search}${hash}`);
}

/** An auth page link (login by default) that returns to ``returnTo`` (default: the current page). */
export function signInHref(returnTo?: string, page: "login" | "signup" = "login") {
  return `${basePath()}/auth/${page}?returnTo=${encodeURIComponent(returnTo ?? currentPath())}`;
}

interface AuthState {
  user: AuthUser | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: () => void;
  logout: () => void;
}

/** The resident's session for pages and components (wraps the template's AuthProvider). */
export function useAuth(): AuthState {
  const { user, loading, logout: endSession } = useAuthContext();

  // Read the route when clicked, not when mounted.
  const login = useCallback(() => {
    window.location.href = signInHref();
  }, []);

  const logout = useCallback(() => {
    const returnTo = currentPath();
    // Reload either way so every page re-reads who is signed in.
    void endSession().catch(() => undefined).finally(() => {
      window.location.href = returnTo;
    });
  }, [endSession]);

  return { user, isLoading: loading, isAuthenticated: !!user, login, logout };
}
