import { Plus, Trash2, Users } from "lucide-react";
import type { WorkflowDraft } from "@workspace/permit-workflows";
import { coApplicantIssues } from "@/lib/workflow";

/** Captured Co-Applicants grid: Name and Email columns only. No invented primary-contact fields. */
export function CoApplicants({ draft, onChange, disabled }: {
  draft: WorkflowDraft; onChange: (rows: WorkflowDraft["coApplicants"]) => void; disabled?: boolean;
}) {
  const rows = draft.coApplicants;
  const issues = coApplicantIssues(draft);
  const set = (i: number, k: "name" | "email", v: string) => onChange(rows.map((r, j) => j === i ? { ...r, [k]: v } : r));
  return <div data-testid="grid-coapplicants">
    <p className="flex items-center gap-2 text-[14.5px] font-medium text-primary"><Users className="h-4 w-4" />Co-Applicants</p>
    <p className="mt-1 text-[13px] text-muted-foreground">The portal showed a Name / Email grid here. Add the people who will be co-applicants, or leave it empty. Your signed-in account is not added automatically.</p>
    <div className="mt-3 overflow-hidden rounded-xl border border-border">
      <div className="hidden grid-cols-[1fr_1fr_auto] gap-2 bg-muted px-3 py-2 font-mono text-[11px] uppercase tracking-[0.12em] text-muted-foreground sm:grid"><span>Name</span><span>Email</span><span className="w-8" /></div>
      {rows.length === 0 && <p className="px-3 py-4 text-[13px] text-muted-foreground" data-testid="text-no-coapplicants">No co-applicants yet.</p>}
      {rows.map((r, i) => <div key={i} className="grid grid-cols-1 gap-2 border-t border-border p-3 first:border-t-0 sm:grid-cols-[1fr_1fr_auto] sm:items-center">
        <label className="text-[12px] sm:sr-only" htmlFor={`co-name-${i}`}>Name</label>
        <input id={`co-name-${i}`} value={r.name} maxLength={200} disabled={disabled} onChange={e => set(i, "name", e.target.value)} className="rounded-lg border border-input bg-card px-3 py-2 text-[14px]" data-testid={`input-coapplicant-name-${i}`} aria-label={`Co-applicant ${i + 1} name`} />
        <label className="text-[12px] sm:sr-only" htmlFor={`co-email-${i}`}>Email</label>
        <input id={`co-email-${i}`} type="email" value={r.email} maxLength={254} disabled={disabled} onChange={e => set(i, "email", e.target.value)} className="rounded-lg border border-input bg-card px-3 py-2 text-[14px]" data-testid={`input-coapplicant-email-${i}`} aria-label={`Co-applicant ${i + 1} email`} />
        <button type="button" disabled={disabled} onClick={() => onChange(rows.filter((_, j) => j !== i))} className="justify-self-start rounded-full p-2 text-destructive hover:bg-muted" aria-label={`Remove co-applicant ${i + 1}`} data-testid={`button-remove-coapplicant-${i}`}><Trash2 className="h-4 w-4" /></button>
      </div>)}
    </div>
    <button type="button" disabled={disabled || rows.length >= 20} onClick={() => onChange([...rows, { name: "", email: "" }])} className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-input px-4 py-2 text-[13px] font-semibold text-primary hover:bg-muted disabled:opacity-50" data-testid="button-add-coapplicant"><Plus className="h-4 w-4" />Add co-applicant</button>
    {issues.length > 0 && <ul className="mt-3 space-y-1 text-[12.5px] text-secondary-foreground" data-testid="list-coapplicant-issues">{issues.map(x => <li key={x}>{x}</li>)}</ul>}
    <p className="mt-2 text-[12px] text-muted-foreground">Emails are not contacted or verified. Use fictional details while practicing.</p>
  </div>;
}
