import { useState } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  EMPTY_EZ, LICENSE_INCOMPLETE, RESIDENTIAL_SF, SCOPES, SELF_PERFORMANCE_WORDING, buildSummary, changeScope, changeStructure, ezStorageKey, loadEz, saveEz,
  selfPerformanceAvailable, structureDescription, type EzDraft, type Trade,
} from "../src/lib/ez";
import { fenceStorageKey } from "../src/lib/fence";

const { auth, ezAsk, lookup } = vi.hoisted(() => ({
  auth: { isLoading: false, get isAuthenticated() { return !!this.user; }, user: null as null | { id: string; firstName: string | null; lastName: string | null } },
  ezAsk: vi.fn(),
  lookup: vi.fn(),
}));
vi.mock("@/lib/auth", () => ({ useAuth: () => auth, signInHref: () => "/auth/login" }));
vi.mock("@/components/sign-in-for-help", () => ({ SignedInOnly: ({ children }: { children: React.ReactNode }) => children })); // gate covered in sign-in-for-help.test.tsx

vi.mock("@workspace/api-client-react", () => ({ askEzGuide: ezAsk, askFenceGuide: vi.fn(), useLookupLocation: () => ({ mutateAsync: lookup }) }));

import EzPage from "../src/views/ez";
import { PropertySearch } from "../src/components/ez/property-search";
import { LicenseStep } from "../src/components/ez/license-step";
import { ResetApplication } from "../src/components/reset-application";

const res = (d: Partial<EzDraft> = {}): EzDraft => ({ ...EMPTY_EZ, structureType: RESIDENTIAL_SF, ...d });
function Harness({ C, trade, initial }: { C: typeof PropertySearch; trade: Trade; initial: EzDraft }) {
  const [d, setD] = useState(initial);
  return <><C trade={trade} draft={d} set={p => setD(x => ({ ...x, ...p }))} update={f => setD(f)} ask={() => {}} /><output data-testid="json">{JSON.stringify(d)}</output></>;
}
const state = () => JSON.parse(screen.getByTestId("json").textContent!) as EzDraft;

beforeEach(() => { auth.user = null; ezAsk.mockReset(); lookup.mockReset(); });

describe("application reset", () => {
  it.each(["mechanical", "electrical"] as const)("confirms before resetting %s and preserves other applications", async trade => {
    const other = trade === "mechanical" ? "electrical" : "mechanical";
    saveEz(trade, null, res({ scope: trade === "mechanical" ? "heating-ventilation" : "power-lighting", totalProjectValue: "500" }), 2);
    saveEz(other, null, res({ totalProjectValue: "900" }), 0);
    localStorage.setItem(fenceStorageKey(null), "building draft stays");
    sessionStorage.setItem("helper-chat", "conversation stays");
    const page = render(<EzPage trade={trade} />);
    expect(screen.getByTestId("button-reset-application").closest("header")).not.toBeNull();
    fireEvent.click(screen.getByTestId("button-reset-application"));
    expect(loadEz(trade).saved?.draft.totalProjectValue).toBe("500");
    fireEvent.click(screen.getByTestId("button-reset-application-cancel"));
    expect(loadEz(trade).saved?.draft.totalProjectValue).toBe("500");
    fireEvent.click(screen.getByTestId("button-reset-application"));
    fireEvent.click(screen.getByTestId("button-reset-application-confirm"));
    await waitFor(() => expect(loadEz(trade).saved?.draft.totalProjectValue).toBe(""));
    expect(loadEz(trade).saved?.step).toBe(0);
    expect(loadEz(other).saved?.draft.totalProjectValue).toBe("900");
    expect(localStorage.getItem(fenceStorageKey(null))).toBe("building draft stays");
    expect(sessionStorage.getItem("helper-chat")).toBe("conversation stays");
    page.unmount();
    render(<EzPage trade={trade} />);
    expect(loadEz(trade).saved?.draft.totalProjectValue).toBe("");
    expect(screen.getByTestId("tab-ez-eligibility")).toHaveAttribute("aria-current", "step");
  });

  it("does not allow a reset while disabled", () => {
    const reset = vi.fn();
    render(<ResetApplication application="this application" onReset={reset} disabled />);
    fireEvent.click(screen.getByTestId("button-reset-application"));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(reset).not.toHaveBeenCalled();
  });
});

describe("scope summaries reproduce observed defaults", () => {
  const expected: Record<string, [string, string, string, string]> = {
    "heating-ventilation": ["-", "EZ Permit", "EZ Permit - Heating/Ventilation System", "(Residential - Single Family - ADDITION / ALTERATION)"],
    "mechanical-exterior": ["MECHANICAL EQUIPMENT - EXTERIOR", "EZ Permit - See Provided Address", "EZ Permit - Power and lighting", "(Residential - Single Family - ADDITION / ALTERATION)"],
    "replacement-devices": ["Replacement of devices (in kind), Replacement of fixtures (in kind)", "EZ Permit", "EZ Permit - Replacement of Devices/Fixtures In Kind", "(Residential - Single Family - MINOR ALTERATION)"],
    "power-lighting": ["Power and lighting", "EZ Permit - See Provided Address", "EZ Permit - Power and lighting", "(Residential - Single Family - ADDITION / ALTERATION)"],
    "roof-solar": ["Roof Mounted Solar PV Array", "EZ Permit", "EZ Permit - Roof Mounted Solar", "(Residential - Single Family - ADDITION / ALTERATION)"],
    "service-reconnect": ["SERVICE RECONNECT IN-KIND", "EZ Permit", "EZ Permit - Service Reconnect", "(Residential - Single Family - ADDITION / ALTERATION)"],
  };
  for (const trade of ["mechanical", "electrical"] as Trade[]) for (const s of SCOPES[trade]) {
    it(`${trade} ${s.button}`, () => {
      const d = res({ scope: s.key });
      const rows = Object.fromEntries(buildSummary(trade, d, null).map(r => [r.label, r]));
      const [ws, jl, wd, desc] = expected[s.key];
      expect(rows["Work Scope:"].value).toBe(ws);
      expect(rows["Job Location"].value).toBe(jl);
      expect(rows["Work Description"].value).toBe(wd);
      expect(rows["Work Description"].provenance).toBe("portal-default");
      expect(structureDescription(trade, d)).toBe(desc);
      expect(rows["Application Number"].value).not.toMatch(/[A-Z]{2}-\d{4}-\d+/);
      expect(rows["Applicant Customer Name"].value).toBe("Not provided");
    });
  }
  it("caveats the heating dash and the exterior power-and-lighting default", () => {
    const heat = buildSummary("mechanical", res({ scope: "heating-ventilation" }), "Pat Q").find(r => r.label === "Work Scope:")!;
    expect(heat.note).toMatch(/dash/);
    const ext = buildSummary("mechanical", res({ scope: "mechanical-exterior" }), null).find(r => r.label === "Work Description")!;
    expect(ext.note).toMatch(/inconsistent default/);
    expect(ext.note).toMatch(/not a requirement to do electrical work/);
    expect(buildSummary("mechanical", res(), "Pat Q").find(r => r.label === "Applicant Customer Name")!.value).toBe("Pat Q");
  });
  it("does not generate defaults or description for uncaptured structure types", () => {
    const d = res({ structureType: "Residential - Two-Family", scope: "roof-solar" });
    expect(structureDescription("electrical", d)).toBeNull();
    expect(buildSummary("electrical", d, null).find(r => r.label === "Work Description")!.provenance).toBe("not-captured");
  });
});

describe("trade-specific conditions", () => {
  it("SPID shows only on electrical; mechanical never offers self-performance", async () => {
    render(<EzPage trade="mechanical" />);
    expect(screen.queryByTestId("input-ez-spid")).toBeNull();
    cleanup();
    render(<EzPage trade="electrical" />);
    expect(screen.getByTestId("input-ez-spid")).toBeInTheDocument();
    expect(selfPerformanceAvailable("mechanical", res({ scope: "heating-ventilation" }))).toBe(false);
    expect(selfPerformanceAvailable("mechanical", res({ scope: "mechanical-exterior" }))).toBe(false);
    expect(selfPerformanceAvailable("electrical", res({ scope: "power-lighting" }))).toBe(false);
    expect(selfPerformanceAvailable("electrical", res({ scope: "replacement-devices" }))).toBe(true);
    expect(selfPerformanceAvailable("electrical", res({ structureType: "Commercial - All other uses", scope: "replacement-devices" }))).toBe(false);
  });
  it("non-contractor reveals exact attestation and hides license lookup", () => {
    render(<Harness C={LicenseStep} trade="electrical" initial={res({ scope: "replacement-devices" })} />);
    expect(screen.getByTestId("input-ez-license")).toBeInTheDocument();
    expect((screen.getByTestId("checkbox-ez-non-contractor") as HTMLInputElement).checked).toBe(false);
    fireEvent.click(screen.getByTestId("checkbox-ez-non-contractor"));
    expect(screen.queryByTestId("input-ez-license")).toBeNull();
    expect(screen.getByText(SELF_PERFORMANCE_WORDING)).toBeInTheDocument();
    expect((screen.getByTestId("checkbox-ez-self-attest") as HTMLInputElement).checked).toBe(false);
  });
  it("mechanical license step has no self-performance checkbox", () => {
    render(<Harness C={LicenseStep} trade="mechanical" initial={res({ scope: "heating-ventilation" })} />);
    expect(screen.queryByTestId("checkbox-ez-non-contractor")).toBeNull();
    expect(screen.getByTestId("text-ez-mech-no-self")).toBeInTheDocument();
  });
  it("license lookup explains no live verification and never shows a match", () => {
    render(<Harness C={LicenseStep} trade="mechanical" initial={res({ scope: "heating-ventilation" })} />);
    fireEvent.change(screen.getByTestId("input-ez-license"), { target: { value: "HV0ABCD" } });
    fireEvent.click(screen.getByTestId("button-ez-license-search"));
    expect(screen.getByTestId("panel-ez-license-result")).toHaveTextContent(/not connected/);
    expect(screen.getByTestId("panel-ez-license-result")).toHaveTextContent(/says nothing about whether a matching license exists/);
  });
});

describe("scope and structure changes", () => {
  it("clear attestations and license search status but keep eligibility", () => {
    const d = res({ scope: "replacement-devices", totalProjectValue: "250", spid: "x1", nonContractor: true, selfAttest: true, licenseSearched: true });
    const n = changeScope(d, "power-lighting");
    expect(n).toMatchObject({ totalProjectValue: "250", spid: "x1", structureType: RESIDENTIAL_SF, nonContractor: false, selfAttest: false, licenseSearched: false });
    const back = changeScope(n, "replacement-devices");
    expect(back.selfAttest).toBe(false);
    expect(changeStructure(d, "Residential - Two-Family").selfAttest).toBe(false);
  });
});


describe("Finish is blocked", () => {
  it("even with license typed and attestation checked, Finish stays on License Selection with the source error", async () => {
    auth.user = { id: "u1", firstName: "Pat", lastName: "Q" };
    saveEz("electrical", "u1", res({ scope: "replacement-devices", licenseNumber: "EL0ABCD", nonContractor: true, selfAttest: true }), 2);
    render(<EzPage trade="electrical" />);
    fireEvent.click(screen.getByTestId("button-ez-next"));
    expect(await screen.findByTestId("text-ez-gate")).toHaveTextContent(LICENSE_INCOMPLETE);
    expect(screen.getByTestId("tab-ez-license")).toHaveAttribute("aria-current", "step");
    fireEvent.click(screen.getByTestId("tab-ez-finish"));
    expect(screen.getByTestId("tab-ez-license")).toHaveAttribute("aria-current", "step");
    expect(screen.queryByRole("button", { name: /submit|pay|issue/i })).toBeNull();
  });
});

describe("draft isolation", () => {
  it("separates trades and accounts and never touches fence keys", () => {
    localStorage.setItem(fenceStorageKey(null), "FENCE");
    saveEz("mechanical", null, res({ totalProjectValue: "11" }), 0);
    saveEz("electrical", null, res({ totalProjectValue: "22" }), 0);
    saveEz("mechanical", "u2", res({ totalProjectValue: "33" }), 0);
    expect(loadEz("mechanical", null).saved!.draft.totalProjectValue).toBe("11");
    expect(loadEz("electrical", null).saved!.draft.totalProjectValue).toBe("22");
    expect(loadEz("mechanical", "u2").saved!.draft.totalProjectValue).toBe("33");
    expect(loadEz("electrical", "u2").saved).toBeNull();
    expect(localStorage.getItem(fenceStorageKey(null))).toBe("FENCE");
    expect(ezStorageKey("mechanical", null)).not.toBe(ezStorageKey("electrical", null));
  });
  it("rejects unknown storage versions and ignores fractional navigation steps", () => {
    const key = ezStorageKey("mechanical", "format-test");
    localStorage.setItem(key, JSON.stringify({ version: 2, trade: "mechanical", draft: EMPTY_EZ, step: 0 }));
    expect(loadEz("mechanical", "format-test").saved).toBeNull();
    expect(loadEz("mechanical", "format-test").error).toContain("unknown format");
    localStorage.setItem(key, JSON.stringify({ version: 1, trade: "mechanical", draft: EMPTY_EZ, step: 1.5 }));
    expect(loadEz("mechanical", "format-test").saved?.step).toBe(0);
  });
  it("drops a stored attestation that does not fit the scope", () => {
    saveEz("electrical", null, res({ scope: "power-lighting", nonContractor: true, selfAttest: true }), 2);
    expect(loadEz("electrical", null).saved!.draft).toMatchObject({ nonContractor: false, selfAttest: false });
  });
  it("shows storage errors", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("full"); });
    render(<EzPage trade="mechanical" />);
    fireEvent.change(screen.getByTestId("input-ez-total-value"), { target: { value: "5" } });
    expect(screen.getByTestId("text-ez-storage-error")).toBeInTheDocument();
  });
});

describe("county search", () => {
  it("ignores stale replies and clears selection on query edit", async () => {
    let resolveFirst: (v: unknown) => void = () => {};
    lookup.mockImplementationOnce(() => new Promise(r => { resolveFirst = r; }))
      .mockResolvedValueOnce({ status: "matches", truncated: false, checkedAt: "2026-11-27T00:00:00Z", sourceUrl: "", records: [{ id: "2", address: "2 NEW ST", municipality: "", parcelId: "0002-A-00002-0000-00" }] });
    render(<Harness C={PropertySearch} trade="mechanical" initial={res()} />);
    fireEvent.change(screen.getByTestId("input-ez-parcel-search"), { target: { value: "1 OLD ST" } });
    fireEvent.click(screen.getByTestId("button-ez-parcel-search"));
    fireEvent.change(screen.getByTestId("input-ez-parcel-search"), { target: { value: "2 NEW ST" } });
    fireEvent.click(screen.getByTestId("button-ez-parcel-search"));
    await screen.findByTestId("radio-ez-parcel-0002-A-00002-0000-00");
    await act(async () => { resolveFirst({ status: "matches", truncated: false, checkedAt: "x", sourceUrl: "", records: [{ id: "1", address: "1 OLD ST", municipality: "", parcelId: "0001-A-00001-0000-00" }] }); });
    expect(screen.queryByTestId("radio-ez-parcel-0001-A-00001-0000-00")).toBeNull();
    fireEvent.click(screen.getByTestId("radio-ez-parcel-0002-A-00002-0000-00"));
    const opts = Array.from((screen.getByTestId("select-ez-display-address") as HTMLSelectElement).options).map(o => o.value).filter(Boolean);
    expect(opts).toEqual(["2 NEW ST"]);
    expect(screen.getByTestId("panel-ez-selected-parcel")).toHaveTextContent(/Unavailable from county/);
    fireEvent.change(screen.getByTestId("select-ez-display-address"), { target: { value: "2 NEW ST" } });
    expect(state().displayAddress).toBe("2 NEW ST");
    fireEvent.change(screen.getByTestId("input-ez-parcel-search"), { target: { value: "2 NEW S" } });
    await waitFor(() => expect(state()).toMatchObject({ parcel: null, displayAddress: "" }));
  });
  it("shows no fake matches", async () => {
    lookup.mockResolvedValueOnce({ status: "no_match", truncated: false, checkedAt: "2026-11-27T00:00:00Z", sourceUrl: "", records: [] });
    render(<Harness C={PropertySearch} trade="electrical" initial={res()} />);
    fireEvent.change(screen.getByTestId("input-ez-parcel-search"), { target: { value: "999 NOWHERE" } });
    fireEvent.click(screen.getByTestId("button-ez-parcel-search"));
    expect(await screen.findByTestId("text-ez-no-match")).toBeInTheDocument();
  });
});

describe("guide", () => {
  it("calls askEzGuide with the trade, keeps chats separate, and offers retry", async () => {
    ezAsk.mockRejectedValueOnce(new Error("x")).mockResolvedValueOnce({ answer: "Pick the scope that matches." });
    render(<EzPage trade="electrical" />);
    fireEvent.click(screen.getByTestId("button-open-ez-guide"));
    fireEvent.change(screen.getByTestId("input-ez-guide"), { target: { value: "Which scope?" } });
    fireEvent.click(screen.getByTestId("button-ez-guide-send"));
    fireEvent.click(await screen.findByTestId("button-ez-guide-retry"));
    expect(await screen.findByText("Pick the scope that matches.")).toBeInTheDocument();
    expect(ezAsk.mock.calls[0][0]).toBe("electrical");
    expect(ezAsk.mock.calls[0][1].context.trade).toBe("electrical");
    cleanup();
    render(<EzPage trade="mechanical" />);
    fireEvent.click(screen.getByTestId("button-open-ez-guide"));
    expect(screen.queryByText("Pick the scope that matches.")).toBeNull();
  });
});
