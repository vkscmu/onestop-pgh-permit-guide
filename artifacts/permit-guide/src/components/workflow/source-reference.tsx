import { BookOpen } from "lucide-react";
import { WORKFLOWS, sourceInventory, type WorkflowId } from "@workspace/permit-workflows";
import { cn } from "@/lib/utils";

const nice = (capture: string) => capture.replace(/^\d+[a-z]?-/, "").replace(/-/g, " ");
const sectionOf = (capture: string) => Number(capture.match(/^(\d+)/)?.[1] ?? 0);

/** Observed-form reference in the portal's captured order. Labels/options only, never sample values. */
export function SourceReference({ id, activePortalIndex, mobile = false }: { id: WorkflowId; activePortalIndex: number; mobile?: boolean }) {
  const w = WORKFLOWS[id];
  const inv = sourceInventory(id);
  const body = <>
    <p className="text-[12px] leading-relaxed text-muted-foreground">{inv.coverage}</p>
    <ol className="mt-3 space-y-1.5">
      {w.portalSteps.map((s, i) => <li key={s.id} className={cn("flex items-center gap-2 rounded-lg px-2 py-1 text-[12.5px]", i === activePortalIndex ? "bg-accent/25 font-semibold text-primary" : "text-muted-foreground")}>
        <span className="font-mono text-[10.5px]">{String(i + 1).padStart(2, "0")}</span>{s.title}
      </li>)}
      {!w.finishCaptured && <li className="px-2 text-[12px] text-destructive">No observed step after License Selection.</li>}
    </ol>
    <div className="mt-4 space-y-2">
      {inv.pages.map(p => {
        const open = sectionOf(p.capture) === activePortalIndex + 1;
        return <details key={p.capture} open={open} className="group rounded-xl border border-border bg-background/60 open:bg-card">
          <summary className="cursor-pointer list-none px-3 py-2 text-[12.5px] font-medium capitalize text-primary marker:hidden">
            <span className="mr-2 font-mono text-[10.5px] text-muted-foreground">{p.capture.split("-")[0]}</span>{nice(p.capture)}
          </summary>
          <div className="space-y-2 border-t border-border px-3 py-2 text-[12px]">
            {p.fields.length > 0 && <ul className="space-y-0.5 text-foreground/80">{p.fields.map((f, i) => <li key={i} className="break-words">{f}</li>)}</ul>}
            {p.optionLists.map(o => <div key={o.label}>
              <p className="font-semibold text-primary">{o.label}</p>
              <ul className="ml-3 list-disc text-foreground/75">{o.options.map(x => <li key={x}>{x}</li>)}</ul>
            </div>)}
            {!p.fields.length && !p.optionLists.length && <p className="text-muted-foreground">Screenshot page; no extra controls recorded.</p>}
          </div>
        </details>;
      })}
    </div>
    <p className="mt-3 text-[11.5px] text-muted-foreground">Source PDF pages {w.sourcePages}. Captured {inv.captured}. Controls listed here may include read-only portal cells.</p>
  </>;
  if (mobile) return <details className="no-print rounded-2xl border border-border bg-card p-4 lg:hidden" data-testid="reference-mobile">
    <summary className="flex cursor-pointer items-center gap-2 font-semibold text-primary"><BookOpen className="h-4 w-4" />Observed portal form (reference)</summary>
    <div className="mt-3">{body}</div>
  </details>;
  return <section aria-label="Observed portal form reference" className="rounded-2xl border border-border bg-card/80 p-4" data-testid="reference-desktop">
    <p className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground"><BookOpen className="h-3.5 w-3.5" />Observed portal form</p>
    <div className="mt-2 max-h-[70dvh] overflow-y-auto pr-1">{body}</div>
  </section>;
}
