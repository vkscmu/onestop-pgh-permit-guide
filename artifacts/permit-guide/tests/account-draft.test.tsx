import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { usePermitDraft } from "../src/hooks/use-permit-draft";
import { restoreDraft, snapshotOf } from "../src/lib/saved-draft";
import { EMPTY_DRAFT, STEPS, STORAGE_KEY } from "../src/lib/intake";

const { get, save } = vi.hoisted(() => ({ get: vi.fn(), save: vi.fn() }));
vi.mock("@workspace/api-client-react", () => ({ getPermitDraft: get, savePermitDraft: save }));
const empty = { revision: 0, updatedAt: null, snapshot: null };
beforeEach(() => {
  get.mockReset(); save.mockReset();
  get.mockResolvedValue(empty);
  save.mockImplementation(async data => ({ ...data, revision: data.revision + 1, updatedAt: new Date().toISOString() }));
});
it("starts at Contact and migrates old numeric steps by meaning", () => {
  expect(STEPS[restoreDraft(null).step].id).toBe("contact");
  for (const [step, id] of ["project", "location", "schedule", "contact", "review"].entries()) {
    expect(STEPS[restoreDraft(JSON.stringify({ step })).step].id).toBe(id);
  }
});
it("saves incomplete answers and resumes the account on a fresh browser", async () => {
  const first = renderHook(() => usePermitDraft("resident-a"));
  await waitFor(() => expect(first.result.current.ready).toBe(true));
  act(() => first.result.current.setValue(v => ({ ...v, draft: { ...v.draft, contactName: "Demo Resident" }, step: 1 })));
  await act(async () => { await first.result.current.save(true); });
  expect(save).toHaveBeenCalledWith(expect.objectContaining({ revision: 0, snapshot: expect.objectContaining({ stepId: "project" }) }), undefined, expect.anything());
  const cloud = { revision: 1, updatedAt: new Date().toISOString(), snapshot: snapshotOf(first.result.current.value) };
  first.unmount(); localStorage.clear(); get.mockResolvedValue(cloud);
  const second = renderHook(() => usePermitDraft("resident-a"));
  await waitFor(() => expect(second.result.current.value.draft.contactName).toBe("Demo Resident"));
  expect(second.result.current.value.step).toBe(1);
  expect(second.result.current.pending).toBe(false);
  expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
});
it("requires a choice before importing a guest draft over an account draft", async () => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ draft: { ...EMPTY_DRAFT, contactName: "Browser Resident" }, stepId: "contact" }));
  get.mockResolvedValue({ ...empty, revision: 3, snapshot: { draft: { contactName: "Account Resident" }, stepId: "location" } });
  const hook = renderHook(() => usePermitDraft("resident-choice"));
  await waitFor(() => expect(hook.result.current.choice).not.toBeNull());
  expect(hook.result.current.blocked).toBe(true);
  expect(save).not.toHaveBeenCalled();
  act(() => hook.result.current.chooseBrowser());
  await act(async () => { await hook.result.current.save(); });
  expect(save.mock.calls[0][0].revision).toBe(3);
  expect(save.mock.calls[0][0].snapshot.draft.contactName).toBe("Browser Resident");
});
it("retains pending local answers on failure and asks before resolving a conflict", async () => {
  const hook = renderHook(() => usePermitDraft("resident-conflict"));
  await waitFor(() => expect(hook.result.current.ready).toBe(true));
  act(() => hook.result.current.setValue(v => ({ ...v, draft: { ...v.draft, phone: "412-555-0142" } })));
  save.mockRejectedValueOnce(new Error("offline"));
  await act(async () => { await hook.result.current.save(); });
  expect(hook.result.current.error).toContain("Not saved");
  expect(JSON.parse(localStorage.getItem(`${STORAGE_KEY}.account.resident-conflict`)!).draft.phone).toBe("412-555-0142");
  save.mockRejectedValueOnce({ status: 409 });
  get.mockResolvedValue({ ...empty, revision: 4, snapshot: { draft: { phone: "412-555-0199" }, stepId: "review" } });
  await act(async () => { await hook.result.current.save(); });
  expect(hook.result.current.blocked).toBe(true);
  act(() => hook.result.current.chooseAccount());
  expect(hook.result.current.value.draft.phone).toBe("412-555-0199");
  expect(hook.result.current.pending).toBe(false);
});

it("scopes cloud writes and browser backups to the selected project", async () => {
  const first = renderHook(() => usePermitDraft("resident-projects", "project-a", true));
  await waitFor(() => expect(first.result.current.ready).toBe(true));
  act(() => first.result.current.setValue(v => ({ ...v, draft: { ...v.draft, contactName: "Project A Resident" } })));
  await act(async () => { await first.result.current.save(); });
  expect(save).toHaveBeenLastCalledWith(expect.anything(), { draftId: "project-a" }, expect.anything());
  first.unmount();
  const second = renderHook(() => usePermitDraft("resident-projects", "project-b"));
  await waitFor(() => expect(second.result.current.ready).toBe(true));
  expect(second.result.current.value.draft.contactName).toBe("");
  expect(get).toHaveBeenLastCalledWith({ draftId: "project-b" }, expect.anything());
  expect(JSON.parse(localStorage.getItem(`${STORAGE_KEY}.account.resident-projects.project.project-a`)!).draft.contactName).toBe("Project A Resident");
});

it("migrates an unsaved account backup only into the original project", async () => {
  const legacy = `${STORAGE_KEY}.account.resident-legacy`;
  localStorage.setItem(legacy, JSON.stringify({ draft: { contactName: "Unsaved legacy" }, stepId: "project", dirty: true, revision: 0 }));
  const other = renderHook(() => usePermitDraft("resident-legacy", "new-project"));
  await waitFor(() => expect(other.result.current.ready).toBe(true));
  expect(other.result.current.value.draft.contactName).toBe("");
  expect(localStorage.getItem(legacy)).not.toBeNull();
  other.unmount();
  const original = renderHook(() => usePermitDraft("resident-legacy", "original-project", true));
  await waitFor(() => expect(original.result.current.ready).toBe(true));
  expect(original.result.current.value.draft.contactName).toBe("Unsaved legacy");
  await act(async () => { await original.result.current.save(); });
  expect(localStorage.getItem(legacy)).toBeNull();
  expect(JSON.parse(localStorage.getItem(`${legacy}.project.original-project`)!).draft.contactName).toBe("Unsaved legacy");
});

it("does not offer the anonymous browser draft to an unrelated new project", async () => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ draft: { contactName: "Guest work" }, stepId: "contact" }));
  const hook = renderHook(() => usePermitDraft("resident-new", "new-project"));
  await waitFor(() => expect(hook.result.current.ready).toBe(true));
  expect(hook.result.current.choice).toBeNull();
  expect(hook.result.current.value.draft.contactName).toBe("");
  expect(localStorage.getItem(STORAGE_KEY)).not.toBeNull();
});

it("cannot let a delayed project save update the newly mounted project's revision", async () => {
  let resolve!: (v: unknown) => void;
  const first = renderHook(() => usePermitDraft("resident-race", "project-a"));
  await waitFor(() => expect(first.result.current.ready).toBe(true));
  act(() => first.result.current.setValue(v => ({ ...v, draft: { ...v.draft, contactName: "A" } })));
  save.mockReturnValueOnce(new Promise(r => { resolve = r; }));
  let pending!: Promise<void>;
  act(() => { pending = first.result.current.save(); });
  first.unmount();
  const second = renderHook(() => usePermitDraft("resident-race", "project-b"));
  await waitFor(() => expect(second.result.current.ready).toBe(true));
  await act(async () => { resolve({ ...empty, revision: 42 }); await pending; });
  act(() => second.result.current.setValue(v => ({ ...v, draft: { ...v.draft, contactName: "B" } })));
  await act(async () => { await second.result.current.save(); });
  expect(save).toHaveBeenLastCalledWith(expect.objectContaining({ revision: 0 }), { draftId: "project-b" }, expect.anything());
});
