import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ isAuthenticated: true, isLoading: false, user: { id: "ADMIN001" }, login: vi.fn() }));
const staff = vi.hoisted(() => ({
  codes: vi.fn(), createCodes: vi.fn(), setCodeActive: vi.fn(), usage: vi.fn(), users: vi.fn(), setUserActive: vi.fn(),
}));
vi.mock("@/lib/auth", () => ({ useAuth: () => auth }));
vi.mock("@/lib/staff", async (importActual) => ({
  ...(await importActual<typeof import("../src/lib/staff")>()),
  staffApi: staff,
}));
import { StaffError } from "../src/lib/staff";
import OperatorAdminPage from "../src/views/operator-admin";

const code = (over = {}) => ({
  id: 1, code: "ABCDE23456", label: "Council aides", maxUses: 5, uses: 1, expiresAt: null, isActive: true,
  status: "active", createdAt: "2026-11-28T12:00:00Z", redemptions: [{ email: "a@example.test", redeemedAt: "2026-11-28T13:00:00Z" }], ...over,
});
const mount = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><OperatorAdminPage /></QueryClientProvider>);

beforeEach(() => {
  vi.clearAllMocks();
  auth.isAuthenticated = true;
  staff.codes.mockResolvedValue({ codes: [code()] });
});

describe("admin page", () => {
  it("shows an account id to add to STAFF_USER_IDS when the account is not an administrator", async () => {
    staff.codes.mockRejectedValue(new StaffError(403, "no", "RES00001"));
    mount();
    expect(await screen.findByTestId("text-admin-denied")).toHaveTextContent("STAFF_USER_IDS");
    expect(screen.getByTestId("text-account-id")).toHaveTextContent("RES00001");
  });

  it("asks signed-out visitors to log in", () => {
    auth.isAuthenticated = false;
    mount();
    fireEvent.click(screen.getByTestId("button-admin-login"));
    expect(auth.login).toHaveBeenCalledOnce();
    expect(staff.codes).not.toHaveBeenCalled();
  });

  it("lists codes with their redemptions and revokes one", async () => {
    staff.setCodeActive.mockResolvedValue({ code: code({ isActive: false, status: "revoked" }) });
    mount();
    const row = await screen.findByTestId("row-code-ABCDE23456");
    expect(row).toHaveTextContent("Council aides");
    expect(row).toHaveTextContent("1 / 5");
    expect(row).toHaveTextContent("a@example.test");
    fireEvent.click(screen.getByTestId("button-toggle-ABCDE23456"));
    await waitFor(() => expect(staff.setCodeActive).toHaveBeenCalledWith(1, false));
  });

  it("creates codes from the form and shows a sign-up link to copy", async () => {
    staff.createCodes.mockResolvedValue({ codes: [code({ id: 2, code: "ZZZZZ99999" })] });
    mount();
    await screen.findByTestId("table-codes");
    fireEvent.change(screen.getByTestId("input-code-label"), { target: { value: "Neighbors" } });
    fireEvent.change(screen.getByTestId("input-code-uses"), { target: { value: "3" } });
    fireEvent.change(screen.getByTestId("input-code-days"), { target: { value: "" } });
    fireEvent.click(screen.getByTestId("button-create-codes"));
    await waitFor(() => expect(staff.createCodes).toHaveBeenCalledWith({ label: "Neighbors", maxUses: 3, count: 1, expiresInDays: null }));
    expect(await screen.findByTestId("text-new-code")).toHaveTextContent("ZZZZZ99999");
    expect(screen.getByTestId("button-copy-link")).toBeInTheDocument();
  });

  it("summarizes usage and failures without any resident content", async () => {
    staff.usage.mockResolvedValue({
      days: 14, totals: { calls: 10, errors: 2, promptTokens: 1000, completionTokens: 500 },
      byDay: [{ date: "2026-11-28", calls: 10, errors: 2, promptTokens: 1000, completionTokens: 500 }],
      byUser: [{ user_id: "U1", email: "heavy@example.test", calls: 10, errors: 2, promptTokens: 1000, completionTokens: 500, lastUsed: "2026-11-28T15:00:00Z" }],
      byKind: [{ kind: "help", calls: 10, errors: 2, promptTokens: 1000, completionTokens: 500 }],
      recentErrors: [{ at: "2026-11-28T15:00:00Z", kind: "help", workflow: "", errorType: "Timeout", email: "heavy@example.test" }],
    });
    mount();
    fireEvent.click(await screen.findByTestId("tab-usage"));
    expect(await screen.findByTestId("usage-totals")).toHaveTextContent("1,500");
    expect(screen.getByTestId("usage-by-user")).toHaveTextContent("heavy@example.test");
    expect(screen.getByTestId("usage-errors")).toHaveTextContent("Timeout");
  });

  it("pauses an account but offers no button for admins", async () => {
    staff.users.mockResolvedValue({ users: [
      { id: "U1", email: "res@example.test", isActive: true, isStaff: false, joinedAt: "2026-11-01T00:00:00Z", lastLogin: null, callsLast7Days: 3 },
      { id: "ADMIN001", email: "me@example.test", isActive: true, isStaff: true, joinedAt: "2026-10-01T00:00:00Z", lastLogin: null, callsLast7Days: 0 },
    ] });
    staff.setUserActive.mockResolvedValue({ user: {} });
    mount();
    fireEvent.click(await screen.findByTestId("tab-accounts"));
    fireEvent.click(await screen.findByTestId("button-pause-res@example.test"));
    await waitFor(() => expect(staff.setUserActive).toHaveBeenCalledWith("U1", false));
    expect(screen.queryByTestId("button-pause-me@example.test")).toBeNull();
  });
});
