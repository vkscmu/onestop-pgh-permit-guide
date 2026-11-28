import { useEffect, useRef, useState } from "react";
import { Conversation, type VoiceConversation } from "@elevenlabs/react";
import { useStartVoiceSession, useExtractVoiceFields, type VoiceAnswer } from "@workspace/api-client-react";
import { FIELDS, localError, type Draft, type FieldKey } from "@/lib/intake";
import { checkVoiceAudioSupport } from "@/lib/voice-audio-support";
import { useSessionState } from "@/lib/use-session-state";
import { useAuth } from "@workspace/replit-auth-web";

function voiceFailure(error: unknown, fallback: string) {
  const failure = error as { status?: number; data?: { error?: unknown }; headers?: Headers };
  const message = [401, 403, 429, 503].includes(failure?.status ?? 0) && typeof failure.data?.error === "string"
    ? failure.data.error : fallback;
  const seconds = Number(failure?.headers?.get("Retry-After"));
  return { message, seconds: Number.isFinite(seconds) && seconds > 0 ? seconds : 0 };
}

type Turn = { role: "user" | "assistant"; content: string; id: string };
type Props = { draft: Draft; field: FieldKey | null; active: boolean; onApply: (changes: { field: FieldKey; value: string }[]) => void };

export function VoiceHelper({ draft, field, active, onApply }: Props) {
  const auth = useAuth();
  const session = useStartVoiceSession({ request: { headers: { "Content-Type": "application/json" } }, mutation: { retry: false } });
  const extract = useExtractVoiceFields({ mutation: { retry: false } });
  const starting = useRef(false);
  const reviewing = useRef(false);
  const [retryAt, setRetryAt] = useState(0);
  const [reviewRetryAt, setReviewRetryAt] = useState(0);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!retryAt && !reviewRetryAt) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [retryAt, reviewRetryAt]);
  const call = useRef<VoiceConversation | null>(null);
  const generation = useRef(0);
  const reviewGeneration = useRef(0);
  const [turns, setTurns, turnsStorageFailed] = useSessionState<Turn[]>("permit.voice.turns.v1", []);
  const turnsRef = useRef<Turn[]>(turns);
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const [status, setStatus] = useState<"idle" | "connecting" | "connected" | "ending">("idle");
  const [speaking, setSpeaking] = useState(false);
  const [muted, setMuted] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult, resultStorageFailed] = useSessionState<VoiceAnswer | null>("permit.voice.result.v1", null);
  const [snapshot, setSnapshot, snapshotStorageFailed] = useSessionState<Draft>("permit.voice.snapshot.v1", draft);
  const [selectedFields, setSelected, selectionStorageFailed] = useSessionState<FieldKey[]>("permit.voice.selected.v1", []);
  const selected = new Set(selectedFields);
  const [applied, setApplied, appliedStorageFailed] = useSessionState("permit.voice.applied.v1", false);
  const [message, setMessage, messageStorageFailed] = useSessionState("permit.voice.message.v1", "");
  const [reviewInterrupted, setReviewInterrupted, pendingStorageFailed] = useSessionState("permit.voice.review-pending.v1", false);
  const append = (turn: Turn) => {
    const index = turnsRef.current.findIndex(t => t.id === turn.id);
    const next = index < 0 ? [...turnsRef.current, turn] : turnsRef.current.map((t, i) => i === index ? turn : t);
    turnsRef.current = next;
    setTurns(next);
  };
  const stop = async () => {
    // Invalidate pending connection attempts too: closing the panel must stop the mic.
    generation.current++;
    const current = call.current;
    call.current = null;
    setStatus("ending");
    try { await current?.endSession(); } finally { setStatus("idle"); setSpeaking(false); setMuted(false); }
  };
  const stopRef = useRef(stop);
  stopRef.current = stop;
  useEffect(() => { if (!active) void stopRef.current(); }, [active]);
  useEffect(() => () => { generation.current++; void call.current?.endSession(); call.current = null; }, []);

  const start = async () => {
    if (!auth.isAuthenticated || starting.current || reviewing.current || status !== "idle" || extract.isPending || Date.now() < retryAt) return;
    starting.current = true;
    setError(""); setStatus("connecting"); setResult(null); setApplied(false);
    const token = ++generation.current;
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("Microphone access is unavailable. Use a recent browser or typed help.");
      await checkVoiceAudioSupport();
      if (token !== generation.current) return;
      // Ask explicitly before spending a session; the SDK owns the live audio stream.
      const permission = await navigator.mediaDevices.getUserMedia({ audio: true });
      permission.getTracks().forEach(t => t.stop());
      if (token !== generation.current) return;
      const credentials = await session.mutateAsync();
      if (token !== generation.current) return;
      const prefix = crypto.randomUUID();
      const connection = await Conversation.startSession({
        signedUrl: credentials.signedUrl, connectionType: "websocket", textOnly: false,
        dynamicVariables: { intake_context: JSON.stringify({
          currentDraft: draftRef.current, currentField: field,
          previousConversation: turnsRef.current.map(({ role, content }) => ({ role, content })),
        }) },
        onMessage: event => {
          if (token !== generation.current || !event.message.trim()) return;
          append({ id: `${prefix}:${event.role}:${event.event_id}`, role: event.role === "user" ? "user" : "assistant", content: event.message });
        },
        onModeChange: ({ mode }) => { if (token === generation.current) setSpeaking(mode === "speaking"); },
        onAgentResponseCorrection: event => {
          if (token !== generation.current) return;
          append({ id: `${prefix}:agent:${event.event_id}`, role: "assistant", content: event.corrected_agent_response });
        },
        onDisconnect: () => {
          if (token !== generation.current) return;
          call.current = null; setStatus("idle"); setSpeaking(false); setMuted(false);
        },
        onError: () => {
          if (token !== generation.current) return;
          setError("The voice connection was interrupted. Your conversation is preserved below. Review what we heard or reconnect.");
          void stopRef.current();
        },
      });
      if (token !== generation.current) { await connection.endSession(); return; }
      call.current = connection;
      setStatus("connected"); setMuted(false);
    } catch (e) {
      if (token !== generation.current) return;
      setStatus("idle");
      const failure = voiceFailure(e, "The live agent couldn't connect. Check microphone access and try again. Typed help is still available.");
      if (failure.seconds) setRetryAt(Date.now() + failure.seconds * 1000);
      setError(e instanceof Error && e.name === "NotAllowedError"
        ? "Microphone permission was denied. Allow microphone access in your browser, or use typed help."
        : e instanceof Error && /Live audio/.test(e.message) ? `${e.message} Typed help is still available.`
        : failure.message);
    } finally { starting.current = false; }
  };
  const review = async () => {
    if (!auth.isAuthenticated || reviewing.current || extract.isPending || Date.now() < reviewRetryAt) return;
    reviewing.current = true;
    try {
    await stop();
    // Closing the helper stops audio, but must not invalidate form extraction.
    const token = ++reviewGeneration.current;
    const answers = turnsRef.current.map(({ role, content }) => ({ role, content }));
    if (!answers.some(t => t.role === "user")) { setError("No answers were heard yet. Start a conversation first."); return; }
    if (answers.length > 200 || answers.some(t => t.content.length > 4000)) {
      setError("This conversation is too long to review safely. Please enter the remaining answers directly."); return;
    }
    const current = { ...draftRef.current };
    setSnapshot(current); setError(""); setResult(null); setApplied(false); setReviewInterrupted(true);
    try {
      const proposal = await extract.mutateAsync({ data: { turns: answers, context: current } });
      if (token !== reviewGeneration.current) return;
      setResult(proposal);
      setSelected(proposal.changes.map(c => c.field));
    } catch (error) {
      if (token === reviewGeneration.current) {
        const failure = voiceFailure(error, "The form-review agent couldn't prepare suggestions. Your conversation is preserved. Select Review answers to retry.");
        setError(failure.message);
        if (failure.seconds) setReviewRetryAt(Date.now() + failure.seconds * 1000);
      }
    } finally {
      if (token === reviewGeneration.current) setReviewInterrupted(false);
    }
    } finally { reviewing.current = false; }
  };
  const live = status === "connected";
  const working = status === "connecting" || status === "ending" || extract.isPending;
  const blocked = working || !auth.isAuthenticated || retryAt > now;
  const proposals = result?.changes.filter(c => selected.has(c.field)) ?? [];
  const conflict = proposals.some(c => draft[c.field] !== snapshot[c.field]);
  const proposedDraft = { ...draft, ...Object.fromEntries(proposals.map(c => [c.field, c.value])) };
  const invalid = proposals.some(c => localError(c.field, proposedDraft) ||
    (FIELDS[c.field].options && !FIELDS[c.field].options?.includes(c.value)) ||
    c.value.length > (FIELDS[c.field].maxLength ?? 1500));
  const buttonClass = "rounded-lg bg-sidebar-primary text-sidebar-primary-foreground px-4 py-3 font-semibold disabled:opacity-50";
  return <section className="border-b border-sidebar-border pb-4 space-y-3 text-sm" aria-label="Live voice agent">
    <div><p className="font-semibold text-base">Talk with your permit guide</p>
      <p className="text-xs text-sidebar-primary mt-1">Live conversation · Powered by ElevenLabs</p></div>
    <p className="text-xs opacity-75">Speak naturally, ask questions, and interrupt when you need to. A separate form-review agent prepares suggestions after your call. Nothing is filled without your approval.</p>
    <p className="text-xs opacity-75">Conversation and suggestions are saved for this browser tab’s session. Closing the helper stops the microphone, not a review already processing.</p>
    <p className="text-xs opacity-75">Pilot voice access requires login: up to 3 connection attempts and 10 answer reviews per 24 hours. A connection reserves your voice slot for up to 26 minutes, even if disconnected. The form and typed help remain available without login.</p>
    {!auth.isAuthenticated && <button type="button" className={buttonClass} disabled={auth.isLoading} onClick={auth.login}>Log in for voice help</button>}
    {retryAt > now && <p role="status">Try connecting again in {Math.ceil((retryAt - now) / 60000)} minute(s). You can still review saved answers or use typed help.</p>}
    {reviewRetryAt > now && <p role="status">Try answer review again in {Math.ceil((reviewRetryAt - now) / 60000)} minute(s), or enter answers directly.</p>}
    {(turnsStorageFailed || resultStorageFailed || snapshotStorageFailed || selectionStorageFailed || appliedStorageFailed || messageStorageFailed || pendingStorageFailed) && <p role="alert">Session storage is unavailable or full. Keep this page open to avoid losing your conversation.</p>}
    {reviewInterrupted && !extract.isPending && <p role="status">The page was reloaded during review. Your conversation is saved. Select Review answers to prepare suggestions again.</p>}
    <p className="text-xs opacity-65">Use fictional details. Audio and transcripts are processed by ElevenLabs; transcripts also go to the form-review AI. Audio recording is disabled; provider transcript retention is set to one day. Calls are limited to 10 minutes.</p>
    <div className="flex flex-wrap gap-2">
      {!live && <button type="button" data-testid="start-voice" className={buttonClass} disabled={blocked || turns.length >= 200} onClick={() => void start()}>
        {status === "connecting" ? "Connecting…" : turns.length ? "Continue conversation" : "Start conversation"}
      </button>}
      {live && <>
        <button type="button" className="rounded-lg border border-sidebar-border px-3 py-2" onClick={() => { call.current?.setMicMuted(!muted); setMuted(!muted); }}>{muted ? "Unmute microphone" : "Mute microphone"}</button>
        <button type="button" data-testid="end-review-voice" className={buttonClass} onClick={() => void review()}>End & review answers</button>
      </>}
      {!live && turns.some(t => t.role === "user") && <button type="button" className="underline" disabled={working || !auth.isAuthenticated || reviewRetryAt > now} onClick={() => void review()}>{extract.isPending ? "Form-review agent is working…" : "Review answers"}</button>}
      {status === "connecting" && <button type="button" className="underline" onClick={() => void stop()}>Cancel</button>}
    </div>
    <p role="status" className="text-xs">{live ? muted ? "Microphone muted" : speaking ? "Guide is speaking — you can interrupt" : "Listening — tell me about your project" : working ? "Please wait…" : turns.length ? "Call ended. The microphone is off." : "Your microphone stays off until you start."}</p>
    {error && <p role="alert" className="rounded-lg border border-amber-400 p-3">{error}</p>}
    {live && <div className="flex gap-2">
      <input aria-label="Send a message to the live agent" className="min-w-0 flex-1 rounded bg-sidebar-accent p-2" value={message} maxLength={2000} placeholder="Or type an answer to the live guide…" onChange={e => setMessage(e.target.value)} />
      <button type="button" disabled={!message.trim()} className="underline" onClick={() => {
        const text = message.trim(); call.current?.sendUserMessage(text);
        append({ id: `typed:${Date.now()}`, role: "user", content: text }); setMessage("");
      }}>Send</button>
    </div>}
    {turns.length > 0 && <details className="rounded-lg border border-sidebar-border p-3">
      <summary className="cursor-pointer">Conversation transcript ({turns.length} messages)</summary>
      <div className="mt-2 max-h-48 overflow-y-auto space-y-2">{turns.map(t => <p key={t.id}><strong>{t.role === "user" ? "You" : "Guide"}:</strong> {t.content}</p>)}</div>
    </details>}
    {result && <div className="space-y-3 border-t border-sidebar-border pt-3" data-testid="voice-review">
      <p className="font-semibold">Form-review agent’s suggestions</p><p>{result.answer}</p>
      {!applied && result.changes.map((c, i) => {
        const meta = FIELDS[c.field];
        const changeValue = (value: string) => setResult({ ...result, changes: result.changes.map((v, j) => i === j ? { ...v, value } : v) });
        return <div key={c.field} className="rounded-lg bg-sidebar-accent p-3 space-y-1">
          <label className="flex gap-2 items-center"><input type="checkbox" checked={selected.has(c.field)} onChange={e => setSelected(s => e.target.checked ? [...new Set([...s, c.field])] : s.filter(f => f !== c.field))} />{meta.label}</label>
          <span className="block text-xs opacity-70">Currently: {draft[c.field] || "Empty"}</span>
          {meta.options ? <select aria-label={`Proposed ${meta.label}`} value={c.value} onChange={e => changeValue(e.target.value)} className="w-full rounded bg-sidebar p-2">{meta.options.map(o => <option key={o}>{o}</option>)}</select>
            : <input aria-label={`Proposed ${meta.label}`} className="w-full rounded bg-sidebar p-2" type={meta.kind === "date" ? "date" : "text"} value={c.value} maxLength={meta.maxLength ?? 1500} onChange={e => changeValue(e.target.value)} />}
          {selected.has(c.field) && localError(c.field, proposedDraft) && <p className="text-xs text-amber-300">{localError(c.field, proposedDraft)}</p>}
        </div>;
      })}
      {conflict && !applied && <p role="alert">A selected field has changed since this review started. Uncheck it or select Review answers again to protect your newer answer.</p>}
      {!applied && result.changes.length > 0 && <div className="flex flex-wrap gap-3">
        <button type="button" data-testid="confirm-voice-fields" disabled={conflict || invalid || !proposals.length} className={buttonClass} onClick={() => { onApply(proposals); setApplied(true); }}>Confirm & fill selected fields</button>
        <button type="button" className="underline" onClick={() => setResult(null)}>Discard suggestions</button>
      </div>}
      {applied && <p role="status">Confirmed answers added to your draft. The usual form checks still apply. Nothing has been submitted.</p>}
    </div>}
    {!live && !working && turns.length > 0 && <button type="button" className="text-xs underline opacity-70" onClick={() => {
      if (!window.confirm("Clear this conversation and its suggestions? Your form answers will stay.")) return;
      generation.current++; reviewGeneration.current++; turnsRef.current = []; setTurns([]); setResult(null); setError(""); setApplied(false); setSelected([]); setMessage(""); setSnapshot(draftRef.current); setReviewInterrupted(false);
    }}>Clear conversation</button>}
  </section>;
}
