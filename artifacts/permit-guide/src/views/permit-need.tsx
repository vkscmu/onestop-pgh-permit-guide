import { type ReactNode, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowUp, RotateCcw, Sparkles, ExternalLink } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { SignedInOnly } from "@/components/sign-in-for-help";
import { SessionScope } from "@/lib/use-session-state";
import { usePermitNeed } from "@/hooks/use-permit-need";
import { useTriageVoice } from "@/hooks/use-triage-voice";
import { Transcript } from "@/components/permit-need/transcript";
import { AdviceCard } from "@/components/permit-need/advice-card";
import { VoicePanel } from "@/components/permit-need/voice-panel";
import { PermitNeedLink } from "@/components/permit-need-link";
import { PORTAL_URL } from "@/lib/intake";
import { HANDOFF_KEY, isTurns, MAX_CHARS, MAX_TURNS, type NeedTurn } from "@/lib/permit-need";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export default function PermitNeedPage() {
  const auth = useAuth();
  if (auth.isLoading) return <Shell><div className="space-y-3 py-10" role="status" aria-label="Loading"><div className="h-6 w-1/2 animate-pulse rounded bg-muted" /><div className="h-24 animate-pulse rounded-2xl bg-muted" /></div></Shell>;
  const scope = auth.user?.id ? `user.${auth.user.id}` : "guest";
  // Remount per identity so one resident never sees another's conversation.
  return <SessionScope.Provider value={scope}><Guide key={scope} userId={auth.user?.id ?? null} login={auth.login} /></SessionScope.Provider>;
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="paper-grain relative min-h-[100dvh]">
      <header className="relative z-10 bg-accent text-accent-foreground">
        <div className="bg-sidebar text-sidebar-foreground">
          <p className="mx-auto max-w-6xl px-5 py-1.5 text-center text-[12px] font-semibold tracking-wide">Practice guidance only · Not a City of Pittsburgh determination · Nothing is filed</p>
        </div>
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 pt-5">
          <Link href="/" className="inline-flex items-center gap-1.5 text-[13px] font-semibold underline-offset-4 hover:underline" data-testid="link-need-home"><ArrowLeft className="h-4 w-4" aria-hidden />OneStop<span className="-ml-1.5 text-primary">PGH</span> simulators</Link>
          <a href={PORTAL_URL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full border border-accent-foreground/30 px-3 py-1.5 text-[13px] hover:bg-accent-foreground/10" data-testid="link-need-portal">Official City portal<ExternalLink className="h-3 w-3" aria-hidden /></a>
        </div>
        <div className="mx-auto max-w-6xl px-5 pb-14 pt-8 md:pb-16">
          <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-accent-foreground/70">Before you pick a form</p>
          <h1 className="font-display mt-2 max-w-3xl text-[44px] leading-[0.98] md:text-[76px]">Do I need<br />a permit?</h1>
          <p className="mt-4 max-w-xl text-[15.5px] leading-relaxed text-accent-foreground/80">Tell us what you are planning, typed or out loud. We will help you figure out which practice form fits, or whether to check with the City first. Take your time.</p>
          <a href="#permit-need-voice" className="mt-4 inline-flex rounded-full border border-accent-foreground/40 px-4 py-2 text-[14px] font-semibold underline-offset-4 hover:underline lg:hidden">Prefer to speak? Go to voice help</a>
        </div>
      </header>
      <main className="relative z-10 mx-auto -mt-6 max-w-6xl px-5 pb-20">{children}</main>
    </div>
  );
}

type Handoff = { turns: NeedTurn[]; draft: string; at: number };

function Guide({ userId, login }: { userId: string | null; login: () => void }) {
  const need = usePermitNeed();
  const voice = useTriageVoice({ turnsRef: need.turnsRef, upsert: need.upsert });
  const [confirmReset, setConfirmReset] = useState(false);
  const [handoffNote, setHandoffNote] = useState("");
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const importRef = useRef(need.import);
  importRef.current = need.import;

  // One-shot guest -> signed-in handoff. Only adopted into an empty conversation, then removed.
  useEffect(() => {
    if (!userId) return;
    let raw: string | null = null;
    try { raw = sessionStorage.getItem(HANDOFF_KEY); sessionStorage.removeItem(HANDOFF_KEY); } catch { return; }
    if (!raw) return;
    try {
      const h = JSON.parse(raw) as Handoff;
      if (!Number.isFinite(h.at) || h.at > Date.now() || Date.now() - h.at > 30 * 60_000 || !isTurns(h.turns) || typeof h.draft !== "string") return;
      if (need.turnsRef.current.length) { setHandoffNote("You already had a conversation while signed in, so it was kept. Your guest notes were not merged."); return; }
      importRef.current(h.turns, h.draft.slice(0, MAX_CHARS));
      setHandoffNote("Signed in. Your conversation came with you. Start talking whenever you are ready.");
    } catch { /* ignore malformed marker */ }
  }, [userId, need.turnsRef]);

  const signIn = () => {
    try {
      const h: Handoff = { turns: need.turns, draft: need.draft, at: Date.now() };
      sessionStorage.setItem(HANDOFF_KEY, JSON.stringify(h));
    } catch { /* sign in anyway; conversation stays in the guest tab session */ }
    login();
  };

  const voiceBusy = voice.active;
  const canSend = !!need.draft.trim() && !need.busy && !voiceBusy && !need.atLimit && need.retrySeconds === 0;
  const hasUser = need.turns.some(t => t.role === "user");
  const showNextSteps = hasUser && !need.advice && !need.busy && !voiceBusy;

  const doReset = async () => {
    await voice.stop();
    need.reset(); voice.setError(""); setHandoffNote("");
    try { sessionStorage.removeItem(HANDOFF_KEY); } catch { /* no pending handoff can be read either */ }
    setConfirmReset(false);
    inputRef.current?.focus();
  };

  return (
    <Shell>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(320px,1fr)]">
        <section aria-label="Typed conversation" className="flex min-h-[420px] flex-col rounded-2xl border border-card-border bg-background/95 shadow-[0_1px_0_hsl(36_20%_84%),0_30px_60px_-40px_hsl(218_52%_16%/.45)]">
          <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-3">
            <p className="font-mono text-[10.5px] uppercase tracking-[0.18em] text-muted-foreground" data-testid="text-turn-count">
              {need.turns.length ? `${need.turns.length} of ${MAX_TURNS} messages` : "New conversation"}
            </p>
            {need.turns.length > 0 && <button type="button" onClick={() => setConfirmReset(true)} data-testid="button-start-over"
              className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12.5px] text-muted-foreground hover:bg-muted hover:text-foreground">
              <RotateCcw className="h-3.5 w-3.5" aria-hidden />Start over
            </button>}
          </div>

          <div className="flex-1 overflow-y-auto px-5 py-5 lg:max-h-[60dvh]">
            <Transcript turns={need.turns} busy={need.busy} onStarter={s => { need.setDraft(s); inputRef.current?.focus(); }} />
          </div>

          <div className="space-y-2 px-5" aria-live="polite">
            {handoffNote && <p role="status" className="rounded-xl bg-secondary p-3 text-[13px] text-secondary-foreground" data-testid="status-handoff">{handoffNote}</p>}
            {need.storageFailed && <p role="alert" className="rounded-xl border border-destructive/40 p-3 text-[13px] text-destructive" data-testid="text-storage-failed">This browser is not letting us save the conversation. Keep this tab open; a reload would lose it.</p>}
            {need.interrupted && <p role="status" className="rounded-xl bg-muted p-3 text-[13px]" data-testid="status-interrupted">The page reloaded while the guide was thinking. Your messages are saved; select Get my next steps to ask again.</p>}
            {need.error && <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-destructive/40 bg-destructive/5 p-3 text-[13px] text-destructive" data-testid="text-need-error">
              <span>{need.error}</span>
              {need.unanswered && !voiceBusy && <button type="button" onClick={() => void need.review()} disabled={need.retrySeconds > 0} data-testid="button-retry"
                className="rounded-lg bg-destructive px-3 py-1.5 font-semibold text-destructive-foreground disabled:opacity-50">
                {need.retrySeconds > 0 ? `Try again in ${need.retrySeconds}s` : "Try again"}
              </button>}
            </div>}
            {showNextSteps && !need.error && <button type="button" onClick={() => void need.review()} disabled={need.retrySeconds > 0} data-testid="button-next-steps"
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl border-2 border-accent bg-secondary px-4 py-2.5 text-[14px] font-semibold text-secondary-foreground transition-transform active:scale-[.99] disabled:opacity-50">
              <Sparkles className="h-4 w-4" aria-hidden />{need.retrySeconds > 0 ? `Get my next steps in ${need.retrySeconds}s` : "Get my next steps"}
            </button>}
            {need.atLimit && <p role="status" className="text-[12.5px] text-muted-foreground" data-testid="status-turn-limit">This conversation reached {MAX_TURNS} messages. Start over with a short summary so nothing earlier gets dropped.</p>}
          </div>

          <SignedInOnly tone="page">
          <form className="m-3 mt-3 rounded-2xl border border-input bg-card p-2 focus-within:ring-2 focus-within:ring-ring" onSubmit={e => { e.preventDefault(); if (canSend) void need.send(); }}>
            <label htmlFor="need-input" className="sr-only">Describe your planned work</label>
            <textarea id="need-input" ref={inputRef} rows={3} maxLength={MAX_CHARS} value={need.draft} data-testid="input-need"
              disabled={voiceBusy} placeholder={voiceBusy ? "Voice call in progress. End the call to type." : need.turns.length ? "Add a detail or ask a follow-up" : "Example: I want to replace the rotted steps on my front porch"}
              onChange={e => need.setDraft(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if (canSend) void need.send(); } }}
              className="block w-full resize-none bg-transparent px-2 py-1.5 text-[15px] leading-relaxed placeholder:text-muted-foreground/70 focus:outline-none disabled:opacity-60" />
            <div className="flex items-center justify-between gap-2 px-1">
              <span className="font-mono text-[10.5px] text-muted-foreground">{need.draft.length > MAX_CHARS - 300 ? `${need.draft.length}/${MAX_CHARS}` : "Enter to send · Shift+Enter for a new line"}</span>
              <button type="submit" disabled={!canSend} aria-label="Send" data-testid="button-send"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-primary text-primary-foreground transition-transform hover:-translate-y-0.5 active:scale-95 disabled:translate-y-0 disabled:opacity-40">
                <ArrowUp className="h-4 w-4" aria-hidden />
              </button>
            </div>
          </form>
          </SignedInOnly>
        </section>

        <aside className="space-y-5 lg:sticky lg:top-6 lg:self-start">
          {need.advice ? <AdviceCard advice={need.advice} count={need.turns.length} />
            : <div className="rounded-2xl border-2 border-dashed border-border p-5 text-[13.5px] text-muted-foreground" data-testid="state-no-advice">
              <p className="font-semibold text-foreground">Your next steps appear here</p>
              <p className="mt-1">{hasUser ? "New details were added, so earlier suggestions were cleared. Get my next steps refreshes them for this conversation." : "After you describe the work, the guide suggests which practice simulator fits, if any."}</p>
            </div>}
          <VoicePanel voice={voice} signedIn={!!userId} authLoading={false} onSignIn={signIn} typedBusy={need.busy} atLimit={need.turns.length >= MAX_TURNS} />
          <div className="overflow-hidden rounded-2xl bg-sidebar"><PermitNeedLink /></div>
        </aside>
      </div>

      <AlertDialog open={confirmReset} onOpenChange={setConfirmReset}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display text-[22px]">Start a new conversation?</AlertDialogTitle>
            <AlertDialogDescription>This clears the messages and suggestions on this page and ends any voice call. Saved practice applications in the simulators are not touched.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="button-reset-cancel">Keep talking</AlertDialogCancel>
            <AlertDialogAction onClick={() => void doReset()} data-testid="button-reset-confirm">Clear this conversation</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Shell>
  );
}
