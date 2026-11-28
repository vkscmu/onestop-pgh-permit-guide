import { useEffect, useRef, useState } from "react";
import { askEzGuide, type ChatTurn } from "@workspace/api-client-react";
import { ezGuideKey, type Trade } from "@/lib/ez";

function load(trade: Trade, userId?: string | null): ChatTurn[] {
  try {
    const v = JSON.parse(sessionStorage.getItem(ezGuideKey(trade, userId)) ?? "[]");
    return Array.isArray(v) ? v.filter(t => t && (t.role === "user" || t.role === "assistant") && typeof t.content === "string") : [];
  } catch { return []; }
}

/** Typed EZ guide, one chat per trade and account. Answers are advice only and never change the draft. */
export function useEzGuide(trade: Trade, userId?: string | null) {
  const [turns, setTurns] = useState<ChatTurn[]>(() => load(trade, userId));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [failed, setFailed] = useState<{ message: string; context: Record<string, string> } | null>(null);
  const seq = useRef(0);
  useEffect(() => { try { sessionStorage.setItem(ezGuideKey(trade, userId), JSON.stringify(turns.slice(-40))); } catch { /* session-only */ } }, [turns, trade, userId]);
  useEffect(() => () => { seq.current++; }, []);

  const ask = async (message: string, context: Record<string, string>) => {
    const text = message.trim().slice(0, 2000);
    if (!text || pending) return;
    const history = turns.slice(-12).map(t => ({ role: t.role, content: t.content.slice(0, 4000) }));
    const n = ++seq.current;
    setPending(true); setError(null); setFailed(null);
    setTurns(t => [...t, { role: "user", content: text }]);
    try {
      const res = await askEzGuide(trade, { message: text, context, history }, { credentials: "include" });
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
export type EzGuide = ReturnType<typeof useEzGuide>;
