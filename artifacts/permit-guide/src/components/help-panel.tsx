import { useEffect, useRef, useState } from "react";
import { PermitNeedLink } from "@/components/permit-need-link";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUp, Loader2, MessageCircleQuestion, RotateCw, X } from "lucide-react";
import { useAskGuide } from "@workspace/api-client-react";
import { FIELDS, type Draft, type FieldKey } from "@/lib/intake";
import { VoiceHelper } from "./voice-helper";
import { useSessionState } from "@/lib/use-session-state";
import { SignedInOnly } from "@/components/sign-in-for-help";

type Turn = { role: "user" | "assistant"; content: string };

const STARTERS = [
  "Which permit type fits my project?",
  "What if the address lookup fails?",
  "Do I need a contractor?",
  "How should I describe a sidewalk closure?",
];

interface Props { open: boolean; onClose: () => void; draft: Draft; field: FieldKey | null; stepTitle: string; seed: string | null; onSeedUsed: () => void; onApply: (changes: {field:FieldKey;value:string}[])=>void }

export function HelpPanel({ open, onClose, draft, field, stepTitle, seed, onSeedUsed, onApply }: Props) {
  const ask = useAskGuide();
  const [turns, setTurns, turnsStorageFailed] = useSessionState<Turn[]>("permit.chat.turns.v1", []);
  const [text, setText, textStorageFailed] = useSessionState("permit.chat.text.v1", "");
  const [failed, setFailed, failedStorageFailed] = useSessionState<string | null>("permit.chat.pending.v1", null);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const currentDraft = useRef(draft);
  currentDraft.current = draft;
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    inputRef.current?.focus();
    return () => previous?.focus();
  }, [open]);

  const send = async (msg: string, retry = false) => {
    const message = msg.trim().slice(0, 2000);
    const snapshot = JSON.stringify(draft);
    if (!message || ask.isPending) return;
    const history = (retry ? turns.slice(0, -1) : turns).slice(-12).map((t) => ({ role: t.role, content: t.content.slice(0, 4000) }));
    const context: Record<string, string> = { currentStep: stepTitle };
    if (field) context.currentField = FIELDS[field].label;
    for (const [k, v] of Object.entries(draft)) if (v) context[k] = v.slice(0, 1000);
    setFailed(message);
    setText("");
    if (!retry) setTurns((t) => [...t, { role: "user", content: message }]);
    try {
      const res = await ask.mutateAsync({ data: { message, context, history } });
      setTurns((t) => [...t, { role: "assistant", content: JSON.stringify(currentDraft.current) === snapshot ? res.answer : "Your draft changed while I was answering. Please ask again so I can use the updated answers." }]);
      setFailed(null);
    } catch {
      setFailed(message);
    }
  };
  const sendRef = useRef(send);
  sendRef.current = send;

  useEffect(() => {
    if (open && seed) { onSeedUsedRef.current(); void sendRef.current(seed); }
  }, [open, seed]);
  const onSeedUsedRef = useRef(onSeedUsed);
  onSeedUsedRef.current = onSeedUsed;

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [turns, ask.isPending]);

  return (
    <AnimatePresence>
      {(
        <motion.aside
          initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 24 }} transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
          className="no-print fixed inset-x-2 bottom-2 z-50 flex max-h-[80dvh] flex-col overflow-hidden rounded-2xl border border-sidebar-border bg-sidebar text-sidebar-foreground shadow-[0_24px_60px_-20px_hsl(218_58%_10%/.6)] md:inset-x-auto md:bottom-6 md:right-6 md:w-[400px] md:max-h-[640px]"
          data-testid="panel-help" aria-label="Permit help guide" onKeyDown={(e) => { if (e.key === "Escape") onClose(); }}
          style={{ display: open ? undefined : "none" }}
        >
          <header className="flex items-start gap-3 border-b border-sidebar-border px-5 py-4">
            <div className="mt-0.5 flex h-8 w-8 items-center justify-center rounded-full bg-sidebar-primary text-sidebar-primary-foreground"><MessageCircleQuestion className="h-4 w-4" /></div>
            <div className="flex-1">
              <p className="font-display text-lg leading-tight">Permit helper</p>
              <p className="text-[12px] text-sidebar-foreground/60" data-testid="text-help-context">
                Looking at: {stepTitle}{field ? ` · ${FIELDS[field].label}` : ""}
              </p>
            </div>
            <button onClick={onClose} className="rounded-full p-1.5 hover:bg-sidebar-accent" aria-label="Close help" data-testid="button-close-help"><X className="h-4 w-4" /></button>
          </header>
          <PermitNeedLink />

          <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4 text-[14px] leading-relaxed">
            {(turnsStorageFailed || textStorageFailed || failedStorageFailed) && <p role="alert">Chat could not be saved in this tab’s session. Keep this page open to avoid losing it.</p>}
            <VoiceHelper draft={draft} field={field} active={open} onApply={onApply}/>
            {turns.length === 0 && !ask.isPending && (
              <div>
                <p className="text-sidebar-foreground/80">Ask anything about this request. I know the step you're on and what you've typed so far. I can explain the 2020 guide, but I can't speak for the City or check official records.</p>
                <div className="mt-4 flex flex-col gap-2">
                  {STARTERS.map((q) => (
                    <button key={q} onClick={() => send(q)} className="rounded-xl border border-sidebar-border px-3.5 py-2.5 text-left text-[13px] transition-colors hover:border-sidebar-primary hover:text-sidebar-primary" data-testid={`button-starter-${q.slice(0, 12)}`}>{q}</button>
                  ))}
                </div>
              </div>
            )}
            {turns.map((t, i) => (
              <div key={i} className={t.role === "user" ? "ml-8 rounded-2xl rounded-br-sm bg-sidebar-primary px-3.5 py-2.5 text-sidebar-primary-foreground" : "mr-6 whitespace-pre-wrap rounded-2xl rounded-bl-sm bg-sidebar-accent px-3.5 py-2.5"} data-testid={`chat-${t.role}-${i}`}>{t.content}</div>
            ))}
            {ask.isPending && (
              <div className="mr-6 flex items-center gap-2 rounded-2xl bg-sidebar-accent px-3.5 py-2.5 text-sidebar-foreground/70"><Loader2 className="h-3.5 w-3.5 animate-spin" />Thinking it through…</div>
            )}
            {failed && !ask.isPending && (
              <div className="rounded-xl border border-[hsl(6_62%_60%/.5)] bg-[hsl(6_62%_46%/.15)] px-3.5 py-3 text-[13px]" data-testid="status-help-error">
                The helper didn't answer that time. Your question is safe.
                <button onClick={() => send(failed, true)} className="ml-2 inline-flex items-center gap-1 font-semibold text-sidebar-primary underline" data-testid="button-help-retry"><RotateCw className="h-3 w-3" />Retry</button>
              </div>
            )}
            <div ref={endRef} />
          </div>

          <SignedInOnly>
          <form onSubmit={(e) => { e.preventDefault(); void send(text); }} className="flex items-end gap-2 border-t border-sidebar-border p-3">
            <textarea
              ref={inputRef} aria-label="Question for permit helper" value={text} maxLength={2000} rows={1} onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(text); } }}
              placeholder="Type a question…" className="max-h-28 flex-1 resize-none rounded-xl bg-sidebar-accent px-3.5 py-2.5 text-[14px] text-sidebar-foreground placeholder:text-sidebar-foreground/40 outline-none focus:ring-2 focus:ring-sidebar-primary/60" data-testid="input-help"
            />
            <button type="submit" disabled={!text.trim() || ask.isPending} className="flex h-10 w-10 items-center justify-center rounded-xl bg-sidebar-primary text-sidebar-primary-foreground disabled:opacity-40" aria-label="Send" data-testid="button-help-send"><ArrowUp className="h-4 w-4" /></button>
          </form>
          </SignedInOnly>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
