import { useState } from "react";
import { Download, FileText, Trash2, Upload } from "lucide-react";
import { WORKFLOWS, documentCategory, type WorkflowId } from "@workspace/permit-workflows";
import type { DocumentManager } from "@/hooks/use-documents";

export const PRACTICE_CATEGORY = "Practice supporting file / Other";

/**
 * Private, classified supporting files. For workflows without a captured Documents step (interior demolition)
 * this renders as a separate practice area, never as a portal step.
 */
export function WorkflowDocuments({ id, manager: m, practiceOnly = false }: { id: WorkflowId; manager: DocumentManager; practiceOnly?: boolean }) {
  const w = WORKFLOWS[id];
  const parents = Object.keys(w.documentTypes);
  const [parent, setParent] = useState("");
  const [child, setChild] = useState("");
  const [comments, setComments] = useState("");
  const children = parent ? w.documentTypes[parent] ?? [] : [];
  const category = practiceOnly ? PRACTICE_CATEGORY : parent && child ? documentCategory(parent, child) : "";
  const uploaded = new Set(m.documents.map(d => d.category));
  const listLoading = !!m.auth.user && m.query.isLoading;
  return <section className="rounded-2xl border border-dashed border-primary/25 bg-[hsl(42_45%_93%)] p-5" aria-label={practiceOnly ? "Practice attachments" : "Documents"} data-testid="panel-workflow-documents">
    <h3 className="font-display text-xl text-primary">{practiceOnly ? "Practice attachments" : "Documents"}</h3>
    <p className="mt-1 text-[13px] text-muted-foreground">
      {practiceOnly ? "The capture for this branch reached License Selection, not a Documents step. You may keep supporting files here for your own preparation; this is not a portal step and nothing is checked."
        : "Choose the observed upload document type, then attach a private practice file. Files are not checked, approved or sent to the City."}
    </p>
    {!practiceOnly && <div className="mt-3 rounded-xl bg-card p-3 text-[13px]" data-testid="list-required-documents">
      <p className="font-semibold text-primary">Marked required in the captured scenario only</p>
      {w.requiredDocuments.length ? <ul className="mt-1 space-y-1">{w.requiredDocuments.map(r => <li key={r} className="flex items-center justify-between gap-2"><span>{r}</span>
        <span className={uploaded.has(r) ? "text-[hsl(158_38%_30%)]" : "text-muted-foreground"}>{uploaded.has(r) ? "Practice file attached" : "Not attached"}</span></li>)}</ul>
        : <p className="mt-1 text-muted-foreground">No document was specifically marked required on the captured path. That is not an exemption; requirements depend on scope.</p>}
      <p className="mt-2 text-[12px] text-muted-foreground">Other answers or options may require different documents that were not observed.</p>
    </div>}
    {m.auth.isLoading ? <p role="status" className="mt-4 text-sm">Checking sign-in…</p>
      : !m.auth.user ? <div className="mt-4"><p className="text-[13px]">Sign in to attach private files. Guests can still prepare every answer.</p>
        <button type="button" onClick={m.auth.login} className="mt-2 rounded-full border border-input px-4 py-2 text-sm font-semibold hover:bg-muted" data-testid="button-documents-login">Sign in to upload</button></div>
        : <div className="mt-4 space-y-3">
          {!practiceOnly && <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-[13px] font-medium">Upload document type
              <select value={parent} disabled={m.busy} onChange={e => { setParent(e.target.value); setChild(""); }} className="mt-1 block w-full rounded-lg border border-input bg-card p-2" data-testid="select-document-parent">
                <option value="">Select…</option>{parents.map(p => <option key={p} value={p}>{p}</option>)}
              </select></label>
            <label className="text-[13px] font-medium">Document
              <select value={child} disabled={m.busy || !parent} onChange={e => setChild(e.target.value)} className="mt-1 block w-full rounded-lg border border-input bg-card p-2" data-testid="select-document-child">
                <option value="">Select…</option>{children.map(c => <option key={c} value={c}>{c}</option>)}
              </select></label>
          </div>}
          <label className="block text-[13px] font-medium">Comments (optional)
            <input value={comments} maxLength={2000} disabled={m.busy} onChange={e => setComments(e.target.value)} className="mt-1 block w-full rounded-lg border border-input bg-card p-2" data-testid="input-document-comments" /></label>
          <label className="block text-[13px] font-medium"><Upload className="mr-1 inline h-4 w-4" />Choose file
            <input type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" disabled={!category || m.busy || listLoading || m.documents.length >= 10}
              className="mt-2 block w-full min-w-0 text-sm file:mr-2 file:rounded-full file:border-0 file:bg-primary file:px-3 file:py-2 file:text-primary-foreground" data-testid="input-document-file"
              onChange={e => { const f = e.target.files?.[0]; if (f) void m.upload(f, category, undefined, comments); e.target.value = ""; }} />
          </label>
          {!category && <p className="text-[12px] text-muted-foreground">Choose a document type first.</p>}
          <p className="text-[12px] text-muted-foreground">PDF, JPEG or PNG · up to 10 MB · {m.documents.length}/10 files.</p>
          {m.busy && <div role="status"><progress className="w-full" max={100} value={m.progress} aria-label="Upload progress" /><p className="text-[12px]">Working… {m.progress}%</p></div>}
          {listLoading && <div className="space-y-2" role="status" aria-label="Loading documents"><div className="h-12 animate-pulse rounded-xl bg-muted" /><div className="h-12 animate-pulse rounded-xl bg-muted/70" /></div>}
          {m.query.isError && <p role="alert" className="text-[13px] text-destructive">Couldn’t load your documents. <button type="button" className="underline" onClick={() => void m.query.refetch()}>Retry list</button></p>}
          {m.error && <p role="alert" className="text-[13px] text-destructive">{m.error}</p>}
          {m.retry && !m.busy && <button type="button" onClick={() => void m.retry?.()} className="rounded-full border border-input px-4 py-2 text-sm font-semibold" data-testid="button-retry-upload">Retry upload</button>}
          {m.notice && <p role="status" className="text-[13px]">{m.notice}</p>}
          <ul className="space-y-2" data-testid="list-workflow-documents">{m.documents.map(d => <li key={d.id} className="rounded-xl border border-border bg-card p-3">
            <p className="break-words text-sm font-semibold"><FileText className="mr-1 inline h-4 w-4" />{d.name}</p>
            <p className="mt-0.5 text-[12px] text-muted-foreground">{(d.size / 1024).toFixed(1)} KB · {d.category || "No type"}{d.comments ? ` · ${d.comments}` : ""}</p>
            <div className="mt-2 flex gap-4 text-[13px]">
              <button type="button" className="inline-flex items-center gap-1 underline" onClick={() => void m.download(d.id, d.name)} aria-label={`Download ${d.name}`}><Download className="h-3 w-3" />Download</button>
              <button type="button" className="inline-flex items-center gap-1 text-destructive underline disabled:opacity-50" disabled={m.busy} onClick={() => void m.remove(d.id)} aria-label={`Remove ${d.name}`}><Trash2 className="h-3 w-3" />Remove</button>
            </div>
          </li>)}</ul>
        </div>}
  </section>;
}
