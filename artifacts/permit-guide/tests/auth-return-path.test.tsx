import { renderHook, cleanup } from "@testing-library/react";
import type { ReactNode } from "react";
import { AuthProvider } from "../src/lib/auth-context";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { safeReturnPath, signInHref, useAuth } from "../src/lib/auth";

const origin = "https://permit.example";
let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_BASE_PATH", "");
  fetchMock = vi.fn((url: string) => url.includes("/_allauth/")
    ? Promise.resolve(new Response(JSON.stringify({ status: 401 }), { status: 401 }))
    : new Promise(() => {}));
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const wrapper = ({ children }: { children: ReactNode }) => <AuthProvider>{children}</AuthProvider>;

function locationAt(pathname: string, search = "", hash = "") {
  const location = { origin, pathname, search, hash, href: "" };
  vi.stubGlobal("window", { location });
  return location;
}

describe("sign-in return path", () => {
  it.each(["/right-of-way", "/fence", "/"])("returns to %s", (pathname) => {
    const location = locationAt(pathname, "?view=project%20draft", "#answers");
    const { result } = renderHook(() => useAuth(), { wrapper });
    result.current.login();
    const target = new URL(location.href, origin);
    expect(target.pathname).toBe("/auth/login");
    expect(target.searchParams.get("returnTo")).toBe(`${pathname}?view=project%20draft#answers`);
  });

  it("reads the current route when clicked, not when mounted", () => {
    const location = locationAt("/");
    const { result } = renderHook(() => useAuth(), { wrapper });
    location.pathname = "/right-of-way";
    result.current.login();
    expect(new URL(location.href, origin).searchParams.get("returnTo")).toBe("/right-of-way");
  });

  it.each(["//evil.example/route", "/\\evil.example", "/right-of-way\r\nLocation: bad", "https://evil.example", "", null])(
    "falls back for an unsafe path %j",
    (path) => {
      locationAt("/");
      expect(safeReturnPath(path)).toBe("/");
    },
  );

  it.each([
    ["/permits/right-of-way", "/permits/right-of-way"],
    ["/permits/fence", "/permits/fence"],
    ["/permits", "/permits"],
    ["/permits-other/fence", "/permits"],
    ["/fence", "/permits"],
  ])("keeps artifact boundaries for %s", (pathname, expected) => {
    vi.stubEnv("NEXT_PUBLIC_BASE_PATH", "/permits");
    locationAt(pathname);
    expect(safeReturnPath(pathname)).toBe(expected);
    expect(new URL(signInHref(), origin).searchParams.get("returnTo")).toBe(expected);
    expect(new URL(signInHref(), origin).pathname).toBe("/permits/auth/login");
  });
});

describe("sign-out", () => {
  it("ends the allauth session with the CSRF token, then reloads the same page", async () => {
    const location = locationAt("/right-of-way", "?view=draft");
    document.cookie = "other=1";
    document.cookie = "csrftoken=token-123";
    const { result } = renderHook(() => useAuth(), { wrapper });
    result.current.logout();
    await vi.waitFor(() => expect(location.href).toBe("/right-of-way?view=draft"));
    const [url, init] = fetchMock.mock.calls.find(([u]) => String(u).includes("/_allauth/"))!;
    expect(url).toBe("/api/_allauth/browser/v1/auth/session");
    expect(init.method).toBe("DELETE");
    expect(init.headers["X-CSRFToken"]).toBe("token-123");
    expect(init.credentials).toBe("include");
  });
});
