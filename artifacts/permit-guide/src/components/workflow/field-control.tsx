import { MessageCircleQuestion } from "lucide-react";
import type { WorkflowField } from "@workspace/permit-workflows";
import { cn } from "@/lib/utils";

const input = "mt-1.5 block w-full rounded-xl border border-input bg-card px-3.5 py-2.5 text-[15px] focus:border-accent focus:outline-none focus:ring-2 focus:ring-ring/40 disabled:opacity-60";

/** Renders one observed portal control with its exact captured label and options. */
export function FieldControl({ field: f, value, onChange, onAsk, disabled }: {
  field: WorkflowField; value: string | string[] | undefined; onChange: (v: string | string[]) => void;
  onAsk: (f: WorkflowField) => void; disabled?: boolean;
}) {
  const id = `wf-${f.id}`;
  const str = typeof value === "string" ? value : "";
  const list = Array.isArray(value) ? value : [];
  const missing = f.required && !(value?.length);
  const label = <span className="flex flex-wrap items-baseline gap-x-2">
    <span className="font-medium text-primary">{f.label}</span>
    {f.required && <span className={cn("font-mono text-[10.5px] uppercase tracking-[0.12em]", missing ? "text-secondary-foreground" : "text-muted-foreground")}>Required in capture</span>}
  </span>;
  const ask = <button type="button" onClick={() => onAsk(f)} className="inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-[12px] text-muted-foreground hover:bg-muted hover:text-primary" data-testid={`button-ask-${f.id}`} aria-label={`Ask the guide about ${f.label}`}>
    <MessageCircleQuestion className="h-3.5 w-3.5" />Ask
  </button>;
  const note = f.note && <p className="mt-1.5 rounded-lg bg-secondary/70 px-3 py-2 text-[12.5px] leading-relaxed text-secondary-foreground" data-testid={`note-${f.id}`}>{f.note}</p>;

  if (f.kind === "multi" || f.kind === "toggle" || f.kind === "select" && (f.options?.length ?? 0) <= 3) {
    const opts = f.kind === "toggle" ? (f.options ?? ["Yes", "No"]) : f.options ?? [];
    const multi = f.kind === "multi";
    return <fieldset className="animate-in fade-in slide-in-from-bottom-1 duration-300" data-testid={`field-${f.id}`} disabled={disabled}>
      <div className="flex items-start justify-between gap-2"><legend className="text-[14.5px]">{label}</legend>{ask}</div>
      {multi && <p className="mt-0.5 text-[12px] text-muted-foreground">Select all that apply.</p>}
      <div className={cn("mt-2 flex flex-wrap gap-2")}>
        {opts.map(o => {
          const on = multi ? list.includes(o) : str === o;
          return <label key={o} className={cn("cursor-pointer select-none rounded-xl border px-3 py-2 text-[13.5px] transition-[transform,background-color,border-color] duration-150 active:scale-[.98] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
            on ? "border-primary bg-primary text-primary-foreground" : "border-input bg-card hover:border-accent")}>
            <input type={multi ? "checkbox" : "radio"} name={id} className="sr-only" checked={on} data-testid={`option-${f.id}-${o}`}
              onChange={() => onChange(multi ? (on ? list.filter(x => x !== o) : [...list, o]) : o)} />
            {o}
          </label>;
        })}
        {!multi && str && <button type="button" onClick={() => onChange("")} className="rounded-xl px-2 py-2 text-[12px] text-muted-foreground underline">Clear</button>}
      </div>
      {note}
    </fieldset>;
  }
  return <div className="animate-in fade-in slide-in-from-bottom-1 duration-300" data-testid={`field-${f.id}`}>
    <div className="flex items-start justify-between gap-2"><label htmlFor={id} className="text-[14.5px]">{label}</label>{ask}</div>
    {f.kind === "select" ? <select id={id} value={str} disabled={disabled} onChange={e => onChange(e.target.value)} className={input} data-testid={`input-${f.id}`}>
      <option value="">Select…</option>{f.options?.map(o => <option key={o} value={o}>{o}</option>)}
    </select>
      : f.kind === "textarea" ? <textarea id={id} rows={4} maxLength={4000} value={str} disabled={disabled} onChange={e => onChange(e.target.value)} className={input} data-testid={`input-${f.id}`} />
        : <input id={id} type={f.kind === "number" ? "number" : "text"} min={f.kind === "number" ? 0 : undefined} step="any" inputMode={f.kind === "number" ? "decimal" : undefined}
          maxLength={4000} value={str} disabled={disabled} onChange={e => onChange(e.target.value)} className={input} data-testid={`input-${f.id}`} />}
    {f.kind === "number" && str && (!Number.isFinite(Number(str)) || Number(str) < 0) && <p className="mt-1 text-[12.5px] text-destructive">Enter a number of zero or more.</p>}
    {note}
  </div>;
}
