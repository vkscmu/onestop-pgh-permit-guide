import { AnimatePresence, motion } from "framer-motion";
import { FIELDS, SAMPLE, STEPS, type FieldKey } from "@/lib/intake";
import { cn } from "@/lib/utils";

export function SamplePanel({ step, activeField }: { step: number; activeField: FieldKey | null }) {
  const s = STEPS[step];
  const fields = s.fields.filter((f) => f !== "contractor");
  return (
    <aside className="relative overflow-hidden rounded-2xl border border-dashed border-primary/25 bg-[hsl(42_45%_93%)] p-5 md:p-6" data-testid="panel-sample">
      <div className="pointer-events-none absolute -right-8 top-6 rotate-12 select-none rounded border-2 border-primary/15 px-3 py-1 font-mono text-xs font-medium uppercase tracking-[0.2em] text-primary/25">Fictional sample</div>
      <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-primary/60">Sample, completed · read only</p>
      <h3 className="font-display mt-1 text-xl text-primary">How a finished {s.title.toLowerCase()} step can look</h3>
      <p className="mt-1 text-[13px] text-muted-foreground">A fictional utility-trench excavation, not a sidewalk-repair application or approved work plan. Nothing here copies into your form.</p>
      <AnimatePresence mode="wait">
        <motion.dl key={step} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }} className="mt-5 space-y-4">
          {fields.map((f) => (
            <div key={f} className={cn("rounded-lg border-l-[3px] pl-3 transition-colors", activeField === f ? "border-accent" : "border-transparent")} data-testid={`sample-${f}`}>
              <dt className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{FIELDS[f].label}</dt>
              <dd className="mt-0.5 text-[14px] leading-relaxed text-foreground/90">{SAMPLE[f]}</dd>
            </div>
          ))}
          {s.fields.includes("contractor") && (
            <p className="text-[12px] italic text-muted-foreground">This simplified sample has no contractor. Official applications need contractor details whenever someone else performs the work, including for homeowners.</p>
          )}
        </motion.dl>
      </AnimatePresence>
    </aside>
  );
}
