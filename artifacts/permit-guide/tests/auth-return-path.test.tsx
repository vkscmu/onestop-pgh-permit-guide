import { renderHook, cleanup } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAuth } from "../../../lib/replit-auth-web/src/use-auth";

const origin = "https://permit.example";

beforeEach(() => {
  vi.stubEnv("BASE_URL", "/");
  vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function locationAt(pathname: string, search = "", hash = "") {
  const location = { origin, pathname, search, hash, href: "" };
  vi.stubGlobal("window", { location });
  return location;
}

describe.each(["login", "logout"] as const)("%s return path", (action) => {
  it.each(["/right-of-way", "/fence", "/"])("returns to %s", (pathname) => {
    const location = locationAt(pathname, "?view=project%20draft", "#answers");
    const { result } = renderHook(() => useAuth());
    result.current[action]();
    const target = new URL(location.href, origin);
    expect(target.pathname).toBe(`/api/${action}`);
    expect(target.searchParams.get("returnTo")).toBe(`${pathname}?view=project%20draft#answers`);
  });

  it("reads the current route when clicked, not when mounted", () => {
    const location = locationAt("/");
    const { result } = renderHook(() => useAuth());
    location.pathname = "/right-of-way";
    result.current[action]();
    expect(new URL(location.href, origin).searchParams.get("returnTo")).toBe("/right-of-way");
  });

  it.each(["//evil.example/route", "/\\evil.example", "/right-of-way\r\nLocation: bad", "https://evil.example"])(
    "falls back for an unsafe path %j",
    (pathname) => {
      const location = locationAt(pathname);
      const { result } = renderHook(() => useAuth());
      result.current[action]();
      expect(new URL(location.href, origin).searchParams.get("returnTo")).toBe("/");
    },
  );

  it.each([
    ["/permits/right-of-way", "/permits/right-of-way"],
    ["/permits/fence", "/permits/fence"],
    ["/permits", "/permits"],
    ["/permits-other/fence", "/permits"],
    ["/fence", "/permits"],
  ])("keeps artifact boundaries for %s", (pathname, expected) => {
    vi.stubEnv("BASE_URL", "/permits/");
    const location = locationAt(pathname);
    const { result } = renderHook(() => useAuth());
    result.current[action]();
    expect(new URL(location.href, origin).searchParams.get("returnTo")).toBe(expected);
  });
});
