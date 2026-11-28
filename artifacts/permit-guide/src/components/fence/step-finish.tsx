import { ExternalLink, Lock, ShieldAlert } from "lucide-react";
import type { PermitDocument } from "@workspace/api-client-react";
import { ATTESTATION, EPA_LEAD_URL, LEAD_ATTESTATION, OBSERVED_FEE, missingFence, onCapturedPath, type FenceDraft, type Missing } from "@/lib/fence";

const money = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD" });

export function StepFinish({ draft, set, documents, onGoto }: {
  draft: FenceDraft; set: (p: Partial<FenceDraft>) => void; documents: PermitDocument[]; onGoto: (m: Missing) => void;
}) {
  const missing = missingFence(draft);
  const rows: [string, string][] = [
    ["Application Number", draft.demoNumber || "Not generated"],
    ["Applicant Customer Name", "Practice applicant (names are not collected here)"],
    ["Parcel Numbers", draft.parcel ? `${draft.parcel.parcelNumber}${draft.parcel.source === "captured-example" ? " (captured example)" : ""}` : ""],
    ["Permit Location", draft.displayAddress],
    ["Structure Type:", draft.structureType],
    ["Work Type:", draft.workType],
    ["Applicant Description of Work", draft.description.trim()],
  ];
  return (
    <div className="mt-6 space-y-7">
      <p className="rounded-xl border-2 border-dashed border-accent bg-secondary/60 px-4 py-3 text-[14px] font-semibold text-secondary-foreground" data-testid="text-not-submitted">
        Practice only. Nothing here is submitted, paid, or sent to the City of Pittsburgh.
      </p>
      {!onCapturedPath(draft) && <p className="rounded-xl bg-muted px-4 py-3 text-[13px] text-muted-foreground">Review your selected building project below. Requirements for this branch were not fully captured; the official portal may ask for more information.</p>}
      {missing.length > 0 && (
        <div className="rounded-xl border border-destructive/25 bg-destructive/5 p-4" data-testid="panel-fence-missing">
          <p className="flex items-center gap-2 text-[14px] font-semibold text-destructive"><ShieldAlert className="h-4 w-4" />{missing.length} marked {missing.length === 1 ? "answer is" : "answers are"} still empty</p>
          <ul className="mt-2 flex flex-wrap gap-2">{missing.map(x => <li key={x.key}><button type="button" onClick={() => onGoto(x)} className="rounded-full border border-destructive/30 bg-card px-3 py-1 text-[13px] hover:border-destructive" data-testid={`link-fence-missing-${x.key}`}>{x.label}</button></li>)}</ul>
        </div>
      )}

      <section>
        <h3 className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">Application Summary</h3>
        <dl className="mt-2 divide-y divide-border rounded-xl border border-border">
          {rows.map(([k, v]) => (
            <div key={k} className="grid gap-1 px-4 py-3 sm:grid-cols-[220px_1fr]">
              <dt className="text-[12px] font-semibold text-muted-foreground">{k}</dt>
              <dd className={v ? "whitespace-pre-wrap break-words text-[14px]" : "text-[14px] italic text-muted-foreground"} data-testid={`summary-${k.replace(/[^a-z]+/gi, "-").toLowerCase()}`}>{v || "Not filled in"}</dd>
            </div>
          ))}
        </dl>
        {draft.demoNumber && <p className="mt-1 text-[12px] text-muted-foreground">DEMO number for this practice draft only. Not a City application number.</p>}
        <p className="mt-2 text-[12px] text-muted-foreground">Attached: {documents.length ? documents.map(d => `${d.name} (${d.category})`).join("; ") : "no files"}. Files are not verified.</p>
      </section>

      <section>
        <h3 className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">Fees</h3>
        {onCapturedPath(draft) ? <><table className="mt-2 w-full overflow-hidden rounded-xl border border-border text-left text-[14px]" data-testid="table-fees">
          <thead className="bg-muted/60 text-[12px] text-muted-foreground"><tr><th className="p-2.5">Description</th><th className="p-2.5 text-right">Total</th><th className="p-2.5 text-right">Outstanding</th></tr></thead>
          <tbody><tr className="border-t border-border"><td className="p-2.5">{OBSERVED_FEE.description}</td><td className="p-2.5 text-right font-mono">{money(OBSERVED_FEE.total)}</td><td className="p-2.5 text-right font-mono">{money(OBSERVED_FEE.outstanding)}</td></tr></tbody>
        </table>
        <p className="mt-1 text-[12px] text-muted-foreground" data-testid="text-fee-note">Example only: this fee was observed for the captured fence project. Not a quote. The City sets actual fees.</p></>
          : <p className="mt-2 rounded-xl bg-muted p-4 text-sm text-muted-foreground" data-testid="text-fee-note">Not calculated. Fees depend on your selected project and must be confirmed in the official portal. The fence example fee does not apply automatically.</p>}
      </section>

      <section className="space-y-3">
        {([["attest", "Applicant Attestation", ATTESTATION], ["leadAttest", "Applicant Lead Attestation", LEAD_ATTESTATION]] as const).map(([key, title, text]) => (
          <label key={key} className="flex cursor-pointer gap-3 rounded-xl border border-input bg-muted/40 p-4 text-[14px] leading-relaxed">
            <input type="checkbox" checked={draft[key]} onChange={e => set({ [key]: e.target.checked })} className="mt-1 h-4 w-4 shrink-0 accent-[hsl(218_58%_20%)]" data-testid={`checkbox-${key}`} />
            <span><strong className="block text-primary">{title}</strong>{text}</span>
          </label>
        ))}
        <a href={EPA_LEAD_URL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[13px] font-medium text-primary underline" data-testid="link-epa-lead">EPA lead-safe work practices guidance<ExternalLink className="h-3 w-3" /></a>
        <p className="text-[12px] text-muted-foreground">Checking these here is practice. It is not a legal attestation to the City.</p>
      </section>

      <div>
        <button type="button" disabled aria-disabled="true" className="inline-flex w-full cursor-not-allowed items-center justify-center gap-2 rounded-full bg-primary px-6 py-3.5 text-[15px] font-semibold text-primary-foreground opacity-40" data-testid="button-pay-submit">
          <Lock className="h-4 w-4" />PAY &amp; SUBMIT
        </button>
        <p className="mt-2 text-center text-[12px] text-muted-foreground">Always disabled in this practice space. Apply and pay on the official OneStopPGH portal.</p>
      </div>
    </div>
  );
}
