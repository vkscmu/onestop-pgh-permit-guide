import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import { SAMPLE } from "../src/lib/intake";
import type { ReferencePacket } from "../src/lib/reference-export";

const mocks = vi.hoisted(() => ({
  pdf: vi.fn().mockResolvedValue(undefined), json: vi.fn(),
  projects: [
    { id: "private-a", name: "Oak sidewalk", isDefault: true, revision: 0 },
    { id: "private-b", name: "River driveway", isDefault: false, revision: 0 },
  ],
}));
vi.mock("@workspace/replit-auth-web", () => ({
  useAuth: () => ({ user: { id: "private-owner" }, isLoading: false }),
}));
vi.mock("@workspace/api-client-react", () => ({
  listPermitDrafts: async () => mocks.projects,
  createPermitDraft: vi.fn(), renamePermitDraft: vi.fn(),
  useListDocuments: () => ({ isSuccess: true, data: [
    { id: "file-a", draftId: "private-a", workflow: "right-of-way", name: "Oak plan.pdf", size: 42, category: "Site plan", objectPath: "/private/a" },
    { id: "file-b", draftId: "private-b", workflow: "right-of-way", name: "River plan.pdf", size: 84, category: "Site plan", objectPath: "/private/b" },
    { id: "fence", draftId: "private-b", workflow: "fence", name: "Other simulator.pdf", size: 1, category: "Site plan" },
  ] }),
  requestDocumentUpload: vi.fn(), completeDocumentUpload: vi.fn(), deleteDocument: vi.fn(), updateDocumentMetadata: vi.fn(),
}));
vi.mock("@/hooks/use-permit-draft", () => ({
  usePermitDraft: (_owner: string, id: string) => ({
    value: { draft: { ...SAMPLE, description: id === "private-a" ? "Oak work" : "River work" }, step: 4, ack: false, doneAt: null },
    setValue: vi.fn(), blocked: false,
  }),
}));
vi.mock("@/hooks/use-field-checks", () => ({ useFieldChecks: () => ({ checks: {}, reset: vi.fn() }) }));
vi.mock("@/components/help-panel", () => ({ HelpPanel: () => null }));
vi.mock("@/lib/reference/download", () => ({
  downloadReferencePdf: mocks.pdf, downloadReferenceJson: mocks.json, referenceFontLicenseUrl: "/license",
}));
import Home from "../src/pages/home";

it("exports the selected project's name, answers and files after switching and renaming", async () => {
  const view = render(<QueryClientProvider client={new QueryClient()}><Home /></QueryClientProvider>);
  await screen.findByTestId("reference-project-heading");
  expect(screen.getByTestId("reference-project-heading")).toHaveTextContent("Project: Oak sidewalk");
  await act(async () => { fireEvent.click(screen.getByTestId("button-reference-pdf")); });
  fireEvent.click(screen.getByTestId("button-reference-json"));
  const oak = mocks.json.mock.calls.at(-1)![0] as ReferencePacket;
  expect(mocks.pdf.mock.calls.at(-1)![0]).toBe(oak);

  fireEvent.change(screen.getByTestId("select-project-draft"), { target: { value: "private-b" } });
  expect(screen.getByTestId("reference-project-heading")).toHaveTextContent("Project: River driveway");
  await act(async () => { fireEvent.click(screen.getByTestId("button-reference-pdf")); });
  fireEvent.click(screen.getByTestId("button-reference-json"));
  const river = mocks.json.mock.calls.at(-1)![0] as ReferencePacket;
  expect(mocks.pdf.mock.calls.at(-1)![0]).toBe(river);
  expect(oak.projectName).toBe("Oak sidewalk");
  expect(river.projectName).toBe("River driveway");
  expect(oak.attachments.map(a => a.name)).toEqual(["Oak plan.pdf"]);
  expect(river.attachments.map(a => a.name)).toEqual(["River plan.pdf"]);
  expect(JSON.stringify(oak)).toContain("Oak work");
  expect(JSON.stringify(oak)).not.toContain("River");
  expect(JSON.stringify(river)).toContain("River work");
  expect(JSON.stringify(river)).not.toContain("Oak");
  for (const packet of [oak, river]) {
    expect(JSON.stringify(packet)).not.toMatch(/private-|\/private\/|Other simulator/);
    expect(packet.submission.submitted).toBe(false);
  }
  mocks.projects = mocks.projects.map(p => p.id === "private-b" ? { ...p, name: "Renamed driveway" } : p);
  fireEvent.click(screen.getByText("Refresh projects"));
  await waitFor(() => expect(screen.getByTestId("reference-project-heading")).toHaveTextContent("Renamed driveway"));
  fireEvent.click(screen.getByTestId("button-reference-json"));
  expect(mocks.json.mock.calls.at(-1)![0].projectName).toBe("Renamed driveway");
  view.unmount();
});
