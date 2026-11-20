import { useState } from "react";
import { FileText, Upload, Download, Trash2 } from "lucide-react";
import type { DocumentInput, PermitDocument } from "@workspace/api-client-react";
import type { DocumentManager } from "@/hooks/use-documents";
import { DOC_CHECKLIST, GUIDE_PDF } from "@/lib/intake";

export function AttachmentSummary({ documents }: { documents: PermitDocument[] }) {
  return <section className="mt-6" aria-label="Attached supporting documents" data-testid="attachment-summary">
    <h3 className="font-semibold text-primary">Attached supporting documents ({documents.length})</h3>
    {documents.length ? <ul className="mt-2 space-y-2 text-sm">{documents.map(d =>
      <li key={d.id} className="break-words">{d.name} · {(d.size / 1024).toFixed(1)} KB{d.category && ` · ${d.category}`}</li>)}</ul>
      : <p className="mt-1 text-sm text-muted-foreground">No uploaded documents available for this signed-in draft.</p>}
    <p className="mt-2 text-xs text-muted-foreground">Uploaded files are not checked, approved, or submitted to the City.</p>
  </section>;
}

export function SupportingDocuments({ manager: m }: { manager: DocumentManager }) {
  const [category, setCategory] = useState<DocumentInput["category"]>("");
  const button = "rounded-full border border-input px-4 py-2 text-sm font-semibold hover:bg-muted disabled:opacity-50";
  return <aside id="supporting-documents" className="rounded-2xl border border-dashed border-primary/25 bg-[hsl(42_45%_93%)] p-5 md:p-6" data-testid="panel-documents">
    <h3 className="font-display text-xl text-primary">Supporting documents</h3>
    <p className="mt-2 text-sm text-muted-foreground">Attach files privately to your practice draft. Use fictional demo documents only. Nothing is sent to the City.</p>
    {m.auth.isLoading ? <p role="status" className="mt-4 text-sm">Checking sign-in…</p>
      : !m.auth.user ? <div className="mt-4 space-y-3">
        <p className="text-sm">Log in to keep your documents private. You can still use the form and helper without logging in.</p>
        <button className={button} onClick={m.auth.login} data-testid="documents-login">Log in to upload</button>
      </div> : <div className="mt-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span>Signed in as {m.auth.user.firstName || m.auth.user.email || "resident"}</span>
          <button className="underline disabled:opacity-50" disabled={m.busy} onClick={m.auth.logout} data-testid="documents-logout">Log out</button>
        </div>
        <p className="text-xs text-muted-foreground">Files are saved to your account’s current practice draft. Form answers stay in this browser; helper chat stays in this tab’s session.</p>
        <label className="block text-sm font-medium">Document category (optional)
          <select value={category} disabled={m.busy} onChange={e => setCategory(e.target.value as DocumentInput["category"])} className="mt-1 block w-full rounded-lg border border-input bg-card p-2" data-testid="document-category">
            <option value="">Not specified</option>
            {["Site plan", "Traffic plan", "Insurance", "Other"].map(c => <option key={c}>{c}</option>)}
          </select>
        </label>
        <label className="block text-sm font-medium"><Upload className="mr-1 inline h-4 w-4" />Choose supporting document
          <input type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" disabled={m.busy || m.query.isLoading || m.documents.length >= 10}
            data-testid="document-file" className="mt-2 block w-full min-w-0 text-sm file:mr-2 file:rounded-full file:border-0 file:bg-primary file:px-3 file:py-2 file:text-primary-foreground"
            onChange={e => { const file = e.target.files?.[0]; if (file) void m.upload(file, category); e.target.value = ""; }} />
        </label>
        <p className="text-xs text-muted-foreground">PDF, JPEG, or PNG · Up to 10 MB each · {m.documents.length}/10 files. Upload one file at a time.</p>
        {m.busy && <div role="status"><progress className="w-full" max={100} value={m.progress} aria-label="Upload progress" /><p className="text-xs">{m.progress === 100 ? "Checking and saving your file…" : "Working…"} {m.progress}%</p></div>}
        {m.query.isLoading && <p role="status">Loading documents…</p>}
        {m.query.isError && <p role="alert">Couldn't load your documents. <button className="underline" onClick={() => void m.query.refetch()}>Retry list</button></p>}
        {m.error && <p role="alert" className="text-sm text-destructive">{m.error}</p>}
        {m.retry && !m.busy && <button className={button} onClick={() => void m.retry?.()} data-testid="retry-document">Retry upload</button>}
        {m.notice && <p role="status" className="text-sm">{m.notice}</p>}
        <ul className="space-y-3" data-testid="document-list">{m.documents.map(d => <li key={d.id} className="rounded-xl border border-border bg-card p-3">
          <p className="break-words text-sm font-semibold"><FileText className="mr-1 inline h-4 w-4" />{d.name}</p>
          <p className="mt-1 text-xs text-muted-foreground">{(d.size / 1024).toFixed(1)} KB{d.category && ` · ${d.category}`}</p>
          <div className="mt-2 flex gap-4 text-sm">
            <button className="inline-flex items-center gap-1 underline" onClick={() => void m.download(d.id, d.name)} aria-label={`Download ${d.name}`}><Download className="h-3 w-3" />Download</button>
            <button className="inline-flex items-center gap-1 text-destructive underline disabled:opacity-50" disabled={m.busy} onClick={() => void m.remove(d.id)} aria-label={`Remove ${d.name}`}><Trash2 className="h-3 w-3" />Remove</button>
          </div>
        </li>)}</ul>
      </div>}
    <details className="mt-5 border-t border-primary/15 pt-4">
      <summary className="cursor-pointer text-sm font-semibold">What documents might I need?</summary>
      <p className="mt-2 text-xs text-muted-foreground">Requirements depend on the permit. These examples come from the 2020 guide, not verified current requirements.</p>
      <ul className="mt-3 list-disc space-y-2 pl-4 text-sm">{DOC_CHECKLIST.map(d => <li key={d}>{d}</li>)}</ul>
      <a href={GUIDE_PDF} target="_blank" rel="noreferrer" className="mt-3 block text-sm underline">Open the source guide (PDF)</a>
    </details>
  </aside>;
}
