import type { ReactNode } from "react";
import { MessageCircleQuestion } from "lucide-react";
import { cn } from "@/lib/utils";
import type { FenceDraft } from "@/lib/fence";

export interface StepProps {
  draft: FenceDraft;
  set: (patch: Partial<FenceDraft>) => void;
  ask: (label: string) => void;
}

export const inputCls = "mt-2 block w-full min-w-0 max-w-full rounded-xl border border-input bg-card px-3.5 py-2.5 text-[15px] outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-ring/30";
export const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

export function Field({ id, label, required, note, unobserved, onAsk, children, group }: {
  id: string; label: string; required?: boolean; note?: ReactNode; unobserved?: string; onAsk?: () => void; children: ReactNode; group?: boolean;
}) {
  const Wrap = group ? "fieldset" : "div";
  const Lbl = group ? "legend" : "label";
  return (
    <Wrap className="min-w-0" data-testid={`field-${id}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <Lbl {...(group ? {} : { htmlFor: `fx-${id}` })} className="text-[14px] font-semibold text-primary">
          {label}{required && <span className="ml-0.5 text-destructive" aria-hidden>*</span>}
          {required && <span className="sr-only"> (marked required in the captured portal)</span>}
        </Lbl>
        {onAsk && <button type="button" onClick={onAsk} className="no-print inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[12px] font-medium text-muted-foreground hover:bg-muted hover:text-primary" data-testid={`button-ask-${id}`}>
          <MessageCircleQuestion className="h-3.5 w-3.5" />Ask about this
        </button>}
      </div>
      {children}
      {unobserved && <p className="mt-1.5 rounded-lg border border-dashed border-accent/70 bg-secondary/50 px-2.5 py-1.5 text-[12px] text-secondary-foreground" data-testid={`unobserved-${id}`}>Unobserved: {unobserved}</p>}
      {note && <p className="mt-1.5 text-[12px] leading-relaxed text-muted-foreground">{note}</p>}
    </Wrap>
  );
}

export function Choices({ id, options, value, multiple, onToggle, columns }: {
  id: string; options: readonly string[]; value: string | string[]; multiple?: boolean; onToggle: (opt: string) => void; columns?: boolean;
}) {
  const on = (o: string) => Array.isArray(value) ? value.includes(o) : value === o;
  return (
    <div className={cn("mt-2 flex flex-wrap gap-2", columns && "grid gap-2 sm:grid-cols-2")}>
      {options.map(o => (
        <label key={o} className={cn("flex cursor-pointer items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-[14px] transition-colors",
          on(o) ? "border-primary bg-primary/[.06] font-medium text-primary" : "border-input bg-card hover:border-primary/50")}>
          <input type={multiple ? "checkbox" : "radio"} name={`fx-${id}`} checked={on(o)}
            onChange={() => onToggle(o)}
            className="h-4 w-4 accent-[hsl(218_58%_20%)]" data-testid={`choice-${id}-${slug(o)}`} />
          {o}
        </label>
      ))}
    </div>
  );
}

export const toggleIn = (list: string[], o: string) => list.includes(o) ? list.filter(x => x !== o) : [...list, o];

export function StepIntro({ children }: { children: ReactNode }) {
  return <ul className="mt-3 list-disc space-y-1 pl-5 text-[14px] text-muted-foreground">{children}</ul>;
}
