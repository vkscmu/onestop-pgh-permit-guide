import { type ReactNode } from "react";
import { act, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  auth: { user: { id: "owner-a" } as { id: string } | null, isLoading: false },
  requestUpload: vi.fn(),
  metadata: vi.fn(),
  rows: [] as { id: string; workflow?: string; draftId?: string }[],
}));
vi.mock("@workspace/replit-auth-web", () => ({ useAuth: () => mocks.auth }));
vi.mock("@workspace/api-client-react", () => ({
  useListDocuments: () => ({ data: mocks.rows, isSuccess: true }),
  requestDocumentUpload: mocks.requestUpload,
  updateDocumentMetadata: mocks.metadata,
  completeDocumentUpload: vi.fn(), deleteDocument: vi.fn(),
}));
import { useDocuments } from "../src/hooks/use-documents";

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>;
}
beforeEach(() => {
  mocks.auth.user = { id: "owner-a" };
  mocks.rows = [];
  mocks.requestUpload.mockReset();
  mocks.metadata.mockReset();
});

it("separates fence files from existing right-of-way uploads", () => {
  mocks.rows = [{ id: "legacy-row" }, { id: "fence", workflow: "fence" }];
  const row = renderHook(() => useDocuments(), { wrapper });
  const fence = renderHook(() => useDocuments("fence"), { wrapper });
  expect(row.result.current.documents.map(d => d.id)).toEqual(["legacy-row"]);
  expect(fence.result.current.documents.map(d => d.id)).toEqual(["fence"]);
});

it("does not offer another account a failed upload retry", async () => {
  let reject!: (error: Error) => void;
  mocks.requestUpload.mockReturnValue(new Promise((_resolve, r) => { reject = r; }));
  const { result, rerender } = renderHook(() => useDocuments("fence"), { wrapper });
  let pending!: Promise<void>;
  act(() => { pending = result.current.upload(new File(["%PDF-1.4"], "fictional.pdf", { type: "application/pdf" }), "Scaled Site Plan (required) / Scaled Site Plan (required)"); });
  expect(result.current.busy).toBe(true);
  mocks.auth.user = { id: "owner-b" };
  rerender();
  await act(async () => { reject(new Error("Interrupted upload for owner A")); await pending; });
  expect(result.current.busy).toBe(false);
  expect(result.current.retry).toBeNull();
  expect(result.current.error).toBe("");
  expect(result.current.notice).toBe("");
});

it("does not show stale metadata success after an account switch", async () => {
  let resolve!: () => void;
  mocks.metadata.mockReturnValue(new Promise<void>(r => { resolve = r; }));
  const { result, rerender } = renderHook(() => useDocuments("fence"), { wrapper });
  let pending!: Promise<boolean>;
  act(() => { pending = result.current.updateMetadata("fictional-id", "Project Narrative / Project Narrative", "Fictional comment"); });
  mocks.auth.user = { id: "owner-b" };
  rerender();
  await act(async () => { resolve(); expect(await pending).toBe(false); });
  expect(result.current.notice).toBe("");
  expect(result.current.busy).toBe(false);
});

it("shows only the selected project's files and clears failed retries on project switch", async () => {
  mocks.rows = [{ id: "a", draftId: "project-a" }, { id: "b", draftId: "project-b" }];
  let reject!: (error: Error) => void;
  mocks.requestUpload.mockReturnValue(new Promise((_resolve, r) => { reject = r; }));
  const hook = renderHook(({ id }) => useDocuments("right-of-way", id), { wrapper, initialProps: { id: "project-a" } });
  expect(hook.result.current.documents.map(d => d.id)).toEqual(["a"]);
  let pending!: Promise<void>;
  act(() => { pending = hook.result.current.upload(new File(["%PDF-1.4"], "a.pdf", { type: "application/pdf" }), "Site plan"); });
  expect(mocks.requestUpload).toHaveBeenCalledWith(expect.objectContaining({ draftId: "project-a" }), expect.anything());
  hook.rerender({ id: "project-b" });
  await act(async () => { reject(new Error("old project upload failed")); await pending; });
  expect(hook.result.current.documents.map(d => d.id)).toEqual(["b"]);
  expect(hook.result.current.retry).toBeNull();
  expect(hook.result.current.error).toBe("");
});
