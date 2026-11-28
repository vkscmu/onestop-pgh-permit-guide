import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { WORKFLOWS, WORKFLOW_IDS, emptyWorkflowDraft } from "@workspace/permit-workflows";
import { useWorkflowDraft } from "../src/hooks/use-workflow-draft";
import { useWorkflowGuide } from "../src/hooks/use-workflow-guide";
import { buildWorkflowReference } from "../src/lib/reference/workflow";
import { guestKey, guideKey, hiddenAnswerLabels, shareableDraft } from "../src/lib/workflow";
import { SIMULATOR_ROUTES, isPinned } from "../src/lib/permit-need";

const { get, save, ask } = vi.hoisted(() => ({ get: vi.fn(), save: vi.fn(), ask: vi.fn() }));
vi.mock("@workspace/api-client-react", () => ({ getWorkflowDraft: get, saveWorkflowDraft: save, askWorkflowGuide: ask }));
beforeEach(() => {
  get.mockReset(); save.mockReset(); ask.mockReset();
  get.mockResolvedValue({ revision: 0, draft: null, updatedAt: null });
  save.mockImplementation(async (_w, body) => ({ revision: body.revision + 1, draft: body.draft, updatedAt: new Date().toISOString() }));
});

describe("workflow routes and recommendations", () => {
  it("exposes all six fixed routes to permit-need advice and allows ten recommendations", () => {
    for (const id of WORKFLOW_IDS) expect(SIMULATOR_ROUTES[id].href).toBe(WORKFLOWS[id].path);
    expect(SIMULATOR_ROUTES["pre-application"].href).toBe("/pre-application-meeting");
    const recs = Object.keys(SIMULATOR_ROUTES).map(simulator => ({ simulator, reason: "r" }));
    expect(recs).toHaveLength(10);
    expect(isPinned({ advice: { answer: "a", outcome: "review_needed", projectSummary: "", recommendations: recs }, throughId: "x", count: 1 })).toBe(true);
  });
});

describe("conditional answers and exports", () => {
  it("excludes hidden dependent answers from export and helper context", () => {
    const w = WORKFLOWS["occupancy-only"];
    const d = { ...emptyWorkflowDraft(), answers: { scopes: ["House Interior"], proposedUse: "Old answer", displayAddress: "" } };
    expect(hiddenAnswerLabels(w, d.answers)).toContain("Describe the Proposed Use");
    expect(shareableDraft(w, d).answers.proposedUse).toBeUndefined();
    const json = JSON.stringify(buildWorkflowReference("occupancy-only", d));
    expect(json).not.toContain("Old answer");
  });
  it("interior demolition reference never claims a finish or documents step", () => {
    const p = buildWorkflowReference("demolition-interior", emptyWorkflowDraft());
    expect(p.sections.map(s => s.title)).not.toContain("Documents — captured path");
    expect(p.review.issues.join(" ")).toMatch(/License Selection/);
    expect(p.simulator.id).toBe("demolition-interior");
  });
  it("standard electrical shows SPID without an EZ license gate and fee is historical", () => {
    const p = buildWorkflowReference("standard-electrical", { ...emptyWorkflowDraft(), answers: { structureType: "Residential - Single Family", workType: "ADDITION / ALTERATION" } });
    expect(JSON.stringify(p)).toContain("SPID");
    expect(p.sections.some(s => /License/.test(s.title))).toBe(false);
    expect(p.sections.find(s => /Historical fee/.test(s.title))).toBeTruthy();
  });
  it("trade and entire-demolition workflows have no invented contact fields", () => {
    for (const id of ["standard-electrical", "standard-mechanical", "demolition-entire"] as const) {
      const labels = WORKFLOWS[id].portalSteps.flatMap(s => s.fields.map(f => f.label)).join(" ");
      expect(labels).not.toMatch(/Email|Phone|Contact Name/i);
    }
  });
});

describe("workflow draft persistence", () => {
  it("never writes before the account copy loads and uses CAS revisions", async () => {
    let resolve!: (v: unknown) => void;
    get.mockReturnValueOnce(new Promise(r => { resolve = r; }));
    const h = renderHook(() => useWorkflowDraft("standard-mechanical", "u1", "p1"));
    act(() => h.result.current.setDraft(d => ({ ...d, answers: { description: "x" } })));
    expect(h.result.current.draft.answers.description).toBeUndefined();
    await act(async () => { resolve({ revision: 4, draft: null, updatedAt: null }); });
    await waitFor(() => expect(h.result.current.status).toBe("ready"));
    act(() => h.result.current.setDraft(d => ({ ...d, answers: { description: "Replace furnace" } })));
    await act(async () => { h.result.current.saveNow(); });
    expect(save).toHaveBeenCalledWith("standard-mechanical", expect.objectContaining({ revision: 4 }), { draftId: "p1" }, expect.objectContaining({ credentials: "include" }));
  });
  it("fails closed on an unreadable saved draft", async () => {
    get.mockResolvedValue({ revision: 2, draft: { answers: { bogus: 1 }, coApplicants: [], step: 0 }, updatedAt: null });
    const h = renderHook(() => useWorkflowDraft("standard-mechanical", "u1", "p1"));
    await waitFor(() => expect(h.result.current.status).toBe("load-error"));
    act(() => h.result.current.setDraft(d => ({ ...d, answers: { description: "x" } })));
    expect(save).not.toHaveBeenCalled();
  });
  it("asks before replacing on 409 and offers guest import without applying it", async () => {
    const guest = { ...emptyWorkflowDraft(), answers: { description: "Guest words" } };
    localStorage.setItem(guestKey("standard-mechanical"), JSON.stringify(guest));
    const h = renderHook(() => useWorkflowDraft("standard-mechanical", "u1", "p1"));
    await waitFor(() => expect(h.result.current.importOffer).not.toBeNull());
    expect(h.result.current.draft.answers.description).toBeUndefined();
    act(() => h.result.current.declineImport());
    save.mockRejectedValueOnce({ status: 409 });
    get.mockResolvedValue({ revision: 9, draft: { ...emptyWorkflowDraft(), answers: { description: "Other tab" } }, updatedAt: null });
    act(() => h.result.current.setDraft(d => ({ ...d, answers: { description: "Mine" } })));
    await act(async () => { h.result.current.saveNow(); });
    await waitFor(() => expect(h.result.current.conflict).not.toBeNull());
    expect(h.result.current.draft.answers.description).toBe("Mine");
    await act(async () => { h.result.current.resolveConflict("overwrite"); });
    expect(save).toHaveBeenLastCalledWith("standard-mechanical", expect.objectContaining({ revision: 9 }), { draftId: "p1" }, expect.anything());
  });
  it("guest drafts are separate per workflow", () => {
    const a = renderHook(() => useWorkflowDraft("occupancy-only", null));
    act(() => a.result.current.setDraft(d => ({ ...d, answers: { description: "Occupancy" } })));
    const b = renderHook(() => useWorkflowDraft("demolition-entire", null));
    expect(b.result.current.draft.answers).toEqual({});
  });
  it("resets only the selected workflow and prevents an old guest draft returning", async () => {
    const oldGuest = { ...emptyWorkflowDraft(), answers: { description: "Old guest copy" } };
    localStorage.setItem(guestKey("standard-mechanical"), JSON.stringify(oldGuest));
    localStorage.setItem(guestKey("occupancy-only"), JSON.stringify(oldGuest));
    get.mockResolvedValueOnce({ revision: 3, draft: { ...oldGuest, answers: { description: "Account copy" } }, updatedAt: null });
    const h = renderHook(() => useWorkflowDraft("standard-mechanical", "reset-owner", "reset-project"));
    await waitFor(() => expect(h.result.current.importOffer).not.toBeNull());
    act(() => h.result.current.declineImport());
    await act(async () => h.result.current.reset());
    expect(save).toHaveBeenLastCalledWith("standard-mechanical", { revision: 3, draft: emptyWorkflowDraft() }, { draftId: "reset-project" }, expect.anything());
    expect(h.result.current.draft).toEqual(emptyWorkflowDraft());
    expect(localStorage.getItem(guestKey("occupancy-only"))).toBe(JSON.stringify(oldGuest));
    h.unmount();
    get.mockResolvedValueOnce({ revision: 4, draft: emptyWorkflowDraft(), updatedAt: null });
    const resumed = renderHook(() => useWorkflowDraft("standard-mechanical", "reset-owner", "reset-project"));
    await waitFor(() => expect(resumed.result.current.status).toBe("ready"));
    expect(resumed.result.current.importOffer).toBeNull();
  });
  it("recovers edits typed during an in-flight save after leaving, without overwriting the account", async () => {
    save.mockReturnValueOnce(new Promise(() => {}));
    const h = renderHook(() => useWorkflowDraft("standard-mechanical", "recover-owner", "recover-project"));
    await waitFor(() => expect(h.result.current.status).toBe("ready"));
    act(() => h.result.current.setDraft(d => ({ ...d, answers: { description: "First version" } })));
    act(() => h.result.current.saveNow());
    await waitFor(() => expect(h.result.current.saving).toBe(true));
    act(() => h.result.current.setDraft(d => ({ ...d, answers: { description: "Latest unsaved version" } })));
    h.unmount();
    save.mockClear();
    const resumed = renderHook(() => useWorkflowDraft("standard-mechanical", "recover-owner", "recover-project"));
    await waitFor(() => expect(resumed.result.current.importKind).toBe("recovery"));
    expect(resumed.result.current.importOffer?.answers.description).toBe("Latest unsaved version");
    expect(resumed.result.current.draft.answers).toEqual({});
    expect(save).not.toHaveBeenCalled();
    const other = renderHook(() => useWorkflowDraft("standard-mechanical", "recover-owner", "other-project"));
    await waitFor(() => expect(other.result.current.status).toBe("ready"));
    expect(other.result.current.importOffer).toBeNull();
  });
});

describe("workflow guide", () => {
  it("isolates conversations and turns interrupted questions into retries", async () => {
    sessionStorage.setItem(guideKey("pre-application", "u1", "p1"), JSON.stringify({ turns: [], failed: null, pending: { message: "What is a narrative?" } }));
    const h = renderHook(() => useWorkflowGuide("pre-application", "u1", "p1"));
    expect(h.result.current.failed?.message).toBe("What is a narrative?");
    const other = renderHook(() => useWorkflowGuide("pre-application", "u1", "p2"));
    expect(other.result.current.failed).toBeNull();
    ask.mockResolvedValue({ answer: "It describes the project." });
    await act(async () => { await h.result.current.ask("What is a narrative?", emptyWorkflowDraft(), "description"); });
    expect(ask).toHaveBeenCalledWith("pre-application", expect.objectContaining({ field: "description" }), expect.objectContaining({ headers: { "X-Requested-With": "permit-guide" } }));
    expect(h.result.current.turns).toHaveLength(2);
  });
});
