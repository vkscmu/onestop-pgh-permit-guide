import { useEffect, useRef, useState } from "react";
import { PermitNeedLink } from "@/components/permit-need-link";
import { AnimatePresence, motion } from "framer-motion";
import { Send, X } from "lucide-react";
import type { EzGuide } from "@/hooks/use-ez-guide";
import { TRADE_META, type Trade } from "@/lib/ez";
import { cn } from "@/lib/utils";
import { SignedInOnly } from "@/components/sign-in-for-help";

export function EzGuidePanel({ trade, open, onClose, guide, context, seed, onSeedUsed }: {
  trade: Trade; open: boolean; onClose: () => void; guide: EzGuide; context: Record<string, string>; seed: string | null; onSeedUsed: () => void;
}) {
  const [text, setText] = useState("");
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const name = TRADE_META[trade].name;
  useEffect(() => { if (seed && open) { setText(seed); onSeedUsed(); setTimeout(() => inputRef.current?.focus(), 50); } }, [seed, open, onSeedUsed]);
  useEffect(() => { endRef.current?.scrollIntoView({ block: "end" }); }, [guide.turns.length, guide.pending]);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [open, onClose]);
  const send = () => { const t = text; if (!t.trim() || guide.pending) return; setText(""); void guide.ask(t, context); };
  return (
    <AnimatePresence>
      {open && (
        <motion.aside role="dialog" aria-label={`${name} guide`} initial={{ x: 40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 40, opacity: 0 }} transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
          className="no-print fixed inset-x-0 bottom-0 z-50 flex max-h-[85dvh] flex-col rounded-t-2xl border border-sidebar-border bg-sidebar text-sidebar-foreground shadow-2xl sm:inset-x-auto sm:bottom-5 sm:right-5 sm:h-[620px] sm:w-[400px] sm:rounded-2xl" data-testid="panel-ez-guide">
          <header className="flex items-start justify-between gap-3 border-b border-sidebar-border px-5 py-4">
            <div>
              <p className="font-display text-xl">{name} guide</p>
              <p className="text-[12px] text-sidebar-foreground/60">Typed only. Grounded in the captured {name} reference. Advice never changes your answers.</p>
            </div>
            <button type="button" onClick={onClose} className="rounded-full p-1.5 hover:bg-sidebar-accent" aria-label="Close guide" data-testid="button-ez-close-guide"><X className="h-4 w-4" /></button>
          </header>
          <PermitNeedLink />
          <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4 text-[14px]" aria-live="polite">
            {!guide.turns.length && !guide.pending && <p className="text-sidebar-foreground/70">Ask what a field means, which scope fits your work, or why Finish is locked. Use "Ask about this" next to a field to start with context.</p>}
            {guide.turns.map((t, i) => (
              <div key={i} className={cn("max-w-[88%] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2.5", t.role === "user" ? "ml-auto bg-sidebar-primary text-sidebar-primary-foreground" : "bg-sidebar-accent")} data-testid={`ez-guide-turn-${i}`}>{t.content}</div>
            ))}
            {guide.pending && <div role="status" aria-label="Guide is answering" className="w-24 rounded-2xl bg-sidebar-accent px-3.5 py-3"><div className="h-2 animate-pulse rounded bg-sidebar-foreground/30" /></div>}
            {guide.error && <div role="alert" className="rounded-xl border border-sidebar-primary/50 p-3 text-[13px]">{guide.error}
              {guide.failedMessage && <p className="mt-1 italic opacity-80">"{guide.failedMessage}"</p>}
              {guide.retry && <button type="button" onClick={() => void guide.retry?.()} className="mt-2 block font-semibold text-sidebar-primary underline" data-testid="button-ez-guide-retry">Retry</button>}</div>}
            <div ref={endRef} />
          </div>
          <SignedInOnly>
          <div className="border-t border-sidebar-border p-3">
            <div className="flex items-end gap-2">
              <textarea ref={inputRef} rows={2} value={text} maxLength={2000} onChange={e => setText(e.target.value)} aria-label={`Ask the ${name} guide`}
                onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
                className="flex-1 resize-none rounded-xl border border-sidebar-border bg-sidebar-accent px-3 py-2 text-[14px] text-sidebar-foreground outline-none placeholder:text-sidebar-foreground/40 focus:border-sidebar-primary" placeholder="Type a question" data-testid="input-ez-guide" />
              <button type="button" onClick={send} disabled={!text.trim() || guide.pending} className="rounded-full bg-sidebar-primary p-3 text-sidebar-primary-foreground disabled:opacity-40" aria-label="Send" data-testid="button-ez-guide-send"><Send className="h-4 w-4" /></button>
            </div>
            <div className="mt-2 flex justify-between text-[11px] text-sidebar-foreground/50">
              <span>Chat stays in this browser tab. No voice on this page.</span>
              {guide.turns.length > 0 && <button type="button" onClick={guide.clear} className="underline hover:text-sidebar-foreground" data-testid="button-ez-guide-clear">Clear chat</button>}
            </div>
          </div>
          </SignedInOnly>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
