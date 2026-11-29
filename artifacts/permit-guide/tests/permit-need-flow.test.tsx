import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
const { assess, session, startCall, endCall, mute, probeStop, auth } = vi.hoisted(() => ({
  assess: vi.fn(), session: vi.fn(), startCall: vi.fn(), endCall: vi.fn(), mute: vi.fn(), probeStop: vi.fn(),
  auth: { isLoading: false, user: null as null | { id: string }, login: vi.fn() },
}));
vi.mock("@workspace/api-client-react", () => ({
  useAssessPermitNeed: () => ({ mutateAsync: assess }),
  useStartTriageVoiceSession: () => ({ mutateAsync: session }),
}));
vi.mock("@/lib/auth", () => ({ useAuth: () => ({ ...auth, isAuthenticated: !!auth.user }), signInHref: () => "/auth/login" }));
// Most flows here are about the conversation, not the sign-in gate; one test closes it.
const gate = vi.hoisted(() => ({ open: true }));
vi.mock("@/components/sign-in-for-help", async (importActual) => {
  const actual = await importActual<typeof import("../src/components/sign-in-for-help")>();
  return { SignedInOnly: (props: Parameters<typeof actual.SignedInOnly>[0]) => gate.open ? props.children : actual.SignedInOnly(props) };
});
vi.mock("@elevenlabs/react", () => ({ Conversation: { startSession: startCall } }));
vi.mock("../src/lib/voice-audio-support", () => ({ checkVoiceAudioSupport: vi.fn().mockResolvedValue(undefined) }));
import PermitNeedPage from "../src/views/permit-need";
import { HANDOFF_KEY } from "../src/lib/permit-need";

const result = {
  answer: "A six-foot fence still needs zoning review.",
  outcome: "review_needed", recommendations: [{ simulator: "building", reason: "Practice building and zoning questions." }],
  projectSummary: "Six-foot fence.",
};
const mount = () => render(<PermitNeedPage />);
const send = (text: string) => {
  fireEvent.change(screen.getByTestId("input-need"), { target: { value: text } });
  fireEvent.click(screen.getByTestId("button-send"));
};
beforeEach(() => {
  vi.clearAllMocks();
  auth.user = null;
  gate.open = true;
  assess.mockResolvedValue(result);
  session.mockResolvedValue({ signedUrl: "wss://voice.invalid" });
  endCall.mockResolvedValue(undefined);
  startCall.mockResolvedValue({ endSession: endCall, setMicMuted: mute });
  Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: {
    getUserMedia: vi.fn().mockResolvedValue({ getTracks: () => [{ stop: probeStop }] }),
  } });
});

describe("permit-check conversations", () => {
  it("asks follow-ups then links explicitly to the matching simulator; navigation/reload preserves advice", async () => {
    assess.mockResolvedValueOnce({ answer: "How high will the fence be?", outcome: "needs_details", recommendations: [], projectSummary: "A fence." });
    localStorage.setItem("existing-building-draft", "untouched");
    const page = mount();
    expect(screen.getByTestId("button-voice-signin")).toBeInTheDocument();
    send("I want a fence.");
    expect(await screen.findByText("How high will the fence be?")).toBeInTheDocument();
    expect(screen.queryByTestId("link-recommend-building")).toBeNull();
    send("Six feet.");
    expect(await screen.findByTestId("link-recommend-building")).toHaveAttribute("href", "/ez-building");
    page.unmount();
    mount();
    expect(screen.getByTestId("link-recommend-building")).toHaveAttribute("href", "/ez-building");
    expect(screen.getByText("Six feet.")).toBeInTheDocument();
    expect(localStorage.getItem("existing-building-draft")).toBe("untouched");
  });

  it("keeps the resident's message after a failed request and retries without duplicating it", async () => {
    assess.mockRejectedValueOnce(new Error("temporary error"));
    mount(); send("A new fence.");
    fireEvent.click(await screen.findByTestId("button-retry"));
    expect(await screen.findByTestId("link-recommend-building")).toBeInTheDocument();
    expect(assess).toHaveBeenCalledTimes(2);
    expect(assess.mock.calls[1][0].data.turns).toEqual([{ role: "user", content: "A new fence." }]);
  });

  it("recovers an interrupted review after leaving and returning", async () => {
    let finish!: (v: unknown) => void;
    assess.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const page = mount(); send("A six-foot fence.");
    await waitFor(() => expect(assess).toHaveBeenCalledOnce());
    page.unmount();
    mount();
    expect(screen.getByTestId("status-interrupted")).toBeInTheDocument();
    await act(async () => { finish(result); });
    expect(screen.queryByTestId("link-recommend-building")).toBeNull();
    fireEvent.click(screen.getByTestId("button-next-steps"));
    expect(await screen.findByTestId("link-recommend-building")).toBeInTheDocument();
  });

  it("clears stale referrals on new facts and confirms a page-only reset", async () => {
    localStorage.setItem("saved-applications", "not deleted");
    const page = mount(); send("Six-foot fence.");
    await screen.findByTestId("card-advice");
    assess.mockImplementationOnce(() => new Promise(() => {}));
    send("Actually it is a portable cooling unit.");
    expect(screen.queryByTestId("link-recommend-building")).toBeNull();
    fireEvent.click(screen.getByTestId("button-start-over"));
    fireEvent.click(screen.getByTestId("button-reset-cancel"));
    expect(screen.getByText("Six-foot fence.")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("button-start-over"));
    sessionStorage.setItem(HANDOFF_KEY, "old pending sign-in");
    fireEvent.click(screen.getByTestId("button-reset-confirm"));
    await waitFor(() => expect(screen.queryByText("Six-foot fence.")).toBeNull());
    expect(localStorage.getItem("saved-applications")).toBe("not deleted");
    expect(sessionStorage.getItem(HANDOFF_KEY)).toBeNull();
    page.unmount(); mount();
    expect(screen.queryByTestId("card-advice")).toBeNull();
  });

  it("asks guests to sign in instead of offering typed or spoken help", async () => {
    auth.user = null;
    gate.open = false;
    mount();
    expect(await screen.findByTestId("prompt-sign-in-for-help")).toHaveTextContent("Sign in to ask the AI helper");
    expect(screen.queryByTestId("input-need")).toBeNull();
    fireEvent.click(screen.getByTestId("button-voice-signin"));
    expect(auth.login).toHaveBeenCalledOnce();
    expect(assess).not.toHaveBeenCalled();
  });

  it("uses the dedicated live voice connection, records turns, mutes, ends and reviews for referrals", async () => {
    auth.user = { id: "resident-voice" };
    mount();
    fireEvent.click(screen.getByTestId("button-voice-start"));
    await waitFor(() => expect(startCall).toHaveBeenCalledOnce());
    expect(probeStop).toHaveBeenCalledOnce();
    expect(startCall.mock.calls[0][0]).toMatchObject({ signedUrl: "wss://voice.invalid", textOnly: false, connectionType: "websocket" });
    expect(startCall.mock.calls[0][0].dynamicVariables).toHaveProperty("triage_context");
    act(() => startCall.mock.calls[0][0].onMessage({ role: "user", message: "A six-foot fence.", event_id: "spoken-1" }));
    fireEvent.click(screen.getByTestId("button-voice-mute"));
    expect(mute).toHaveBeenCalledWith(true);
    fireEvent.click(screen.getByTestId("button-voice-stop"));
    await waitFor(() => expect(endCall).toHaveBeenCalledOnce());
    fireEvent.click(await screen.findByTestId("button-next-steps"));
    expect(await screen.findByTestId("link-recommend-building")).toBeInTheDocument();
    expect(assess.mock.calls[0][0].data.turns).toEqual([{ role: "user", content: "A six-foot fence." }]);
  });
});
