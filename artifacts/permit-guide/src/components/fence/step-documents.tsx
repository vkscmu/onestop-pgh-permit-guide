import { useRef, useState } from "react";
import { CheckCircle2, CircleDashed, Download, FileText, Pencil, Trash2, Upload } from "lucide-react";
import type { PermitDocument } from "@workspace/api-client-react";
import type { DocumentManager } from "@/hooks/use-documents";
import { DOC_TYPES, SITE_PLAN_CATEGORY, SITE_PLAN_GUIDANCE, docCategory, isReadySitePlan, onCapturedPath, type FenceDraft } from "@/lib/fence";
import { StepIntro, inputCls } from "./controls";

export function DocTypeSelect({ id, value, onChange, disabled }: { id: string; value: string; onChange: (v: string) => void; disabled?: boolean }) {
  return (
    <select id={id} value={value} disabled={disabled} onChange={e => onChange(e.target.value)} className={inputCls} data-testid={id}>
      <option value="">Choose a document type</option>
      {Object.entries(DOC_TYPES).map(([parent, children]) => (
        <optgroup key={parent} label={parent}>
          {children.map(c => <option key={c} value={docCategory(parent, c)}>{c}</option>)}
        </optgroup>
      ))}
    </select>
  );
}

function DocRow({ d, m }: { d: PermitDocument; m: DocumentManager }) {
  const [editing, setEditing] = useState(false);
  const [category, setCategory] = useState(d.category);
  const [comments, setComments] = useState(d.comments ?? "");
  const save = async () => { if (await m.updateMetadata(d.id, category, comments)) setEditing(false); };
  return (
    <li className="min-w-0 break-words rounded-xl border border-border bg-card p-3.5" data-testid={`doc-${d.id}`}>
      <p className="break-words text-[14px] font-semibold"><FileText className="mr-1 inline h-4 w-4 text-primary" />{d.name}</p>
      <p className="mt-0.5 text-[12px] text-muted-foreground">{(d.size / 1024).toFixed(1)} KB · {d.category || <span className="text-destructive">No document type</span>} · Uploaded, not verified</p>
      {d.comments && !editing && <p className="mt-1 whitespace-pre-wrap break-words text-[13px]">{d.comments}</p>}
      {editing ? (
        <div className="mt-3 space-y-3">
          <label className="block text-[13px] font-medium">Document Type<DocTypeSelect id={`select-doc-type-${d.id}`} value={category} onChange={setCategory} disabled={m.busy} /></label>
          <label className="block text-[13px] font-medium">Comments<textarea value={comments} maxLength={2000} rows={2} onChange={e => setComments(e.target.value)} className={inputCls} data-testid={`input-doc-comments-${d.id}`} /></label>
          <div className="flex gap-2">
            <button type="button" disabled={!category || m.busy} onClick={() => void save()} className="rounded-full bg-primary px-4 py-1.5 text-[13px] font-semibold text-primary-foreground disabled:opacity-40" data-testid={`button-doc-save-${d.id}`}>Save</button>
            <button type="button" onClick={() => { setEditing(false); setCategory(d.category); setComments(d.comments ?? ""); }} className="rounded-full px-4 py-1.5 text-[13px] hover:bg-muted">Cancel</button>
          </div>
        </div>
      ) : (
        <div className="mt-2 flex flex-wrap gap-4 text-[13px]">
          <button type="button" className="inline-flex items-center gap-1 underline" onClick={() => setEditing(true)} disabled={m.busy} data-testid={`button-doc-edit-${d.id}`}><Pencil className="h-3 w-3" />Edit type or comments</button>
          <button type="button" className="inline-flex items-center gap-1 underline" onClick={() => void m.download(d.id, d.name)} aria-label={`Download ${d.name}`} data-testid={`button-doc-download-${d.id}`}><Download className="h-3 w-3" />Download</button>
          <button type="button" className="inline-flex items-center gap-1 text-destructive underline disabled:opacity-50" disabled={m.busy} onClick={() => void m.remove(d.id)} aria-label={`Delete ${d.name}`} data-testid={`button-doc-delete-${d.id}`}><Trash2 className="h-3 w-3" />Delete</button>
        </div>
      )}
    </li>
  );
}

export function StepDocuments({ draft, m }: { draft: FenceDraft; m: DocumentManager }) {
  const [category, setCategory] = useState("");
  const [comments, setComments] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const hasPlan = m.documents.some(isReadySitePlan);
  const onPath = onCapturedPath(draft);
  const pick = (file?: File) => {
    if (!file || !category) return;
    void m.upload(file, category, undefined, comments.trim());
    setComments("");
  };
  return (
    <div className="mt-7 space-y-6">
      <StepIntro>
        <li>All uploads must have a document type selected.</li>
        <li>Files are stored privately to your account. They are not checked, approved, or sent to the City.</li>
      </StepIntro>

      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full min-w-[440px] text-left text-[13px]" data-testid="table-checklist">
          <thead className="bg-muted/60 text-[12px] text-muted-foreground"><tr><th className="p-2.5">Required</th><th className="p-2.5">Attachment Type</th><th className="p-2.5">Status here</th></tr></thead>
          <tbody>
            <tr className="border-t border-border">
              <td className="p-2.5">{onPath ? "Yes, for the captured fence example" : "Project-dependent; not confirmed for your choices"}</td>
              <td className="p-2.5"><p className="font-semibold">Scaled Site Plan</p><p className="mt-0.5 text-muted-foreground">{SITE_PLAN_GUIDANCE}</p></td>
              <td className="p-2.5" data-testid="status-site-plan">{hasPlan ? <span className="inline-flex items-center gap-1 text-[hsl(158_38%_30%)]"><CheckCircle2 className="h-4 w-4" />Uploaded (not verified)</span> : <span className="inline-flex items-center gap-1 text-muted-foreground"><CircleDashed className="h-4 w-4" />Not uploaded</span>}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="text-[12px] text-muted-foreground">Choosing the Scaled Site Plan type only labels your file. It does not make the file a valid plan. Optional types observed: Construction Drawings, Stamped Site Plan, DOMI Intake Form, Exterior Building Renderings with elevations, Pre-Application Site Plan, Preliminary or Design Development Drawings, Project Narrative, Transportation Demand Management (TDM) Plan, Zoning Map, Certificate of Occupancy, Supplemental/Amended Doc/Dwg.</p>

      <section className="rounded-2xl border border-dashed border-primary/25 bg-[hsl(42_45%_93%)] p-5" data-testid="panel-fence-upload">
        <h3 className="font-display text-xl text-primary">Upload Files</h3>
        {m.auth.isLoading ? <div role="status" className="mt-3 h-10 animate-pulse rounded-lg bg-muted" />
          : !m.auth.user ? (
            <div className="mt-3 space-y-3 text-[14px]">
              <p>Log in to upload files privately. As a guest, no files are attached to this draft.</p>
              <button type="button" onClick={m.auth.login} className="rounded-full bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground" data-testid="button-docs-login">Log in to upload</button>
            </div>
          ) : (
            <div className="mt-3 space-y-4">
              <label className="block text-[13px] font-medium" htmlFor="select-new-doc-type">Document Type <span className="text-destructive">*</span></label>
              <DocTypeSelect id="select-new-doc-type" value={category} onChange={setCategory} disabled={m.busy} />
              <label className="block text-[13px] font-medium">Comments (optional)
                <textarea value={comments} maxLength={2000} rows={2} onChange={e => setComments(e.target.value)} className={inputCls} data-testid="input-new-doc-comments" />
              </label>
              <input ref={fileRef} type="file" className="sr-only" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" data-testid="input-doc-file"
                onChange={e => { pick(e.target.files?.[0]); e.target.value = ""; }} />
              <button type="button" disabled={!category || m.busy || m.query.isLoading} onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-40" data-testid="button-choose-file">
                <Upload className="h-4 w-4" />Choose file
              </button>
              {!category && <p className="text-[12px] text-muted-foreground">Pick a document type first.</p>}
              <p className="text-[12px] text-muted-foreground">PDF, JPEG, or PNG up to 10 MB. Ten files total across your building and right-of-way practice drafts.</p>
              {m.busy && <div role="status"><progress className="w-full" max={100} value={m.progress} aria-label="Upload progress" /><p className="text-[12px]">Working… {m.progress}%</p></div>}
              {m.query.isLoading && <div role="status" className="h-14 animate-pulse rounded-xl bg-muted" aria-label="Loading documents" />}
              {m.query.isError && <p role="alert" className="text-[13px]">Couldn't load your documents. <button type="button" className="underline" onClick={() => void m.query.refetch()} data-testid="button-docs-refetch">Retry list</button></p>}
              {m.error && <p role="alert" className="text-[13px] text-destructive">{m.error}</p>}
              {m.retry && !m.busy && <button type="button" onClick={() => void m.retry?.()} className="rounded-full border border-input px-4 py-2 text-sm font-semibold hover:bg-muted" data-testid="button-doc-retry">Retry upload</button>}
              {m.notice && <p role="status" className="text-[13px]">{m.notice}</p>}
              <ul className="space-y-3" data-testid="list-fence-documents">{m.documents.map(d => <DocRow key={`${d.id}:${d.category}:${d.comments ?? ""}`} d={d} m={m} />)}</ul>
              {!m.documents.length && !m.query.isLoading && <p className="text-[13px] text-muted-foreground">No building project files yet.</p>}
            </div>
          )}
      </section>
      {onPath && !hasPlan && <p className="rounded-xl bg-secondary/70 px-4 py-3 text-[13px] text-secondary-foreground" data-testid="text-finish-gate">Finish opens after a file typed Scaled Site Plan is uploaded. Category: {SITE_PLAN_CATEGORY}.</p>}
    </div>
  );
}
