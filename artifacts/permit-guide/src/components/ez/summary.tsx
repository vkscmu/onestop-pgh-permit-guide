import { buildSummary, type EzDraft, type SummaryRow, type Trade } from "@/lib/ez";
import { slug } from "@/components/fence/controls";
import { cn } from "@/lib/utils";

const TAG: Record<SummaryRow["provenance"], string> = {
  account: "Your account",
  selection: "Your selection",
  "portal-default": "Portal default, observed",
  practice: "Practice only",
  "not-captured": "Not captured",
};

/** Read-only Getting Started summary with provenance on every value. */
export function ReadOnlySummary({ trade, draft, applicantName }: { trade: Trade; draft: EzDraft; applicantName: string | null }) {
  const rows = buildSummary(trade, draft, applicantName);
  return (
    <section aria-labelledby="ez-summary-h" data-testid="section-ez-summary">
      <h3 id="ez-summary-h" className="text-[14px] font-semibold text-primary">Read-only summary</h3>
      <p className="mt-1 text-[12px] text-muted-foreground">The portal fills these in. You do not type them.</p>
      <dl className="mt-3 divide-y divide-border overflow-hidden rounded-xl border border-border">
        {rows.map(r => (
          <div key={r.label} className="grid grid-cols-1 gap-1 bg-card px-4 py-3 sm:grid-cols-[minmax(0,11rem)_minmax(0,1fr)] sm:gap-4">
            <dt className="text-[13px] font-medium text-muted-foreground">{r.label}</dt>
            <dd className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className={cn("break-words text-[14px]", r.provenance === "portal-default" ? "font-mono text-primary" : r.provenance === "selection" || r.provenance === "account" ? "text-foreground" : "italic text-muted-foreground")}
                  data-testid={`text-ez-summary-${slug(r.label)}`}>{r.value}</span>
                <span className={cn("rounded-full px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-wider",
                  r.provenance === "portal-default" ? "bg-secondary text-secondary-foreground" : "bg-muted text-muted-foreground")}>{TAG[r.provenance]}</span>
              </div>
              {r.note && <p className={cn("mt-1 text-[12px] leading-relaxed", r.provenance === "portal-default" ? "rounded-lg border border-dashed border-accent/70 bg-secondary/40 px-2.5 py-1.5 text-secondary-foreground" : "text-muted-foreground")}
                data-testid={`note-ez-summary-${slug(r.label)}`}>{r.note}</p>}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
