import { act, fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
const { pdf, json } = vi.hoisted(() => ({ pdf: vi.fn(), json: vi.fn() }));
vi.mock("../src/lib/reference/download", () => ({ downloadReferencePdf: pdf, downloadReferenceJson: json, referenceFontLicenseUrl: "/font-license.txt" }));
import { ReferenceDownloads } from "../src/components/reference-downloads";
import { buildEzReference } from "../src/lib/reference-export";
import { EMPTY_EZ } from "../src/lib/ez";

it("downloads paired snapshots, keeps current answers, and handles pending PDF creation", async () => {
  let resolve!: () => void;
  pdf.mockReturnValue(new Promise<void>(r => { resolve = r; }));
  const packet = buildEzReference("electrical", { ...EMPTY_EZ, spid: "Current value" });
  const { rerender } = render(<ReferenceDownloads packet={packet} />);
  fireEvent.click(screen.getByTestId("button-reference-pdf"));
  expect(screen.getByTestId("button-reference-json")).toBeDisabled();
  expect(screen.getByTestId("button-reference-pdf")).toHaveTextContent("Creating PDF");
  await act(async () => { resolve(); });
  rerender(<ReferenceDownloads packet={{ ...packet, generatedAt: "2027-01-01T12:00:00Z" }} />);
  fireEvent.click(screen.getByTestId("button-reference-json"));
  expect(pdf.mock.calls.at(-1)?.[0]).toBe(packet);
  expect(json.mock.calls.at(-1)?.[0]).toBe(packet);
  const edited = buildEzReference("electrical", { ...EMPTY_EZ, spid: "Edited value" });
  rerender(<ReferenceDownloads packet={edited} />);
  fireEvent.click(screen.getByTestId("button-reference-json"));
  expect(json.mock.calls.at(-1)?.[0]).toBe(edited);
});

it("reports a PDF failure and leaves JSON available without changing the draft", async () => {
  pdf.mockRejectedValue(new Error("Font request failed"));
  const packet = buildEzReference("mechanical", EMPTY_EZ);
  render(<ReferenceDownloads packet={packet} />);
  await act(async () => { fireEvent.click(screen.getByTestId("button-reference-pdf")); });
  expect(screen.getByRole("alert")).toHaveTextContent("PDF could not be created");
  expect(screen.getByTestId("button-reference-json")).not.toBeDisabled();
  fireEvent.click(screen.getByTestId("button-reference-json"));
  expect(json.mock.calls.at(-1)?.[0]).toBe(packet);
  expect(packet.submission.submitted).toBe(false);
});

it("honors upload/loading guards and exposes attachment/import/privacy warnings", () => {
  const packet = buildEzReference("mechanical", EMPTY_EZ);
  packet.documentsStatus = "unavailable";
  render(<ReferenceDownloads packet={packet} disabled disabledReason="Upload is in progress." />);
  expect(screen.getByTestId("button-reference-pdf")).toBeDisabled();
  expect(screen.getByTestId("button-reference-json")).toBeDisabled();
  expect(screen.getByText("Upload is in progress.")).toBeInTheDocument();
  expect(screen.getByText(/Attachment metadata may be incomplete/)).toBeInTheDocument();
  expect(screen.getByText(/JSON import compatibility is unconfirmed/)).toBeInTheDocument();
});
