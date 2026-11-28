import { useEffect, useRef, useState } from "react";
import { EMPTY_FENCE, type FenceDraft, loadFence, saveFence } from "@/lib/fence";

/** Browser-only fence draft. Key is isolated per account vs guest and never touches the ROW draft. */
export function useFenceDraft(userId?: string | null) {
  const [initial] = useState(() => loadFence(userId));
  const [draft, setDraft] = useState<FenceDraft>(initial.saved?.draft ?? EMPTY_FENCE);
  const [step, setStep] = useState(initial.saved?.step ?? 0);
  const [savedAt, setSavedAt] = useState<string | null>(initial.saved?.savedAt || null);
  const [error, setError] = useState<string | null>(initial.error);
  const first = useRef(true);

  const saveNow = (d = draft, s = step) => {
    const r = saveFence(userId, d, s);
    if (r.ok) { setSavedAt(r.savedAt); setError(null); } else setError(r.error);
    return r.ok;
  };
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    // Persist before a route switch/unmount can cancel a delayed save.
    saveNow(draft, step);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, step, userId]);

  return { draft, setDraft, step, setStep, savedAt, error, saveNow };
}
export type FenceDraftManager = ReturnType<typeof useFenceDraft>;
