import { useCallback, useEffect, useRef, useState } from "react";
import { useAssessPermitNeed } from "@workspace/api-client-react";
import { useSessionState } from "@/lib/use-session-state";
import {
  apiFailure, currentAdvice, isPinned, isTurns, MAX_CHARS, MAX_TURNS, newId, reviewBlocker, toApiTurns,
  type NeedTurn, type PinnedAdvice,
} from "@/lib/permit-need";

/** Restored sessionStorage values are checked before use; bad shapes fall back to empty. */
function useCheckedSession<T>(key: string, initial: T, valid: (v: unknown) => boolean) {
  const [raw, set, failed] = useSessionState<T>(key, initial);
  return [valid(raw) ? raw : initial, set, failed] as const;
}

export function usePermitNeed() {
  const abort = useRef(new AbortController());
  const assess = useAssessPermitNeed({ mutation: { retry: false }, request: { credentials: "include", signal: abort.current.signal } });
  const [turns, setTurns, turnsFailed] = useCheckedSession<NeedTurn[]>("permitNeed.turns.v1", [], isTurns);
  const [pinned, setPinned, adviceFailed] = useCheckedSession<PinnedAdvice | null>("permitNeed.advice.v1", null, isPinned);
  const [draft, setDraft, draftFailed] = useCheckedSession<string>("permitNeed.input.v1", "", v => typeof v === "string" && v.length <= MAX_CHARS);
  const [interrupted, setInterrupted, pendingFailed] = useCheckedSession<boolean>("permitNeed.pending.v1", false, v => typeof v === "boolean");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [retryAt, setRetryAt] = useState(0);
  const [now, setNow] = useState(Date.now());
  const turnsRef = useRef(turns);
  turnsRef.current = turns;
  const inFlight = useRef(false);
  const gen = useRef(0);

  useEffect(() => () => { gen.current++; abort.current.abort(); }, []);
  useEffect(() => {
    if (!retryAt) return;
    const t = window.setInterval(() => { setNow(Date.now()); if (Date.now() >= retryAt) setRetryAt(0); }, 1000);
    return () => window.clearInterval(t);
  }, [retryAt]);

  const writeTurns = useCallback((next: NeedTurn[]) => { turnsRef.current = next; setTurns(next); }, [setTurns]);

  /** Upsert by id (voice events can be corrected); new facts make older advice stale. */
  const upsert = useCallback((turn: NeedTurn) => {
    const cur = turnsRef.current;
    const i = cur.findIndex(t => t.id === turn.id);
    writeTurns(i < 0 ? [...cur, turn] : cur.map((t, j) => j === i ? turn : t));
    setPinned(null);
  }, [writeTurns, setPinned]);

  const review = useCallback(async () => {
    if (inFlight.current || Date.now() < retryAt) return;
    const snapshot = turnsRef.current;
    const blocker = reviewBlocker(snapshot);
    if (blocker) { setError(blocker); return; }
    inFlight.current = true;
    const token = ++gen.current;
    setBusy(true); setError(""); setInterrupted(true);
    try {
      const advice = await assess.mutateAsync({ data: { turns: toApiTurns(snapshot) } });
      if (token !== gen.current) return;
      // Facts added while waiting make this reply stale; keep the reply visible but unpinned.
      const reply: NeedTurn = { id: newId("guide"), role: "assistant", content: advice.answer, source: "typed" };
      const changed = turnsRef.current !== snapshot;
      const next = [...turnsRef.current, reply];
      writeTurns(next);
      setPinned(changed ? null : { advice, throughId: reply.id, count: next.length });
    } catch (e) {
      if (token !== gen.current) return;
      const f = apiFailure(e, "The guide could not answer just now. Your message is saved; select Try again.");
      if (f.seconds) { setRetryAt(Date.now() + f.seconds * 1000); setNow(Date.now()); }
      setError(f.message);
    } finally {
      if (token === gen.current) { setBusy(false); setInterrupted(false); }
      if (token === gen.current) inFlight.current = false;
    }
  }, [assess, retryAt, setInterrupted, setPinned, writeTurns]);

  const send = useCallback(async () => {
    const text = draft.trim();
    if (!text || inFlight.current) return;
    if (turnsRef.current.length + 1 > MAX_TURNS) {
      setError(`This conversation reached ${MAX_TURNS} messages. Start over with a short summary so nothing earlier is dropped.`);
      return;
    }
    upsert({ id: newId("you"), role: "user", content: text.slice(0, MAX_CHARS), source: "typed" });
    setDraft("");
    await review();
  }, [draft, review, setDraft, upsert]);

  const reset = useCallback(() => {
    gen.current++; inFlight.current = false;
    abort.current.abort(); abort.current = new AbortController();
    writeTurns([]); setPinned(null); setDraft(""); setInterrupted(false); setError(""); setBusy(false);
  }, [setDraft, setInterrupted, setPinned, writeTurns]);

  const last = turns[turns.length - 1];
  return {
    turns, turnsRef, upsert, draft, setDraft, send, review, reset, busy, error, setError,
    advice: currentAdvice(pinned, turns),
    unanswered: !busy && last?.role === "user",
    interrupted: interrupted && !busy,
    retrySeconds: retryAt > now ? Math.ceil((retryAt - now) / 1000) : 0,
    atLimit: turns.length + 1 > MAX_TURNS,
    storageFailed: turnsFailed || adviceFailed || draftFailed || pendingFailed,
    import: (t: NeedTurn[], d: string) => { writeTurns(t); setDraft(d); setPinned(null); },
  };
}
export type PermitNeedState = ReturnType<typeof usePermitNeed>;
