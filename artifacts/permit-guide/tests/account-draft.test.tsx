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
  expect(save).toHaveBeenCalledWith(expect.objectContaining({ revision: 0, snapshot: expect.objectContaining({ stepId: "project" }) }), expect.anything());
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
