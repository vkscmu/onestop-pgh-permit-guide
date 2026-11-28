import { useCallback, useEffect, useRef, useState } from "react";
import { Conversation, type VoiceConversation } from "@elevenlabs/react";
import { useStartTriageVoiceSession } from "@workspace/api-client-react";
import { checkVoiceAudioSupport } from "@/lib/voice-audio-support";
import { apiFailure, toApiTurns, type NeedTurn } from "@/lib/permit-need";

export type VoiceStatus = "idle" | "probing" | "connecting" | "connected" | "ending";

type Opts = { turnsRef: { current: NeedTurn[] }; upsert: (t: NeedTurn) => void };

export function useTriageVoice({ turnsRef, upsert }: Opts) {
  const session = useStartTriageVoiceSession({ mutation: { retry: false }, request: { headers: { "Content-Type": "application/json" }, credentials: "include" } });
  const [status, setStatus] = useState<VoiceStatus>("idle");
  const [speaking, setSpeaking] = useState(false);
  const [muted, setMuted] = useState(false);
  const [error, setError] = useState("");
  const [retryAt, setRetryAt] = useState(0);
  const [now, setNow] = useState(Date.now());
  const call = useRef<VoiceConversation | null>(null);
  const gen = useRef(0);
  const starting = useRef(false);
  const upsertRef = useRef(upsert);
  upsertRef.current = upsert;

  useEffect(() => {
    if (!retryAt) return;
    const t = window.setInterval(() => { setNow(Date.now()); if (Date.now() >= retryAt) setRetryAt(0); }, 1000);
    return () => window.clearInterval(t);
  }, [retryAt]);

  const stop = useCallback(async () => {
    gen.current++; // invalidates pending connections and late callbacks
    const cur = call.current;
    call.current = null;
    setStatus("ending");
    try { await cur?.endSession(); } catch { /* already closed */ } finally { setStatus("idle"); setSpeaking(false); setMuted(false); }
  }, []);

  useEffect(() => () => { gen.current++; const c = call.current; call.current = null; void c?.endSession().catch(() => {}); }, []);

  const start = useCallback(async () => {
    if (starting.current || call.current || Date.now() < retryAt) return;
    starting.current = true;
    const token = ++gen.current;
    setError(""); setStatus("probing");
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("Microphone access is unavailable in this browser. Typing still works.");
      await checkVoiceAudioSupport();
      if (token !== gen.current) return;
      // Ask for the microphone before spending a paid session; release the probe, the SDK owns the live mic.
      const probe = await navigator.mediaDevices.getUserMedia({ audio: true });
      probe.getTracks().forEach(t => t.stop());
      if (token !== gen.current) return;
      setStatus("connecting");
      const { signedUrl } = await session.mutateAsync();
      if (token !== gen.current) return;
      const prefix = `voice:${token}:${Date.now()}`;
      const connection = await Conversation.startSession({
        signedUrl, connectionType: "websocket", textOnly: false,
        dynamicVariables: { triage_context: JSON.stringify({ previousConversation: toApiTurns(turnsRef.current) }) },
        onMessage: e => {
          if (token !== gen.current || !e.message.trim()) return;
          const role = e.role === "user" ? "user" : "assistant";
          upsertRef.current({ id: `${prefix}:${role}:${e.event_id}`, role, content: e.message, source: "voice" });
        },
        onAgentResponseCorrection: e => {
          if (token !== gen.current) return;
          upsertRef.current({ id: `${prefix}:assistant:${e.event_id}`, role: "assistant", content: e.corrected_agent_response, source: "voice" });
        },
        onModeChange: ({ mode }) => { if (token === gen.current) setSpeaking(mode === "speaking"); },
        onDisconnect: () => {
          if (token !== gen.current) return;
          call.current = null; setStatus("idle"); setSpeaking(false); setMuted(false);
        },
        onError: () => {
          if (token !== gen.current) return;
          setError("The voice connection dropped. Everything heard so far is kept below. Reconnect, type, or get your next steps.");
          void stop();
        },
      });
      if (token !== gen.current) { await connection.endSession().catch(() => {}); return; }
      call.current = connection;
      setStatus("connected"); setMuted(false);
    } catch (e) {
      if (token !== gen.current) return;
      setStatus("idle");
      const f = apiFailure(e, "The live guide could not connect. Check your microphone and try again, or keep typing.");
      if (f.seconds) { setRetryAt(Date.now() + f.seconds * 1000); setNow(Date.now()); }
      const name = e instanceof Error ? e.name : "";
      setError(name === "NotAllowedError" || name === "SecurityError"
        ? "Microphone permission was blocked. Allow it in your browser's address bar settings, then try again. Typing works without it."
        : name === "NotFoundError" ? "No microphone was found. Plug one in or keep typing."
        : e instanceof Error && /Live audio|Microphone access/.test(e.message) ? e.message
        : f.message);
    } finally { starting.current = false; }
  }, [retryAt, session, stop, turnsRef]);

  const toggleMute = useCallback(() => {
    if (!call.current) return;
    const next = !muted;
    call.current.setMicMuted(next);
    setMuted(next);
  }, [muted]);

  return {
    status, speaking, muted, error, setError, start, stop, toggleMute,
    active: status !== "idle",
    retrySeconds: retryAt > now ? Math.ceil((retryAt - now) / 1000) : 0,
  };
}
export type TriageVoice = ReturnType<typeof useTriageVoice>;
