import { useCallback, useEffect, useRef, useState } from "react";
import { askWorkflowGuide } from "@workspace/api-client-react";
import type { WorkflowDraft, WorkflowId } from "@workspace/permit-workflows";
import { guideKey, writeOptions } from "@/lib/workflow";

export interface GuideTurn { role: "user" | "assistant"; content: string; field?: string }
interface Stored { turns: GuideTurn[]; failed: { message: string; field?: string } | null; pending: { message: string; field?: string } | null }

function read(key: string): Stored {
  try {
    const v = JSON.parse(sessionStorage.getItem(key) ?? "null") as Stored | null;
    if (!v || !Array.isArray(v.turns)) return { turns: [], failed: null, pending: null };
    const turns = v.turns.filter(t => t && (t.role === "user" || t.role === "assistant") && typeof t.content === "string").slice(-60);
    // A request interrupted by navigation or closing the tab becomes an explicit retry, never a silent resend.
    const failed = v.pending ?? v.failed ?? null;
    return { turns, failed: failed && typeof failed.message === "string" ? failed : null, pending: null };
  } catch { return { turns: [], failed: null, pending: null }; }
}

/** Typed field-aware helper. Conversation is isolated per workflow + owner + project in this tab's session. */
export function useWorkflowGuide(workflow: WorkflowId, owner: string, project: string) {
  const key = guideKey(workflow, owner, project);
  const [state, setState] = useState<Stored>(() => read(key));
  const [error, setError] = useState("");
  const [storageFailed, setStorageFailed] = useState(false);
  const stateRef = useRef(state);
  const abortRef = useRef<AbortController | null>(null);
  const write = useCallback((next: Stored) => {
    stateRef.current = next; setState(next);
    try { sessionStorage.setItem(key, JSON.stringify(next)); setStorageFailed(false); } catch { setStorageFailed(true); }
  }, [key]);
  useEffect(() => () => abortRef.current?.abort(), []);

  const ask = useCallback(async (message: string, draft: WorkflowDraft, field?: string) => {
    const text = message.trim().slice(0, 2000);
    if (!text || stateRef.current.pending) return;
    const ac = new AbortController(); abortRef.current = ac;
    const history = stateRef.current.turns.slice(-12).map(t => ({ role: t.role, content: t.content.slice(0, 3000) }));
    write({ ...stateRef.current, failed: null, pending: { message: text, field } });
    setError("");
    try {
      const res = await askWorkflowGuide(workflow, { message: text, draft, ...(field ? { field } : {}), history }, { ...writeOptions, signal: ac.signal });
      if (ac.signal.aborted) return;
      write({ turns: [...stateRef.current.turns, { role: "user", content: text, field }, { role: "assistant", content: res.answer }], failed: null, pending: null });
    } catch (e) {
      if (ac.signal.aborted) return;
      const status = (e as { status?: number })?.status;
      setError(status === 429 ? "The guide is busy. Wait a moment and retry." : typeof navigator !== "undefined" && navigator.onLine === false
        ? "You appear to be offline. Retry when connected." : "The guide could not answer just now.");
      write({ ...stateRef.current, failed: { message: text, field }, pending: null });
    }
  }, [workflow, write]);

  const cancel = () => {
    abortRef.current?.abort();
    const p = stateRef.current.pending;
    if (p) write({ ...stateRef.current, pending: null, failed: p });
  };
  const clear = () => { abortRef.current?.abort(); write({ turns: [], failed: null, pending: null }); setError(""); };
  return { turns: state.turns, pending: state.pending, failed: state.failed, error, storageFailed, ask, cancel, clear };
}
export type WorkflowGuide = ReturnType<typeof useWorkflowGuide>;
