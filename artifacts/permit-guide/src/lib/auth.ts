import { useCallback, useEffect, useState } from "react";
import type { AuthUser } from "@workspace/api-client-react";
import { readCsrfToken } from "@workspace/api-client-react";

export type { AuthUser };

/** allauth's headless browser API, served by the Django backend. */
export const ALLAUTH = "/api/_allauth/browser/v1";

function base() {
  return import.meta.env.BASE_URL.replace(/\/+$/, "") || "/";
}

/**
 * A same-origin path inside this artifact, or the artifact root. Used both to
 * build the sign-in link and, again, before redirecting after sign-in, so a
 * crafted ?returnTo= cannot send a resident to another site.
 */
export function safeReturnPath(path: string | null | undefined): string {
  const root = base();
  if (!path || !path.startsWith("/") || path.startsWith("//") || /[\\\r\n]/.test(path)) return root;
  try {
    const url = new URL(path, "https://permit-guide.invalid");
    if (url.origin !== "https://permit-guide.invalid") return root;
    if (root !== "/" && url.pathname !== root && !url.pathname.startsWith(`${root}/`)) return root;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return root;
  }
}

function currentPath() {
  const { pathname, search, hash } = window.location;
  return safeReturnPath(`${pathname}${search}${hash}`);
}

/** The sign-in page link that returns to ``returnTo`` (default: the current page). */
export function signInHref(returnTo?: string) {
  const root = base();
  return `${root === "/" ? "" : root}/sign-in?returnTo=${encodeURIComponent(returnTo ?? currentPath())}`;
}

/** Calls allauth with the session cookie and Django's CSRF token. */
export async function allauth(method: string, path: string, body?: unknown) {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const token = readCsrfToken();
  if (token && method !== "GET") headers["X-CSRFToken"] = token;
  const response = await fetch(`${ALLAUTH}${path}`, {
    method, headers, credentials: "include", body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await response.json().catch(() => null) as
    | { status?: number; errors?: { message: string; param?: string }[]; data?: unknown; meta?: unknown }
    | null;
  return { status: response.status, data };
}

/** Fetching the user also sets the csrftoken cookie that writes echo back. */
export async function fetchCurrentUser(): Promise<AuthUser | null> {
  const res = await fetch("/api/auth/user", { credentials: "include" });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return ((await res.json()) as { user: AuthUser | null }).user ?? null;
}

interface AuthState {
  user: AuthUser | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: () => void;
  logout: () => void;
}

export function useAuth(): AuthState {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetchCurrentUser()
      .then(found => { if (!cancelled) { setUser(found); setIsLoading(false); } })
      .catch(() => { if (!cancelled) { setUser(null); setIsLoading(false); } });
    return () => { cancelled = true; };
  }, []);

  // Read the route when clicked, not when mounted.
  const login = useCallback(() => {
    window.location.href = signInHref();
  }, []);

  const logout = useCallback(() => {
    const returnTo = currentPath();
    // allauth answers a successful sign-out with 401 (no session). Reload either way
    // so every page re-reads who is signed in.
    void allauth("DELETE", "/auth/session").catch(() => undefined).finally(() => {
      window.location.href = returnTo;
    });
  }, []);

  return { user, isLoading, isAuthenticated: !!user, login, logout };
}
