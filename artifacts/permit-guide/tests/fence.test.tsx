import { useState } from "react";
import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  CAPTURED_SAMPLE, CMU_DISPLAY_ADDRESSES, EMPTY_FENCE, SITE_PLAN_CATEGORY, fenceStorageKey, finishBlocked, loadFence, missingFence, saveFence, type FenceDraft,
} from "../src/lib/fence";
import { STORAGE_KEY } from "../src/lib/intake";
import { useFenceDraft } from "../src/hooks/use-fence-draft";

const { manager, ask } = vi.hoisted(() => ({
  manager: {
    auth: { isLoading: false, get isAuthenticated() { return !!this.user; }, user: { id: "resident-a" } as { id: string } | null, login: vi.fn() },
    documents: [] as { id: string; name: string; size: number; category: string; comments?: string; workflow?: string; contentType: string; draftId: string; createdAt: string }[],
    busy: false, progress: 0, error: "", notice: "", retry: null,
    upload: vi.fn(), remove: vi.fn(), download: vi.fn(), updateMetadata: vi.fn(async () => true),
    query: { isSuccess: true, isLoading: false, isError: false, refetch: vi.fn() },
  },
  ask: vi.fn(),
}));
vi.mock("../src/hooks/use-documents", () => ({ useDocuments: () => manager }));
vi.mock("@workspace/api-client-react", () => ({ askFenceGuide: ask, useLookupLocation: () => ({ mutateAsync: vi.fn() }) }));

import FencePage from "../src/views/fence";
import { StepProject } from "../src/components/fence/step-project";
import { StepStart } from "../src/components/fence/step-start";
import { StepLocation } from "../src/components/fence/step-location";
import { StepFinish } from "../src/components/fence/step-finish";

function Harness({ C, initial }: { C: typeof StepProject; initial: FenceDraft }) {
  const [d, setD] = useState(initial);
  return <><C draft={d} set={p => setD(x => ({ ...x, ...p }))} ask={() => {}} /><output data-testid="json">{JSON.stringify(d)}</output></>;
}
const state = () => JSON.parse(screen.getByTestId("json").textContent!) as FenceDraft;
const plan = { id: "d1", name: "plan.pdf", size: 2048, category: SITE_PLAN_CATEGORY, workflow: "fence", contentType: "application/pdf", draftId: "x", createdAt: "" };

beforeEach(() => { manager.documents = []; manager.auth.user = { id: "resident-a" }; ask.mockReset(); });

it("supports non-fence building projects without fence height, site-plan gating or example fees", () => {
  const shed: FenceDraft = { ...CAPTURED_SAMPLE, description: "Fictional garden shed", accessories: ["Shed"], fenceHeight: "" };
  const view = render(<Harness C={StepProject} initial={shed} />);
  expect(screen.queryByTestId("select-fence-height")).not.toBeInTheDocument();
  expect(missingFence(shed).map(m => m.key)).not.toContain("fenceHeight");
  expect(finishBlocked(shed, [])).toBeNull();
  view.unmount();
  render(<StepFinish draft={shed} set={vi.fn()} documents={[]} onGoto={vi.fn()} />);
  expect(screen.queryByTestId("table-fees")).not.toBeInTheDocument();
  expect(screen.getByTestId("text-fee-note")).toHaveTextContent("Not calculated");
});

describe("conditional fields", () => {
  it("Other New reveals accessories, Fence reveals required height, Site Work reveals unobserved questions", () => {
    render(<Harness C={StepProject} initial={EMPTY_FENCE} />);
    expect(screen.queryByTestId("field-accessories")).toBeNull();
    fireEvent.click(screen.getByTestId("choice-scope-other-new"));
    fireEvent.click(screen.getByTestId("choice-accessories-fence"));
    fireEvent.click(screen.getByTestId("choice-accessories-shed"));
    expect(state().accessories).toEqual(["Fence", "Shed"]);
    expect(screen.getByTestId("select-fence-height")).toBeInTheDocument();
    expect(missingFence(state()).map(m => m.key)).toContain("fenceHeight");
    fireEvent.click(screen.getByTestId("choice-scope-site-work"));
    expect(screen.getByTestId("unobserved-curb-cut")).toBeInTheDocument();
    expect(screen.getByTestId("select-site-work-type")).toBeInTheDocument();
    expect(state().scope).toEqual(["Other New", "Site Work"]);
  });
  it("location display options only appear for the captured parcel and are deduped", () => {
    render(<Harness C={StepLocation} initial={EMPTY_FENCE} />);
    expect(screen.getByTestId("select-display-address")).toBeDisabled();
    fireEvent.click(screen.getByTestId("button-captured-search"));
    expect(screen.getByTestId("text-captured-label")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("radio-parcel-0053-B-00050-0000-00"));
    const opts = Array.from((screen.getByTestId("select-display-address") as HTMLSelectElement).options).map(o => o.value).filter(Boolean);
    expect(opts).toEqual(CMU_DISPLAY_ADDRESSES);
    expect(new Set(opts).size).toBe(opts.length);
    fireEvent.change(screen.getByTestId("select-display-address"), { target: { value: opts[0] } });
    fireEvent.change(screen.getByTestId("input-parcel-search"), { target: { value: "other" } });
    expect(screen.queryByTestId("panel-parcel-results")).toBeNull();
    expect(state().parcel).toBeNull();
    expect(state().displayAddress).toBe("");
  });
});

describe("work type changes", () => {
  it("keeps dependent answers by default and only resets on explicit choice", async () => {
    render(<Harness C={StepStart} initial={CAPTURED_SAMPLE} />);
    fireEvent.click(screen.getByTestId("choice-work-type-new-construction")); // reselect: no-op
    expect(screen.queryByTestId("button-worktype-keep")).toBeNull();
    fireEvent.click(screen.getByTestId("choice-work-type-existing-alteration-addition"));
    fireEvent.click(await screen.findByTestId("button-worktype-keep"));
    expect(state().workType).toBe("Existing (alteration/addition)");
    expect(state().accessories).toEqual(["Fence"]);
    fireEvent.click(screen.getByTestId("choice-work-type-new-construction"));
    fireEvent.click(await screen.findByTestId("button-worktype-reset"));
    expect(state().accessories).toEqual([]);
    expect(state().description).toBe(CAPTURED_SAMPLE.description);
  });
});

describe("storage isolation", () => {
  it("saves edited answers before a route switch can unmount the draft", () => {
    const { result, unmount } = renderHook(() => useFenceDraft("save-before-navigation"));
    act(() => result.current.setDraft(d => ({ ...d, description: "Fictional fence edit" })));
    unmount();
    expect(loadFence("save-before-navigation").saved?.draft.description).toBe("Fictional fence edit");
  });
  it("separates accounts and guests and never touches the ROW draft", () => {
    localStorage.setItem(STORAGE_KEY, "ROW-DATA");
    saveFence("a", { ...EMPTY_FENCE, description: "A" }, 2);
    saveFence(null, { ...EMPTY_FENCE, description: "G" }, 0);
    expect(fenceStorageKey("a")).not.toBe(fenceStorageKey(null));
    expect(loadFence("a").saved?.draft.description).toBe("A");
    expect(loadFence(null).saved?.draft.description).toBe("G");
    expect(loadFence("b").saved).toBeNull();
    expect(localStorage.getItem(STORAGE_KEY)).toBe("ROW-DATA");
  });
  it("reports storage failure instead of claiming success", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("quota"); });
    expect(saveFence("a", EMPTY_FENCE, 0).ok).toBe(false);
  });
});

describe("finish gate and payment", () => {
  it("requires an uploaded Scaled Site Plan only on the captured path", () => {
    expect(finishBlocked(CAPTURED_SAMPLE, [])).toBeTruthy();
    expect(finishBlocked(CAPTURED_SAMPLE, [{ category: "Zoning Map / Zoning Map", workflow: "fence" }])).toBeTruthy();
    expect(finishBlocked(CAPTURED_SAMPLE, [plan])).toBeNull();
    expect(finishBlocked({ ...CAPTURED_SAMPLE, accessories: ["Shed"] }, [])).toBeNull();
  });
  it("step nav cannot open Finish without the plan; PAY & SUBMIT stays disabled", async () => {
    localStorage.setItem(fenceStorageKey("resident-a"), JSON.stringify({ version: 1, draft: CAPTURED_SAMPLE, step: 0, savedAt: "" }));
    const { rerender } = render(<FencePage />);
    fireEvent.click(screen.getByTestId("tab-fence-finish"));
    expect(await screen.findByTestId("text-gate-message")).toBeInTheDocument();
    expect(screen.queryByTestId("button-pay-submit")).toBeNull();
    manager.documents = [plan];
    rerender(<FencePage />);
    await waitFor(() => expect(screen.queryByTestId("text-gate-message")).toBeNull());
    fireEvent.click(screen.getByTestId("tab-fence-finish"));
    const pay = await screen.findByTestId("button-pay-submit");
    expect(screen.getByTestId("checkbox-attest")).not.toBeChecked();
    fireEvent.click(screen.getByTestId("checkbox-attest"));
    fireEvent.click(screen.getByTestId("checkbox-leadAttest"));
    expect(pay).toBeDisabled();
    expect(screen.getByTestId("summary-applicant-description-of-work")).toHaveTextContent("DEMO ONLY");
    manager.documents = [];
    rerender(<FencePage />);
    await waitFor(() => expect(screen.queryByTestId("button-pay-submit")).toBeNull());
    await act(async () => {});
  });
});
