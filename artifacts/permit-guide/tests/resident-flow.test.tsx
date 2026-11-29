import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import Home from "../src/views/home";
import { SAMPLE, STORAGE_KEY } from "../src/lib/intake";
import { HelpPanel } from "../src/components/help-panel";

const { ask, check } = vi.hoisted(() => ({ ask: vi.fn(), check: vi.fn().mockResolvedValue({ status: "valid", message: "Draft only" }) }));
vi.mock("@/lib/auth", () => ({ useAuth: () => ({ user: null, isLoading: false }), signInHref: () => "/auth/login" }));
vi.mock("@/components/sign-in-for-help", () => ({ SignedInOnly: ({ children }: { children: React.ReactNode }) => children })); // gate covered in sign-in-for-help.test.tsx

vi.mock("@workspace/api-client-react", () => ({
  useCheckField: () => ({ mutateAsync: check }),
  useAskGuide: () => ({ mutateAsync: ask, isPending: false }),
  useStartVoiceSession: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useExtractVoiceFields: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useLookupLocation: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
// This intake suite uses the signed-out document boundary; file lifecycle tests live separately.
vi.mock("@/hooks/use-documents", () => ({
  useDocuments: () => ({
    auth: { user: null, isLoading: false, login: vi.fn() }, documents: [],
    busy: false, progress: 0, error: "", notice: "", retry: null,
    query: { isPending: false, isError: false },
  }),
}));

it("lets incomplete drafts navigate but never finish, even with acknowledgement", async () => {
  render(<Home />);
  fireEvent.click(screen.getByTestId("tab-step-review"));
  expect(await screen.findByTestId("panel-missing")).toBeInTheDocument();
  fireEvent.click(screen.getByTestId("checkbox-ack"));
  expect(screen.getByTestId("button-complete")).toBeDisabled();
  expect(screen.queryByTestId("panel-receipt")).not.toBeInTheDocument();
});

it("restores saved answers, allows blank optional fields and restores a completed receipt", async () => {
  const draft = { ...SAMPLE, specificLocation: "" };
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ draft, step: 4, ack: false }));
  const view = render(<Home />);
  expect(await screen.findByTestId("text-all-complete")).toBeInTheDocument();
  expect(screen.getByTestId("button-complete")).toBeDisabled();
  fireEvent.click(screen.getByTestId("checkbox-ack"));
  fireEvent.click(screen.getByTestId("button-complete"));
  expect(screen.getByTestId("panel-receipt")).toHaveTextContent("NOT SUBMITTED");
  view.unmount();
  render(<Home />);
  expect(screen.getByTestId("receipt-description")).toHaveTextContent(draft.description);
  expect(screen.getByTestId("panel-receipt")).toBeInTheDocument();
});

it("cancelling reset preserves answers; confirming resets the draft", async () => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ draft: SAMPLE, step: 0 }));
  render(<Home />);
  fireEvent.click(screen.getByTestId("button-reset"));
  fireEvent.click(await screen.findByTestId("button-reset-cancel"));
  expect(screen.getByTestId("input-description")).toHaveValue(SAMPLE.description);
  fireEvent.click(screen.getByTestId("button-reset"));
  fireEvent.click(await screen.findByTestId("button-reset-confirm"));
  expect(await screen.findByTestId("input-contactName")).toHaveValue("");
  fireEvent.click(screen.getByTestId("tab-step-project"));
  expect(await screen.findByTestId("input-description")).toHaveValue("");
});

it("reports unavailable browser storage instead of crashing or claiming saved", () => {
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("quota"); });
  render(<Home />);
  expect(screen.getByTestId("status-saved")).toHaveTextContent("Browser save unavailable");
});

it("offers named radio groups, arrow-key selection and keyboard help access", async () => {
  const user = userEvent.setup();
  render(<Home />);
  expect(screen.getByTestId("input-contactName")).toBeInTheDocument();
  fireEvent.click(screen.getByTestId("tab-step-project"));
  await screen.findByRole("radiogroup", { name: /Permit type/ });
  screen.getByRole("radio", { name: "Opening" }).focus();
  await user.keyboard("{ArrowRight}");
  expect(screen.getByRole("radio", { name: "Barricade" })).toHaveAttribute("aria-checked", "true");
  expect(screen.getByRole("radio", { name: "Barricade" })).toHaveFocus();
  screen.getByTestId("button-open-help").focus();
  await user.keyboard("{Enter}");
  expect(await screen.findByRole("textbox", { name: "Question for permit helper" })).toHaveFocus();
  await user.keyboard("{Escape}");
  await waitFor(() => expect(screen.getByTestId("panel-help")).not.toBeVisible());
});

it("does not present a delayed help answer as current after draft edits", async () => {
  let resolve!: (v: { answer: string }) => void;
  ask.mockReturnValueOnce(new Promise((yes) => { resolve = yes; }));
  const props = { open: true, onClose: vi.fn(), draft: SAMPLE, field: null, stepTitle: "Project", seed: null, onSeedUsed: vi.fn(), onApply: vi.fn() };
  const view = render(<HelpPanel {...props} />);
  fireEvent.change(screen.getByTestId("input-help"), { target: { value: "Is this clear?" } });
  fireEvent.click(screen.getByTestId("button-help-send"));
  view.rerender(<HelpPanel {...props} draft={{ ...SAMPLE, description: "Changed" }} />);
  await act(async () => resolve({ answer: "Stale answer" }));
  expect(screen.queryByText("Stale answer")).not.toBeInTheDocument();
  expect(screen.getByText(/draft changed while/)).toBeInTheDocument();
});
