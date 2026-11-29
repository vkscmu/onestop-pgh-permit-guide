import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ isAuthenticated: false, isLoading: false }));
vi.mock("@/lib/auth", () => ({ useAuth: () => auth, signInHref: (_r?: string, page = "login") => `/auth/${page}` }));
import { SignedInOnly } from "../src/components/sign-in-for-help";

const ui = () => render(<SignedInOnly><textarea aria-label="Ask" /></SignedInOnly>);

describe("typed help sign-in gate", () => {
  it("replaces the question box with sign-in and sign-up links for guests", () => {
    auth.isAuthenticated = false; auth.isLoading = false;
    ui();
    expect(screen.queryByLabelText("Ask")).toBeNull();
    expect(screen.getByTestId("prompt-sign-in-for-help")).toHaveTextContent("Sign in to ask the AI helper");
    expect(screen.getByTestId("link-sign-in-for-help")).toHaveAttribute("href", "/auth/login");
    expect(screen.getByRole("link", { name: "Create an account" })).toHaveAttribute("href", "/auth/signup");
  });

  it("shows the question box to signed-in residents", () => {
    auth.isAuthenticated = true;
    ui();
    expect(screen.getByLabelText("Ask")).toBeInTheDocument();
    expect(screen.queryByTestId("prompt-sign-in-for-help")).toBeNull();
  });

  it("does not flash the prompt while the session is still loading", () => {
    auth.isAuthenticated = false; auth.isLoading = true;
    ui();
    expect(screen.queryByTestId("prompt-sign-in-for-help")).toBeNull();
  });
});
