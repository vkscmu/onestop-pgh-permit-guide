import { CircleAlert, CircleCheck, Receipt } from "lucide-react";
import { WORKFLOWS, matchesCapturedPath, missingAnswers, visibleField, type WorkflowDraft, type WorkflowId } from "@workspace/permit-workflows";
import { coApplicantIssues, displayAnswer, shareableDraft } from "@/lib/workflow";

/** Resident summary plus readiness feedback. Not an official validation, attestation, payment or booking. */
export function WorkflowReview({ id, draft, onEdit, categories = [], documentsReady = false }: { id: WorkflowId; draft: WorkflowDraft; onEdit: (portalIndex: number) => void; categories?: string[]; documentsReady?: boolean }) {
  const w = WORKFLOWS[id];
  const d = shareableDraft(w, draft);
  const missing = missingAnswers(w, d);
  const issues = coApplicantIssues(d);
  if (!matchesCapturedPath(id, d.answers)) issues.push("Your choices differ from the fully explored example. Additional questions and document requirements need City confirmation.");
  if (!documentsReady) issues.push("Supporting files have not been loaded or verified. This summary cannot confirm attachments.");
  else if (matchesCapturedPath(id, d.answers)) issues.push(...w.requiredDocuments.filter(c => !categories.includes(c)).map(c => `Captured required document not attached: ${c}.`));
  return <div className="space-y-5" data-testid="workflow-review">
    <div className={missing.length || issues.length ? "rounded-2xl border border-accent bg-secondary/60 p-4" : "rounded-2xl border border-[hsl(158_38%_36%)]/40 bg-[hsl(158_38%_36%)]/10 p-4"} data-testid="readiness">
      <p className="flex items-center gap-2 font-semibold text-primary">{missing.length || issues.length ? <CircleAlert className="h-4 w-4" /> : <CircleCheck className="h-4 w-4" />}
        {missing.length || issues.length ? `${missing.length + issues.length} item${missing.length + issues.length === 1 ? "" : "s"} to look at` : "Every question marked required in the capture has an answer"}</p>
      {(missing.length > 0 || issues.length > 0) && <ul className="mt-2 list-disc space-y-0.5 pl-5 text-[13.5px]">{missing.map(m => <li key={m}>{m}</li>)}{issues.map(m => <li key={m}>{m}</li>)}</ul>}
      <p className="mt-2 text-[12px] text-muted-foreground">Practice readiness only. The City portal applies its own checks, which may differ.</p>
    </div>
    {w.portalSteps.map((s, i) => {
      if (s.id === "documents" || s.id === "review") return null;
      const fields = s.fields.filter(f => visibleField(f, d.answers));
      const co = s.id === "people" && w.hasCoApplicants;
      return <section key={s.id} className="rounded-2xl border border-border bg-card p-4">
        <div className="flex items-center justify-between gap-2"><h3 className="font-display text-lg text-primary">{s.title}</h3>
          <button type="button" onClick={() => onEdit(i)} className="text-[13px] underline" data-testid={`button-edit-${s.id}`}>Edit</button></div>
        <dl className="mt-2 divide-y divide-border text-[13.5px]">
          {co && <div className="grid gap-1 py-2 sm:grid-cols-[1fr_1.3fr]"><dt className="text-muted-foreground">Co-Applicants</dt>
            <dd>{d.coApplicants.length ? d.coApplicants.map((c, j) => <span key={j} className="block break-words">{c.name || "(no name)"} · {c.email || "(no email)"}</span>) : <span className="text-muted-foreground">None</span>}</dd></div>}
          {fields.map(f => <div key={f.id} className="grid gap-1 py-2 sm:grid-cols-[1fr_1.3fr]"><dt className="text-muted-foreground">{f.label}</dt>
            <dd className="whitespace-pre-wrap break-words">{displayAnswer(d.answers[f.id]) || <span className="text-muted-foreground">Not answered</span>}</dd></div>)}
        </dl>
      </section>;
    })}
    <section className="rounded-2xl border-2 border-dashed border-border p-4" data-testid="fee-snapshot">
      <p className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.16em] text-muted-foreground"><Receipt className="h-3.5 w-3.5" />Historical fee snapshot · not your quote</p>
      <p className="mt-1 text-[14px]">{w.feeSnapshot}</p>
      <p className="mt-1 text-[12px] text-muted-foreground">Fees are set by the City when you apply. Nothing is calculated or charged here.</p>
    </section>
    {id === "pre-application" && <p className="rounded-xl bg-muted p-3 text-[13px]" data-testid="text-no-booking">No meeting is requested, scheduled or confirmed. Dates seen in the capture were historical and are not shown as availability.</p>}
    <p className="text-[12.5px] text-muted-foreground">The portal’s Finish page includes declarations and payment. Those are not reproduced here; make them only in the official portal.</p>
  </div>;
}
