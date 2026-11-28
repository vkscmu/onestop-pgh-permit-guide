import { LogIn, Mic, MicOff, PhoneOff, Loader2 } from "lucide-react";
import type { TriageVoice } from "@/hooks/use-triage-voice";
import { cn } from "@/lib/utils";

type Props = {
  voice: TriageVoice; signedIn: boolean; authLoading: boolean; onSignIn: () => void; typedBusy: boolean; atLimit: boolean;
};

const fmt = (s: number) => s >= 60 ? `${Math.ceil(s / 60)} min` : `${s} s`;

export function VoicePanel({ voice, signedIn, authLoading, onSignIn, typedBusy, atLimit }: Props) {
  const { status, speaking, muted } = voice;
  const live = status === "connected";
  const label = status === "probing" ? "Checking your microphone" : status === "connecting" ? "Connecting to the guide"
    : status === "ending" ? "Ending the call" : live ? muted ? "Microphone muted" : speaking ? "Guide is speaking. You can interrupt." : "Listening"
    : "Microphone off";

  return (
    <section id="permit-need-voice" tabIndex={-1} aria-labelledby="voice-title" className="scroll-mt-5 rounded-2xl bg-sidebar p-5 text-sidebar-foreground" data-testid="panel-voice">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="voice-title" className="font-display text-[21px] leading-tight">Rather talk it through?</h2>
          <p className="mt-1 text-[12.5px] text-sidebar-foreground/70">A live voice guide. Same conversation, same advice rules.</p>
        </div>
        <span aria-hidden className={cn("relative mt-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-full",
          live ? "bg-sidebar-primary text-sidebar-primary-foreground" : "bg-sidebar-accent text-sidebar-foreground/60")}>
          {live && !muted && <span className={cn("absolute inset-0 rounded-full bg-sidebar-primary/50", speaking ? "animate-pulse" : "animate-ping [animation-duration:2s]")} />}
          {live && muted ? <MicOff className="relative h-4 w-4" /> : <Mic className="relative h-4 w-4" />}
        </span>
      </div>

      <p role="status" aria-live="polite" className="mt-4 flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.16em] text-sidebar-primary" data-testid="status-voice">
        {(status === "probing" || status === "connecting" || status === "ending") && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />}
        {label}
      </p>

      {!signedIn ? <div className="mt-4 space-y-3" data-testid="state-voice-signin">
        <p className="text-[13px] leading-relaxed text-sidebar-foreground/80">Voice calls are limited in this pilot, so they need a sign-in. Typing works without one, and what you have typed comes with you.</p>
        <button type="button" onClick={onSignIn} disabled={authLoading} data-testid="button-voice-signin"
          className="inline-flex items-center gap-2 rounded-xl bg-sidebar-primary px-4 py-2.5 text-[14px] font-semibold text-sidebar-primary-foreground transition-transform active:scale-[.98] disabled:opacity-50">
          <LogIn className="h-4 w-4" aria-hidden />{authLoading ? "Checking sign-in" : "Sign in to talk"}
        </button>
      </div> : <div className="mt-4 flex flex-wrap gap-2">
        {!live && <button type="button" data-testid="button-voice-start" onClick={() => void voice.start()}
          disabled={voice.active || typedBusy || voice.retrySeconds > 0 || atLimit}
          className="inline-flex items-center gap-2 rounded-xl bg-sidebar-primary px-4 py-2.5 text-[14px] font-semibold text-sidebar-primary-foreground transition-transform active:scale-[.98] disabled:opacity-50">
          <Mic className="h-4 w-4" aria-hidden />{status === "idle" ? "Start talking" : "Starting"}
        </button>}
        {(status === "probing" || status === "connecting") && <button type="button" onClick={() => void voice.stop()} data-testid="button-voice-cancel"
          className="rounded-xl border border-sidebar-border px-3 py-2 text-[13px]">Cancel</button>}
        {live && <>
          <button type="button" onClick={voice.toggleMute} aria-pressed={muted} data-testid="button-voice-mute"
            className="inline-flex items-center gap-2 rounded-xl border border-sidebar-border px-3 py-2 text-[13px] hover:bg-sidebar-accent">
            {muted ? <Mic className="h-4 w-4" aria-hidden /> : <MicOff className="h-4 w-4" aria-hidden />}{muted ? "Unmute" : "Mute"}
          </button>
          <button type="button" onClick={() => void voice.stop()} data-testid="button-voice-stop"
            className="inline-flex items-center gap-2 rounded-xl bg-destructive px-3 py-2 text-[13px] font-semibold text-destructive-foreground">
            <PhoneOff className="h-4 w-4" aria-hidden />End call
          </button>
        </>}
      </div>}

      {voice.retrySeconds > 0 && <p role="status" className="mt-3 text-[12.5px] text-sidebar-foreground/80" data-testid="status-voice-retry">Voice can reconnect in {fmt(voice.retrySeconds)}. Typing still works now.</p>}
      {atLimit && signedIn && !live && <p className="mt-3 text-[12.5px] text-sidebar-foreground/80">This conversation is full. Start over to talk again.</p>}
      {voice.error && <p role="alert" className="mt-3 rounded-xl border border-sidebar-primary/60 p-3 text-[13px]" data-testid="text-voice-error">{voice.error}</p>}
      {live && <p className="mt-3 text-[12px] text-sidebar-foreground/65">Typed messages pause while a call is live. When you are done, end the call and choose Get my next steps.</p>}
      <p className="mt-4 border-t border-sidebar-border pt-3 text-[11.5px] leading-relaxed text-sidebar-foreground/55">
        Audio and transcripts are processed by ElevenLabs. Audio recording is off. The transcript stays in this browser tab only.
      </p>
    </section>
  );
}
