import { Link } from "wouter";
import { ArrowRight, ExternalLink, Scale } from "lucide-react";
import type { PermitNeedAdvice } from "@workspace/api-client-react";
import { PERMIT_NEED_URL } from "@/components/permit-need-link";
import { OUTCOME_COPY, SIMULATOR_ROUTES } from "@/lib/permit-need";
import { cn } from "@/lib/utils";

const STAMP: Record<PermitNeedAdvice["outcome"], string> = {
  needs_details: "bg-muted text-foreground",
  may_be_exempt: "bg-[hsl(158_38%_36%)] text-primary-foreground",
  review_needed: "bg-accent text-accent-foreground",
  confirm_with_city: "bg-primary text-primary-foreground",
};

export function AdviceCard({ advice, count }: { advice: PermitNeedAdvice; count: number }) {
  const o = OUTCOME_COPY[advice.outcome];
  const recs = advice.outcome !== "review_needed" ? [] : advice.recommendations.filter((r, i, a) =>
    Object.hasOwn(SIMULATOR_ROUTES, r.simulator) && a.findIndex(x => x.simulator === r.simulator) === i);
  return (
    <section aria-labelledby="advice-title" className="animate-in fade-in slide-in-from-bottom-2 duration-500 overflow-hidden rounded-2xl border border-card-border bg-card" data-testid="card-advice">
      <div className={cn("px-5 py-4", STAMP[advice.outcome])}>
        <p className="font-mono text-[10.5px] uppercase tracking-[0.18em] opacity-75">Practice guidance · through message {count}</p>
        <h2 id="advice-title" className="font-display mt-1 text-[24px] leading-tight" data-testid="text-outcome">{o.label}</h2>
      </div>
      <div className="space-y-4 p-5 text-[14px] leading-relaxed">
        <p className="text-foreground/85">{o.tone}</p>
        {advice.projectSummary && <div>
          <p className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-muted-foreground">What we understood</p>
          <p className="mt-1 border-l-2 border-accent pl-3" data-testid="text-project-summary">{advice.projectSummary}</p>
        </div>}
        {advice.outcome === "may_be_exempt" && <p className="rounded-xl bg-secondary p-3 text-[13px] text-secondary-foreground" data-testid="text-zoning-note">
          No building permit is not the same as no approval at all. Fences, sheds and similar work may still need a zoning review even when a building permit is not required.
        </p>}
        {recs.length > 0 && <div>
          <p className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-muted-foreground">Simulators you could practice</p>
          <ul className="mt-2 space-y-2">
            {recs.map(r => {
              const dest = SIMULATOR_ROUTES[r.simulator];
              return <li key={r.simulator}>
                <Link href={dest.href} data-testid={`link-recommend-${r.simulator}`}
                  className="group block rounded-xl border border-border p-3 transition-[transform,border-color] hover:-translate-y-0.5 hover:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <span className="flex items-center justify-between gap-3 font-semibold text-primary">{dest.label}<ArrowRight className="h-4 w-4 shrink-0 transition-transform group-hover:translate-x-1" aria-hidden /></span>
                  <span className="mt-0.5 block text-[13px] text-muted-foreground">{r.reason}</span>
                </Link>
              </li>;
            })}
          </ul>
          <p className="mt-2 text-[12px] text-muted-foreground">Opening a simulator does not change any saved practice answers.</p>
        </div>}
        <p className="flex gap-2 rounded-xl border border-dashed border-border p-3 text-[12.5px] text-muted-foreground" data-testid="text-advice-disclaimer">
          <Scale className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>Not a City determination, not official eligibility and not official EZ permit qualification. The City may need to confirm what applies.{" "}
            <a href={PERMIT_NEED_URL} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-primary underline underline-offset-2" data-testid="link-advice-city">
              City's Work Not Requiring a Permit page<ExternalLink className="h-3 w-3" aria-hidden /><span className="sr-only"> (opens in a new tab)</span>
            </a></span>
        </p>
      </div>
    </section>
  );
}
