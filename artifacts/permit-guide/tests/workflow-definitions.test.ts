import { describe, expect, it } from "vitest";
import { WORKFLOWS, WORKFLOW_IDS, emptyWorkflowDraft, validWorkflowDraft, missingAnswers, orderedSections, sourceInventory, visibleField, workflowHelpPolicy } from "@workspace/permit-workflows";

// Pure definition checks for the shared library. The Django API reads a
// generated copy of these definitions; its own tests cover server validation.
describe("source-grounded workflow definitions", () => {
  it.each(WORKFLOW_IDS)("has independent identity, source evidence and valid empty drafts for %s", id => {
    const w = WORKFLOWS[id];
    expect(w.id).toBe(id);
    expect(sourceInventory(id).pages.length).toBeGreaterThan(2);
    expect(validWorkflowDraft(w, emptyWorkflowDraft())).toBe(true);
    expect(workflowHelpPolicy(id)).toContain(w.limitation);
    expect(workflowHelpPolicy(id)).toContain("untrusted data");
    expect(missingAnswers(w, emptyWorkflowDraft())).not.toEqual([]);
  });
  it("keeps standard and EZ evidence separate, and interior review blocked", () => {
    expect(WORKFLOWS["standard-electrical"].portalSteps.flatMap(s => s.fields).some(f => f.id === "spid")).toBe(true);
    expect(WORKFLOWS["standard-mechanical"].portalSteps.some(s => s.id === "license")).toBe(false);
    expect(WORKFLOWS["demolition-interior"].finishCaptured).toBe(false);
    expect(WORKFLOWS["demolition-interior"].portalSteps.at(-1)?.id).toBe("license");
    expect(WORKFLOWS["demolition-interior"].portalSteps.some(s => s.id === "documents")).toBe(false);
    expect(orderedSections(WORKFLOWS["occupancy-only"])[0].id).toBe("people");
    expect(WORKFLOWS["occupancy-only"].portalSteps[0].id).toBe("start");
  });
  it("only shows applicable phase and scope questions", () => {
    const fields = WORKFLOWS["pre-application"].portalSteps.flatMap(s => s.fields);
    const parent = fields.find(f => f.id === "relatedBda")!;
    const start = { structureType: "Residential - Single Family", workType: "Existing (alteration/addition)" };
    expect(visibleField(parent, { ...start, phase: "In-Progress" })).toBe(true);
    expect(visibleField(parent, { phase: "Conceptual" })).toBe(false);
    const interior = WORKFLOWS["demolition-interior"].portalSteps.flatMap(s => s.fields).find(f => f.id === "interiorTypes")!;
    expect(visibleField(interior, { ...start, scopes: ["House Interior"] })).toBe(true);
    expect(visibleField(interior, { ...start, structureType: "Commercial/Mixed Use/Other", scopes: ["House Interior"] })).toBe(false);
    expect(visibleField(interior, { scopes: ["Site Work"] })).toBe(false);
  });
  it("rejects unknown/cross-workflow fields, invalid choices, negative values and excess steps", () => {
    const w = WORKFLOWS["standard-mechanical"];
    for (const answers of [{ spid: "123" }, { workType: "pretend permit" }, { value: "-1" }, { scopes: ["Roof Mounted Solar PV Array"] }]) {
      expect(validWorkflowDraft(w, { ...emptyWorkflowDraft(), answers })).toBe(false);
    }
    expect(validWorkflowDraft(w, { ...emptyWorkflowDraft(), step: 5 })).toBe(false);
  });
  it("contains no captured identities, parcel menus or bookable dates in public inventories", () => {
    const text = JSON.stringify(WORKFLOW_IDS.map(sourceInventory));
    expect(text).not.toMatch(/Vincent|5000 FORBES|BDA-2026|DP-2026|Dec 2, 2026|0053/);
  });
});
