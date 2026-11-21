import { AlertTriangle, CheckCircle2, CircleSlash, HelpCircle, Loader2, RotateCw, Sparkles } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { FIELDS, type Draft, type FieldKey, isRequired } from "@/lib/intake";
import type { CheckState } from "@/hooks/use-field-checks";
import { cn } from "@/lib/utils";

interface Props {
  field: FieldKey;
  draft: Draft;
  check?: CheckState;
  showLocalError: boolean;
  localError: string | null;
  onChange: (v: string) => void;
  onBlurCheck: () => void;
  onFocus: () => void;
  onAsk: () => void;
}

const inputCls = "w-full rounded-xl border border-input bg-card px-4 py-3 text-[15px] text-foreground placeholder:text-muted-foreground/70 outline-none transition-[border-color,box-shadow] focus:border-primary focus:ring-4 focus:ring-accent/25";

export function FieldRow({ field, draft, check, showLocalError, localError, onChange, onBlurCheck, onFocus, onAsk }: Props) {
  const m = FIELDS[field];
  const value = draft[field];
  const id = `f-${field}`;
  const stale = check && check.phase !== "idle" && check.value !== value;

  return (
    <div className="group relative" data-testid={`field-${field}`}>
      <div className="mb-1.5 flex items-baseline justify-between gap-3">
        <label id={`${id}-label`} htmlFor={id} className="text-[15px] font-semibold text-foreground">
          {m.label}
          {isRequired(field, draft) && <span className="ml-1 text-accent-foreground/60" aria-label="required">*</span>}
        </label>
        <button type="button" onClick={onAsk} className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-primary" data-testid={`button-ask-${field}`}>
          <HelpCircle className="h-3.5 w-3.5" /> Ask about this
        </button>
      </div>
      <p className="mb-2.5 text-[13px] leading-relaxed text-muted-foreground">{m.hint}</p>

      {m.kind === "choice" ? (
        <div role="radiogroup" aria-labelledby={`${id}-label`} className="flex flex-wrap gap-2" id={id}>
          {m.options!.map((o) => (
            <button
              key={o}
              type="button"
              role="radio"
              aria-checked={value === o}
              tabIndex={value === o || (!m.options!.includes(value) && o === m.options![0]) ? 0 : -1}
              onKeyDown={(e) => {
                const options = m.options!;
                let index = options.indexOf(o);
                if (["ArrowRight", "ArrowDown"].includes(e.key)) index = (index + 1) % options.length;
                else if (["ArrowLeft", "ArrowUp"].includes(e.key)) index = (index + options.length - 1) % options.length;
                else if (e.key === "Home") index = 0;
                else if (e.key === "End") index = options.length - 1;
                else return;
                e.preventDefault();
                onChange(options[index]); onBlurCheck();
                (e.currentTarget.parentElement?.children[index] as HTMLElement)?.focus();
              }}
              onFocus={onFocus}
              onClick={() => { onChange(o); onBlurCheck(); }}
              data-testid={`option-${field}-${o}`}
              className={cn(
                "rounded-full border px-5 py-2.5 text-sm font-medium transition-colors",
                value === o ? "border-primary bg-primary text-primary-foreground" : "border-input bg-card hover:border-primary/50",
              )}
            >{o}</button>
          ))}
        </div>
      ) : m.kind === "textarea" ? (
        <textarea id={id} rows={3} maxLength={m.maxLength} value={value} placeholder={m.placeholder} onFocus={onFocus} onChange={(e) => onChange(e.target.value)} onBlur={onBlurCheck} className={cn(inputCls, "resize-y")} data-testid={`input-${field}`} />
      ) : (
        <input id={id} type={m.kind} maxLength={m.maxLength} value={value} placeholder={m.placeholder} onFocus={onFocus} onChange={(e) => onChange(e.target.value)} onBlur={onBlurCheck} className={inputCls} data-testid={`input-${field}`} />
      )}

      <div className="mt-2 min-h-[1.25rem] space-y-2" aria-live="polite">
        {showLocalError && localError && (
          <p className="flex items-center gap-1.5 text-[13px] text-destructive" data-testid={`error-${field}`}><CircleSlash className="h-3.5 w-3.5" />{localError}</p>
        )}
        <AnimatePresence mode="wait">
          {check && check.phase !== "idle" && (
            <motion.div key={check.phase + (check.phase === "done" ? check.feedback.status : "")} initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
              {check.phase === "loading" && (
                <div className="flex items-center gap-2 text-[13px] text-muted-foreground" data-testid={`status-checking-${field}`}><Loader2 className="h-3.5 w-3.5 animate-spin" />Reading your answer…</div>
              )}
              {check.phase === "error" && (
                <div className="flex items-center gap-2 text-[13px] text-muted-foreground">
                  <span>The helper couldn't check this just now.</span>
                  <button type="button" onClick={onBlurCheck} className="inline-flex items-center gap-1 font-semibold text-primary underline-offset-2 hover:underline" data-testid={`button-retry-${field}`}><RotateCw className="h-3 w-3" />Try again</button>
                </div>
              )}
              {check.phase === "done" && <Feedback check={check} stale={!!stale} field={field} onRecheck={onBlurCheck} />}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

function Feedback({ check, stale, field, onRecheck }: { check: Extract<CheckState, { phase: "done" }>; stale: boolean; field: FieldKey; onRecheck: () => void }) {
  const { status, message, suggestion } = check.feedback;
  const tone = status === "valid" ? "border-[hsl(158_38%_36%/.3)] bg-[hsl(158_38%_36%/.07)]" : status === "warning" ? "border-accent/50 bg-secondary/70" : "border-destructive/30 bg-destructive/5";
  const Icon = status === "valid" ? CheckCircle2 : AlertTriangle;
  const label = status === "valid" ? "Looks complete" : status === "warning" ? "Worth a second look" : "Needs attention";
  return (
    <div className={cn("rounded-xl border px-3.5 py-3 text-[13px] leading-relaxed", tone, stale && "opacity-60")} data-testid={`feedback-${field}`}>
      <div className="flex items-center gap-1.5 font-semibold">
        <Icon className={cn("h-4 w-4", status === "valid" ? "text-[hsl(158_38%_32%)]" : status === "warning" ? "text-[hsl(32_80%_40%)]" : "text-destructive")} />
        {label}
        <span className="ml-auto font-mono text-[10px] font-normal uppercase tracking-wider text-muted-foreground">AI check</span>
      </div>
      <p className="mt-1 text-foreground/85">{message}</p>
      {suggestion && (
        <div className="mt-2 rounded-lg border border-dashed border-primary/25 bg-card/70 px-3 py-2">
          <p className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-primary/70"><Sparkles className="h-3 w-3" />Suggestion for you to consider</p>
          <p className="mt-1 text-foreground/85" data-testid={`suggestion-${field}`}>{suggestion}</p>
          <p className="mt-1 text-[11px] text-muted-foreground">Not applied. Edit your answer yourself if it helps.</p>
        </div>
      )}
      <p className="mt-2 text-[11px] text-muted-foreground">
        {status === "valid" ? "Means the answer looks complete, not verified against City records." : "A heads-up from the helper, not an official City decision."}
        {stale && (<> You've edited since. <button type="button" onClick={onRecheck} className="font-semibold text-primary underline" data-testid={`button-recheck-${field}`}>Check again</button></>)}
      </p>
    </div>
  );
}
