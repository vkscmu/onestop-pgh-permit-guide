import { useEffect, useRef, useState } from "react";
import { askFenceGuide, type ChatTurn } from "@workspace/api-client-react";

const key = (userId?: string | null) => `onestoppgh-fence-guide-chat-v1:${userId ? `user:${userId}` : "guest"}`;
function load(userId?: string | null): ChatTurn[] {
  try {
    const v = JSON.parse(sessionStorage.getItem(key(userId)) ?? "[]");
    return Array.isArray(v) ? v.filter(t => t && (t.role === "user" || t.role === "assistant") && typeof t.content === "string") : [];
  } catch { return []; }
}

/** Typed fence guide. Answers are advice only and never change the draft. */
export function useFenceGuide(userId?: string | null) {
  const [turns, setTurns] = useState<ChatTurn[]>(() => load(userId));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [failed, setFailed] = useState<{ message: string; context: Record<string, string> } | null>(null);
  const seq = useRef(0);
  useEffect(() => { try { sessionStorage.setItem(key(userId), JSON.stringify(turns.slice(-40))); } catch { /* session-only */ } }, [turns, userId]);
  useEffect(() => () => { seq.current++; }, []);

  const ask = async (message: string, context: Record<string, string>) => {
    const text = message.trim().slice(0, 2000);
    if (!text || pending) return;
    const history = turns.slice(-12).map(t => ({ role: t.role, content: t.content.slice(0, 4000) }));
    const n = ++seq.current;
    setPending(true); setError(null); setFailed(null);
    setTurns(t => [...t, { role: "user", content: text }]);
    try {
      const res = await askFenceGuide({ message: text, context, history }, { credentials: "include" });
      if (n !== seq.current) return;
      setTurns(t => [...t, { role: "assistant", content: res.answer }]);
    } catch {
      if (n !== seq.current) return;
      setTurns(t => t.slice(0, -1));
      setError("The guide couldn't answer just now. Your question is kept below so you can retry.");
      setFailed({ message: text, context });
    } finally { if (n === seq.current) setPending(false); }
  };
  const retry = failed ? () => ask(failed.message, failed.context) : null;
  const clear = () => { seq.current++; setTurns([]); setError(null); setFailed(null); setPending(false); };
  return { turns, pending, error, ask, retry, clear, failedMessage: failed?.message ?? null };
}
export type FenceGuide = ReturnType<typeof useFenceGuide>;
