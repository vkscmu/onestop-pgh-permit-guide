import { act, renderHook } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { EMPTY_DRAFT } from "../src/lib/intake";
import { useFieldChecks } from "../src/hooks/use-field-checks";

const { mutate } = vi.hoisted(() => ({ mutate: vi.fn() }));
vi.mock("@workspace/api-client-react", () => ({ useCheckField: () => ({ mutateAsync: mutate }) }));
const feedback = { status: "valid", message: "Old response" };
function deferred() {
  let resolve!: (v: unknown) => void;
  let reject!: (e: Error) => void;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
beforeEach(() => { mutate.mockReset(); });

it.each(["value", "context", "reset", "error"])("ignores stale %s replies", async (mode) => {
  const pending = deferred();
  mutate.mockReturnValue(pending.promise);
  const { result } = renderHook(useFieldChecks);
  let draft = { ...EMPTY_DRAFT, description: "Trench", endDate: "2099-01-03" };
  let run!: Promise<void>;
  act(() => { run = result.current.check("description", draft, () => draft); });
  if (mode === "reset") act(() => result.current.reset());
  else draft = { ...draft, [mode === "context" ? "endDate" : "description"]: "changed" };
  await act(async () => { mode === "error" ? pending.reject(new Error("offline")) : pending.resolve(feedback); await run; });
  expect(result.current.checks.description?.phase).not.toBe("done");
  expect(result.current.checks.description?.phase).not.toBe("error");
});

it("newest response wins, including reset followed by the same field", async () => {
  const first = deferred(), second = deferred();
  mutate.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
  const { result } = renderHook(useFieldChecks);
  const draft = { ...EMPTY_DRAFT, description: "Trench" };
  let a!: Promise<void>, b!: Promise<void>;
  act(() => { a = result.current.check("description", draft, () => draft); });
  act(() => result.current.reset());
  act(() => { b = result.current.check("description", draft, () => draft); });
  await act(async () => { second.resolve({ ...feedback, message: "New" }); await b; });
  await act(async () => { first.resolve(feedback); await a; });
  expect(result.current.checks.description).toMatchObject({ phase: "done", feedback: { message: "New" } });
});

it("shows retryable failure and accepts retry without changing answers", async () => {
  mutate.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(feedback);
  const { result } = renderHook(useFieldChecks);
  const draft = { ...EMPTY_DRAFT, description: "Trench" };
  await act(() => result.current.check("description", draft, () => draft));
  expect(result.current.checks.description?.phase).toBe("error");
  await act(() => result.current.check("description", draft, () => draft));
  expect(result.current.checks.description?.phase).toBe("done");
  expect(draft.description).toBe("Trench");
});
