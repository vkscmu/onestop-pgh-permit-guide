import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Loader2, RotateCcw, Send, X } from "lucide-react";
import type { WorkflowField } from "@workspace/permit-workflows";
import type { WorkflowGuide } from "@/hooks/use-workflow-guide";
import { cn } from "@/lib/utils";
import { SignedInOnly } from "@/components/sign-in-for-help";

/** Typed field-aware guide. Explains only; it never fills or changes answers. */
export function WorkflowGuidePanel({ title, open, onClose, guide, focus, onClearFocus, onAsk }: {
  title: string; open: boolean; onClose: () => void; guide: WorkflowGuide; focus: WorkflowField | null;
  onClearFocus: () => void; onAsk: (message: string, field?: string) => void;
}) {
  const [text, setText] = useState("");
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => { if (open) setTimeout(() => inputRef.current?.focus(), 60); }, [open, focus]);
  useEffect(() => { endRef.current?.scrollIntoView({ block: "end" }); }, [guide.turns.length, guide.pending]);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [open, onClose]);
  const send = () => {
    const t = text.trim() || (focus ? `What does "${focus.label}" mean, and how should I answer it?` : "");
    if (!t || guide.pending) return;
    setText(""); onAsk(t, focus?.id);
  };
  return <AnimatePresence>
    {open && <motion.aside role="dialog" aria-label={`${title} guide`} initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 30, opacity: 0 }} transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      className="no-print fixed inset-x-0 bottom-0 z-50 flex max-h-[85dvh] flex-col rounded-t-2xl border border-sidebar-border bg-sidebar text-sidebar-foreground shadow-2xl sm:inset-x-auto sm:bottom-5 sm:right-5 sm:h-[620px] sm:w-[410px] sm:rounded-2xl" data-testid="panel-workflow-guide">
      <header className="flex items-start justify-between gap-3 border-b border-sidebar-border px-5 py-4">
        <div>
          <p className="font-display text-lg leading-tight">{title} guide</p>
          <p className="mt-0.5 text-[12px] text-sidebar-foreground/65">Explains questions. Never fills answers, files anything or verifies records.</p>
        </div>
        <button type="button" onClick={onClose} className="rounded-full p-1.5 hover:bg-sidebar-accent" aria-label="Close guide" data-testid="button-close-guide"><X className="h-4 w-4" /></button>
      </header>
      <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4 text-[14px]" aria-live="polite">
        {guide.turns.length === 0 && !guide.pending && <p className="text-sidebar-foreground/70">Ask about any field. Use the Ask button beside a question to focus the guide on that exact field.</p>}
        {guide.turns.map((t, i) => <div key={i} className={cn("max-w-[90%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5", t.role === "user" ? "ml-auto bg-sidebar-primary text-sidebar-primary-foreground" : "bg-sidebar-accent")} data-testid={`guide-turn-${i}`}>{t.content}</div>)}
        {guide.pending && <div className="ml-auto max-w-[90%] rounded-2xl bg-sidebar-primary/70 px-3.5 py-2.5 text-sidebar-primary-foreground">{guide.pending.message}</div>}
        {guide.pending && <p role="status" className="flex items-center gap-2 text-[13px] text-sidebar-foreground/70"><Loader2 className="h-3.5 w-3.5 animate-spin" />Thinking…
          <button type="button" onClick={guide.cancel} className="underline" data-testid="button-cancel-guide">Cancel</button></p>}
        {guide.failed && !guide.pending && <div role="alert" className="rounded-xl border border-sidebar-primary/50 p-3 text-[13px]" data-testid="guide-failed">
          <p>{guide.error || "Your last question was interrupted and has not been answered."}</p>
          <p className="mt-1 italic text-sidebar-foreground/70">“{guide.failed.message.slice(0, 140)}”</p>
          <button type="button" onClick={() => onAsk(guide.failed!.message, guide.failed!.field)} className="mt-2 inline-flex items-center gap-1 font-semibold text-sidebar-primary underline" data-testid="button-retry-guide"><RotateCcw className="h-3.5 w-3.5" />Retry question</button>
        </div>}
        {guide.storageFailed && <p className="text-[12px] text-sidebar-primary">This tab cannot keep the conversation if you leave the page.</p>}
        <div ref={endRef} />
      </div>
      <SignedInOnly><footer className="border-t border-sidebar-border p-3">
        {focus && <p className="mb-2 flex items-center justify-between gap-2 rounded-lg bg-sidebar-accent px-3 py-1.5 text-[12px]" data-testid="text-guide-focus">
          <span className="truncate">About: {focus.label}</span><button type="button" onClick={onClearFocus} className="underline">Clear</button></p>}
        <div className="flex items-end gap-2">
          <textarea ref={inputRef} rows={2} value={text} maxLength={2000} onChange={e => setText(e.target.value)} placeholder={focus ? "Ask about this field, or press send" : "Type your question"}
            onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
            className="min-h-[44px] flex-1 resize-none rounded-xl border border-sidebar-border bg-sidebar-accent/60 px-3 py-2 text-[14px] placeholder:text-sidebar-foreground/45 focus:outline-none focus:ring-2 focus:ring-sidebar-ring" data-testid="input-guide" aria-label="Question for the guide" />
          <button type="button" onClick={send} disabled={!!guide.pending || (!text.trim() && !focus)} className="rounded-full bg-sidebar-primary p-3 text-sidebar-primary-foreground disabled:opacity-40" aria-label="Send question" data-testid="button-send-guide"><Send className="h-4 w-4" /></button>
        </div>
        <div className="mt-2 flex justify-between text-[11px] text-sidebar-foreground/55">
          <span>Chat stays in this browser tab for this project only.</span>
          {guide.turns.length > 0 && <button type="button" onClick={guide.clear} disabled={!!guide.pending} className="underline" data-testid="button-new-conversation">New conversation</button>}
        </div>
      </footer></SignedInOnly>
    </motion.aside>}
  </AnimatePresence>;
}
