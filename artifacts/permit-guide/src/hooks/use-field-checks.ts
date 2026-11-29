import { useCallback, useRef, useState } from "react";
import { useCheckField, type FieldFeedback } from "@workspace/api-client-react";
import type { Draft, FieldKey } from "@/lib/intake";

export type CheckState =
  | { phase: "idle" }
  | { phase: "loading"; value: string }
  | { phase: "done"; value: string; feedback: FieldFeedback }
  | { phase: "error"; value: string };

export function useFieldChecks() {
  const { mutateAsync } = useCheckField();
  const mutateRef = useRef(mutateAsync);
  mutateRef.current = mutateAsync;
  const seq = useRef<Partial<Record<FieldKey, number>>>({});
  const epoch = useRef(0);
  const [checks, setChecks] = useState<Partial<Record<FieldKey, CheckState>>>({});

  const check = useCallback(async (field: FieldKey, draft: Draft, getCurrent: () => Draft) => {
    const value = draft[field].slice(0, 4000);
    const snapshot = JSON.stringify(draft);
    const generation = epoch.current;
    const n = (seq.current[field] ?? 0) + 1;
    seq.current[field] = n;
    setChecks((c) => ({ ...c, [field]: { phase: "loading", value } }));
    const context: Record<string, string> = {};
    for (const [k, v] of Object.entries(draft)) if (k !== field && v) context[k] = v.slice(0, 1500);
    try {
      const feedback = await mutateRef.current({ data: { field, value, context } });
      // stale guard: newer request started, or user edited since
      if (epoch.current !== generation || seq.current[field] !== n || JSON.stringify(getCurrent()) !== snapshot) return;
      setChecks((c) => ({ ...c, [field]: { phase: "done", value, feedback } }));
    } catch (err) {
      if (epoch.current !== generation || seq.current[field] !== n || JSON.stringify(getCurrent()) !== snapshot) return;
      // Signed-out visitors get local checks only; the AI check needs an account.
      if ((err as { status?: number })?.status === 401) { setChecks((c) => ({ ...c, [field]: { phase: "idle" } })); return; }
      setChecks((c) => ({ ...c, [field]: { phase: "error", value } }));
    }
  }, []);

  const reset = useCallback(() => { epoch.current++; seq.current = {}; setChecks({}); }, []);
  return { checks, check, reset };
}
