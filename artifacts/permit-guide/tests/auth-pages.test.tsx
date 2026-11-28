import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../src/lib/auth-context";
import LoginPage from "../src/views/auth/login";
import SignupPage from "../src/views/auth/signup";
import AuthCallbackPage from "../src/views/auth/callback";

const json = (status: number, body: unknown) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }));
let allauthReply: () => Promise<Response>;
let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_BASE_PATH", "");
  document.cookie = "csrftoken=token-abc";
  allauthReply = () => json(400, { status: 400, errors: [{ message: "The email address and/or password you specified are not correct.", code: "email_password_mismatch" }] });
  fetchMock = vi.fn((url: string) => {
    if (url === "/api/auth/user") return json(200, { user: null });
    if (url === "/api/config/") return json(200, { project_name: "p", project_slug: "p", signup_enabled: true, signup_requires_access_code: false, social_providers: [] });
    if (url.startsWith("/api/_allauth/")) return allauthReply();
    return json(404, {});
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  window.history.replaceState(null, "", "/");
});

const at = (url: string, page: React.ReactNode) => {
  window.history.replaceState(null, "", url);
  return render(<AuthProvider>{page}</AuthProvider>);
};
const fill = async () => {
  fireEvent.change(await screen.findByTestId("input-email"), { target: { value: " resident@example.com " } });
  fireEvent.change(screen.getByTestId("input-password"), { target: { value: "practice-pass-1" } });
  fireEvent.click(screen.getByTestId("button-sign-in-submit"));
};

describe("OneStopPGH login and signup pages", () => {
  it("keeps the page to return to on every link and sends the CSRF token with login", async () => {
    at("/auth/login?returnTo=%2Fright-of-way%3Fview%3Ddraft", <LoginPage />);
    expect(await screen.findByTestId("link-signup")).toHaveAttribute("href", "/auth/signup?returnTo=%2Fright-of-way%3Fview%3Ddraft");
    expect(screen.getByTestId("link-sign-in-back")).toHaveAttribute("href", "/right-of-way?view=draft");
    await fill();
    expect(await screen.findByTestId("text-sign-in-error")).toHaveTextContent("not correct");
    const [, init] = fetchMock.mock.calls.find(([u]) => u === "/api/_allauth/browser/v1/auth/login")!;
    expect(JSON.parse(init.body)).toEqual({ email: "resident@example.com", password: "practice-pass-1" });
    expect(init.headers["X-CSRFToken"]).toBe("token-abc");
    expect(init.credentials).toBe("include");
  });

  it("never offers an outside site as the way back", async () => {
    at("/auth/login?returnTo=%2F%2Fevil.example", <LoginPage />);
    expect(await screen.findByTestId("link-sign-in-back")).toHaveAttribute("href", "/");
  });

  it("explains rate limits and unfinished Google sign-in", async () => {
    allauthReply = () => json(429, {});
    at("/auth/login?error=social", <LoginPage />);
    expect(await screen.findByTestId("text-sign-in-error")).toHaveTextContent("Google sign-in did not finish");
    await fill();
    expect(await screen.findByTestId("text-sign-in-error")).toHaveTextContent("Too many attempts");
  });

  it("tells a new resident to confirm their email when signup is pending", async () => {
    allauthReply = () => json(401, { status: 401, data: { flows: [{ id: "verify_email", is_pending: true }] } });
    at("/auth/signup?returnTo=%2Ffence", <SignupPage />);
    expect(await screen.findByTestId("link-login")).toHaveAttribute("href", "/auth/login?returnTo=%2Ffence");
    await fill();
    expect(await screen.findByTestId("text-sign-in-error")).toHaveTextContent("Check your email to confirm your address");
  });

  it("shows a Google sign-in error instead of redirecting", async () => {
    at("/auth/callback?error=email_taken_by_password&returnTo=%2Ffence", <AuthCallbackPage />);
    expect(await screen.findByTestId("text-sign-in-error")).toHaveTextContent("Sign in with your password instead");
  });
});
