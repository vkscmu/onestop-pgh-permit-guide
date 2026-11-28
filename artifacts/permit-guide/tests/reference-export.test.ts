// @vitest-environment node
import { describe, expect, it } from "vitest";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { PDFDocument } from "pdf-lib";
import { buildFenceReference, buildEzReference, buildRowReference, buildWorkflowReference, referenceHeading } from "../src/lib/reference-export";
import { WORKFLOW_IDS, emptyWorkflowDraft } from "@workspace/permit-workflows";
import { referenceFilename, referenceJson } from "../src/lib/reference/download";
import { displayValue } from "../src/lib/reference/common";
import { renderReferencePdf, wrapPdfText } from "../src/lib/reference/pdf";
import { EMPTY_FENCE, CAPTURED_SAMPLE, SITE_PLAN_CATEGORY } from "../src/lib/fence";

it("labels generic building reference exports without adding fence-only fields", () => {
  const packet = buildFenceReference({ ...CAPTURED_SAMPLE, accessories: ["Shed"], fenceHeight: "" }, []);
  expect(packet.simulator.title).toBe("EZ Building");
  expect(packet.sections.flatMap(section => section.fields).some(f => f.key === "fenceHeight")).toBe(false);
});
import { EMPTY_EZ, RESIDENTIAL_SF } from "../src/lib/ez";
import { EMPTY_DRAFT } from "../src/lib/intake";

const require = createRequire(import.meta.url);
const fields = (packet: ReturnType<typeof buildFenceReference>) =>
  Object.fromEntries(packet.sections.flatMap(section => section.fields.map(f => [f.key, f.value])));

describe("reference snapshots", () => {
  it("labels two named packets distinctly without exporting private project records", () => {
    const packets = ["Oak sidewalk", "River driveway"].map(projectName =>
      buildRowReference({ ...EMPTY_DRAFT, description: `${projectName} work` }, [
        { name: `${projectName}.pdf`, size: 42, category: "Site plan" },
      ], { projectName }));
    packets.forEach((packet, i) => {
      packet.generatedAt = "2026-11-28T12:00:00.000Z";
      const other = packets[1 - i];
      const json = referenceJson(packet);
      expect(JSON.parse(json).projectName).toBe(packet.projectName);
      expect(referenceHeading(packet)).toContain(`Project: ${packet.projectName}`);
      expect(json).toContain(`${packet.projectName}.pdf`);
      expect(json).not.toContain(other.projectName);
      expect(packet.submission.submitted).toBe(false);
      expect(packet.warnings.join(" ")).toContain("NOT SUBMITTED");
    });
    for (const extension of ["pdf", "json"] as const) {
      expect(referenceFilename(packets[0], extension)).toContain("oak-sidewalk");
      expect(referenceFilename(packets[1], extension)).toContain("river-driveway");
      expect(referenceFilename(packets[0], extension)).not.toBe(referenceFilename(packets[1], extension));
    }
  });
  it("uses safe bounded filenames for punctuation, Unicode and long project names", () => {
    const names = ["../../CON:bad?<>\\|\u0000\nname", "工程 🌳", "A".repeat(100), "Side/walk", "Side?walk"];
    const filenames = names.map(projectName => {
      const packet = buildRowReference(EMPTY_DRAFT, [], { projectName });
      const name = referenceFilename(packet, "pdf");
      expect(name).toMatch(/^[a-z0-9-]+-reference-\d{8}T\d{6}Z\.pdf$/);
      expect(name.length).toBeLessThan(160);
      expect(packet.projectName).toBe(projectName.trim());
      return name;
    });
    expect(new Set(filenames).size).toBe(names.length);
  });
  it("preserves unnamed guest, fence and EZ packet headings and filenames", () => {
    const packets = [buildRowReference(EMPTY_DRAFT, [], { projectName: " " }),
      buildFenceReference(EMPTY_FENCE, []), buildEzReference("mechanical", EMPTY_EZ), buildEzReference("electrical", EMPTY_EZ)];
    for (const packet of packets) {
      packet.generatedAt = "2026-11-28T12:00:00.000Z";
      expect(packet).not.toHaveProperty("projectName");
      expect(referenceHeading(packet)).toBe(packet.simulator.title);
      const id = packet.simulator.id === "fence" ? "ez-building" : packet.simulator.id;
      expect(referenceFilename(packet, "json")).toBe(`onestoppgh-${id}-reference-20261128T120000Z.json`);
    }
  });
  it("exports exact current values and labels, not source sample data or private file records", () => {
    const doc = {
      name: "Fictional plan.pdf", size: 712, category: SITE_PLAN_CATEGORY, comments: "Review only",
      id: "private-record-id", draftId: "private-draft-id", objectPath: "/private/secret.pdf",
      signedUrl: "https://private.example/signed?token=secret", ownerId: "private-owner",
    };
    const packet = buildFenceReference({ ...EMPTY_FENCE, description: "José’s fictional fence — Δοκιμή" }, [doc]);
    expect(fields(packet).description).toBe("José’s fictional fence — Δοκιμή");
    expect(fields(packet).value).toBe("");
    expect(packet.attachments).toEqual([{ name: doc.name, sizeBytes: 712, documentType: SITE_PLAN_CATEGORY, comments: "Review only", verified: false }]);
    const json = JSON.stringify(packet);
    for (const secret of ["private-record-id", "private-draft-id", "/private/", "signed?token", "private-owner", "5000 FORBES", "07605"]) expect(json).not.toContain(secret);
    expect(packet.submission).toEqual({ submitted: false, paid: false, licensesVerified: false });
    expect(packet.importCompatibility.status).toBe("unverified");
    expect(packet.sections[0].fields.find(f => f.key === "description")?.label).toBe("Describe the Proposed Work");
  });
  it("omits inactive conditional answers rather than exporting old hidden data", () => {
    const packet = buildFenceReference({
      ...EMPTY_FENCE, lessee: false, lesseeName: "Hidden old lessee",
      accessories: ["Fence"], fenceHeight: "> 6 Feet", scope: ["House"], curbCut: "Hidden site work",
    }, []);
    const json = JSON.stringify(packet);
    expect(json).not.toContain("Hidden old lessee");
    expect(json).not.toContain("Hidden site work");
    expect(fields(packet)).not.toHaveProperty("fenceHeight");
    const active = buildFenceReference({ ...CAPTURED_SAMPLE, lessee: true, lesseeName: "Current lessee", scope: ["Other New", "Site Work"], curbCut: "Current answer" }, []);
    expect(fields(active).lesseeName).toBe("Current lessee");
    expect(fields(active).curbCut).toBe("Current answer");
    expect(fields(active).fenceHeight).toBe("<= 6 Feet");
    expect(active.review.incomplete).toBe(true);
  });
  it("keeps fence attachment gating and missing-list warnings in incomplete handoffs", () => {
    const packet = buildFenceReference(CAPTURED_SAMPLE, [], { documentsStatus: "unavailable" });
    expect(packet.review.incomplete).toBe(true);
    expect(packet.warnings.join(" ")).toContain("attachment list is not confirmed");
    expect(packet.review.issues.join(" ")).toContain("Scaled Site Plan");
    expect(packet.warnings.join(" ")).toContain("captured example property");
    expect(packet.sections.flatMap(s => s.fields).find(f => f.key === "parcelNumber")?.source).toBe("practice");
    expect(JSON.stringify(packet)).not.toContain('"total":50');
  });
  it("separates electrical self-performance and license fields and omits mechanical SPID", () => {
    const d = { ...EMPTY_EZ, structureType: RESIDENTIAL_SF, scope: "replacement-devices", spid: "USER-SPID", licenseNumber: "OLD-LICENSE", nonContractor: true, selfAttest: true };
    const electrical = buildEzReference("electrical", d);
    expect(fields(electrical).spid).toBe("USER-SPID");
    expect(fields(electrical).scope).toBe("REPLACEMENT OF DEVICES/FIXTURES");
    expect(fields(electrical).selfAttest).toBe(true);
    expect(fields(electrical)).not.toHaveProperty("licenseNumber");
    expect(JSON.stringify(electrical)).not.toContain("OLD-LICENSE");
    const mechanical = buildEzReference("mechanical", { ...d, scope: "mechanical-exterior" });
    expect(fields(mechanical)).not.toHaveProperty("spid");
    expect(fields(mechanical)).not.toHaveProperty("selfAttest");
    expect(fields(mechanical).licenseNumber).toBe("OLD-LICENSE");
    expect(mechanical.review.incomplete).toBe(true);
    expect(JSON.stringify(mechanical)).toContain("Observed inconsistent default");
  });
  it("exports complete visible right-of-way answers with county context, not hidden contractor data", () => {
    const packet = buildRowReference({ ...EMPTY_DRAFT, applicantRole: "Homeowner", contractor: "Hidden contractor", contactName: "Fictional Person", specificLocation: "Front boundary", startDate: "2027-06-09" }, [], {
      location: { record: { id: "not-exported", parcelId: "parcel-test", address: "Fictional address", municipality: "Example Borough" }, value: "Fictional address", checkedAt: "2026-11-27T12:00:00Z" },
    });
    expect(fields(packet).contactName).toBe("Fictional Person");
    expect(fields(packet).specificLocation).toBe("Front boundary");
    expect(fields(packet).startDate).toBe("2027-06-09");
    expect(fields(packet)["county.municipality"]).toBe("Example Borough");
    expect(JSON.stringify(packet)).not.toContain("Hidden contractor");
    expect(JSON.stringify(packet)).not.toContain("not-exported");
    expect(packet.review.incomplete).toBe(true);
  });
  it("keeps unchecked declarations distinct from missing values", () => {
    expect(displayValue(false)).toBe("Unchecked");
    expect(displayValue("")).toBe("Not provided");
    expect(displayValue(0)).toBe("0");
    expect(displayValue(["First", "Second"])).toBe("First\nSecond");
  });
});

describe("actual PDF generation", () => {
  it("includes each project's name in the PDF title and creates separate labeled fixtures", async () => {
    const font = new Uint8Array(await readFile(require.resolve("dejavu-fonts-ttf/ttf/DejaVuSans.ttf")));
    const out = new URL("../../../generated-artifacts/reference-check/", import.meta.url);
    await mkdir(out, { recursive: true });
    for (const projectName of ["Oak sidewalk", "River driveway", "Long Unicode José Δοκιμή " + "project ".repeat(10)]) {
      const packet = buildRowReference(EMPTY_DRAFT, [{ name: `${projectName}.pdf`, size: 42, category: "Site plan" }], { projectName });
      const bytes = await renderReferencePdf(packet, font);
      const parsed = await PDFDocument.load(bytes);
      expect(parsed.getTitle()).toBe(`OneStopPGH Right-of-way permit — Project: ${projectName.trim()} - practice reference`);
      const filename = referenceFilename(packet, "pdf");
      await writeFile(new URL(filename, out), bytes);
      await writeFile(new URL(filename.replace(/\.pdf$/, ".json"), out), referenceJson(packet));
    }
  }, 30000);
  it("wraps every character of a long unbroken answer", () => {
    const text = "EXACT".repeat(500);
    const lines = wrapPdfText(text, { widthOfTextAtSize: value => value.length * 5 }, 10, 500);
    expect(lines.join("")).toBe(text);
    expect(lines.every(l => l.length <= 100)).toBe(true);
  });
  it("creates paginated, readable PDFs and exact matching JSON snapshots for all ten simulators", async () => {
    const font = new Uint8Array(await readFile(require.resolve("dejavu-fonts-ttf/ttf/DejaVuSans.ttf")));
    const description = "Fictional reference test — José Δοκιμή. ".repeat(80) + "END-OF-LONG-ANSWER";
    const packets = [
      buildFenceReference({ ...CAPTURED_SAMPLE, description }, [{ name: "Fictional file.pdf", size: 128, category: SITE_PLAN_CATEGORY, comments: "Fixture only" }]),
      buildEzReference("mechanical", { ...EMPTY_EZ, structureType: RESIDENTIAL_SF, scope: "mechanical-exterior", licenseNumber: "HV-TEST-000001" }),
      buildEzReference("electrical", { ...EMPTY_EZ, structureType: RESIDENTIAL_SF, scope: "replacement-devices", spid: "SPID-FIXTURE", nonContractor: true, selfAttest: false }),
      buildRowReference({ ...EMPTY_DRAFT, contactName: "José Fictional", description }, []),
      ...WORKFLOW_IDS.map(id => buildWorkflowReference(id, { ...emptyWorkflowDraft(), answers: { description } }, [], "guest", "Synthetic multi-application project")),
    ];
    const out = new URL("../../../generated-artifacts/reference-check/", import.meta.url);
    await mkdir(out, { recursive: true });
    for (const packet of packets) {
      const bytes = await renderReferencePdf(packet, font);
      expect(Buffer.from(bytes.subarray(0, 5)).toString()).toBe("%PDF-");
      const parsed = await PDFDocument.load(bytes);
      expect(parsed.getPageCount()).toBeGreaterThan(1);
      expect(parsed.getTitle()).toContain("practice reference");
      await writeFile(new URL(`${packet.simulator.id}.pdf`, out), bytes);
      await writeFile(new URL(`${packet.simulator.id}.json`, out), JSON.stringify(packet, null, 2));
    }
  }, 30000);
});
