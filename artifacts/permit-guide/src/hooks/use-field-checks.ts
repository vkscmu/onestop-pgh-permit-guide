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
  const [checks, setChecks] = useState<Partial<Record<FieldKey, CheckState>>>({});

  const check = useCallback(async (field: FieldKey, draft: Draft, getCurrent: () => Draft) => {
    const value = draft[field].slice(0, 4000);
    const n = (seq.current[field] ?? 0) + 1;
    seq.current[field] = n;
    setChecks((c) => ({ ...c, [field]: { phase: "loading", value } }));
    const context: Record<string, string> = {};
    for (const [k, v] of Object.entries(draft)) if (k !== field && v) context[k] = v.slice(0, 1500);
    try {
      const feedback = await mutateRef.current({ data: { field, value, context } });
      // stale guard: newer request started, or user edited since
      if (seq.current[field] !== n || getCurrent()[field].slice(0, 4000) !== value) return;
      setChecks((c) => ({ ...c, [field]: { phase: "done", value, feedback } }));
    } catch {
      if (seq.current[field] !== n) return;
      setChecks((c) => ({ ...c, [field]: { phase: "error", value } }));
    }
  }, []);

  const reset = useCallback(() => { seq.current = {}; setChecks({}); }, []);
  return { checks, check, reset };
}
