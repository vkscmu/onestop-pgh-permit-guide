import { motion } from "framer-motion";
import { Check, ExternalLink } from "lucide-react";
import { PORTAL_URL } from "@/lib/intake";
import { SCOPES, changeScope, onCapturedPath } from "@/lib/ez";
import { cn } from "@/lib/utils";
import { slug } from "@/components/fence/controls";
import type { EzStepProps } from "./types";

/** Single-choice work scope buttons exactly as the portal labels them. */
export function ScopePicker({ trade, draft, update, ask }: EzStepProps) {
  const reference = !!draft.structureType && !onCapturedPath(draft);
  return (
    <section aria-labelledby="ez-scope-h" className="space-y-3" data-testid="section-ez-scope">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 id="ez-scope-h" className="text-[14px] font-semibold text-primary">Choose one work scope</h3>
        <button type="button" onClick={() => ask("Work scope buttons")} className="rounded-full px-2 py-0.5 text-[12px] font-medium text-muted-foreground hover:bg-muted hover:text-primary" data-testid="button-ask-ez-scope">Ask about this</button>
      </div>
      <div role="radiogroup" aria-label="Work scope" className={cn("grid grid-cols-1 gap-2.5", SCOPES[trade].length > 2 && "sm:grid-cols-2")}>
        {SCOPES[trade].map(s => {
          const on = draft.scope === s.key;
          return (
            <motion.button key={s.key} type="button" role="radio" aria-checked={on} whileTap={{ scale: 0.98 }}
              onClick={() => update(d => changeScope(d, s.key))} data-testid={`button-ez-scope-${slug(s.key)}`}
              className={cn("flex min-w-0 items-center justify-between gap-3 rounded-xl border-2 px-4 py-3.5 text-left font-mono text-[13px] font-semibold tracking-wide transition-colors",
                on ? "border-primary bg-primary text-primary-foreground" : "border-input bg-card text-primary hover:border-primary/60")}>
              <span className="min-w-0 break-words">{s.button}</span>
              <span className={cn("flex h-5 w-5 shrink-0 items-center justify-center rounded-full", on ? "bg-accent text-accent-foreground" : "border border-current opacity-40")}>{on && <Check className="h-3 w-3" />}</span>
            </motion.button>
          );
        })}
      </div>
      {reference && <p className="text-[12px] text-secondary-foreground" data-testid="text-ez-scope-reference">Reference only for {draft.structureType}. Downstream values for this structure type were not captured.</p>}
      <div className="rounded-xl bg-muted/60 px-4 py-3 text-[13px] text-muted-foreground" data-testid="text-ez-multiple">
        <p><span className="font-semibold text-primary">Doing more than one kind of work?</span> The EZ picker takes exactly one scope. Projects with multiple work types go through the standard application in the official portal, which this practice space does not simulate.</p>
        <a href={PORTAL_URL} target="_blank" rel="noreferrer" className="mt-1.5 inline-flex items-center gap-1 font-medium text-primary underline" data-testid="link-ez-standard-portal">Open the official portal<ExternalLink className="h-3 w-3" /></a>
      </div>
    </section>
  );
}
