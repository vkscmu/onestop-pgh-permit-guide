import { useEffect, useRef, useState } from "react";
import { EMPTY_EZ, loadEz, saveEz, type EzDraft, type Trade } from "@/lib/ez";

/** Browser-only EZ draft, isolated per trade and per account/guest. Never touches fence or ROW keys. */
export function useEzDraft(trade: Trade, userId?: string | null) {
  const [initial] = useState(() => loadEz(trade, userId));
  const [draft, setDraft] = useState<EzDraft>(initial.saved?.draft ?? EMPTY_EZ);
  const [step, setStep] = useState(initial.saved?.step ?? 0);
  const [savedAt, setSavedAt] = useState<string | null>(initial.saved?.savedAt || null);
  const [error, setError] = useState<string | null>(initial.error);
  const first = useRef(true);

  const saveNow = (d = draft, s = step) => {
    const r = saveEz(trade, userId, d, s);
    if (r.ok) { setSavedAt(r.savedAt); setError(null); } else setError(r.error);
    return r.ok;
  };
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    saveNow(draft, step);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, step]);

  return { draft, setDraft, step, setStep, savedAt, error, saveNow };
}
export type EzDraftManager = ReturnType<typeof useEzDraft>;
