import { Fragment, useState } from "react";
import { Check, Pencil, Plus, Trash2, X } from "lucide-react";
import { STATES, type CoApplicant } from "@/lib/fence";
import { Field, StepIntro, inputCls, type StepProps } from "./controls";

const emailOk = (e: string) => !e || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

function CoApplicantGrid({ rows, onChange }: { rows: CoApplicant[]; onChange: (rows: CoApplicant[]) => void }) {
  const [editing, setEditing] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", email: "" });
  const start = (r?: CoApplicant) => { setEditing(r?.id ?? "new"); setForm({ name: r?.name ?? "", email: r?.email ?? "" }); };
  const valid = form.name.trim() && emailOk(form.email.trim());
  const save = () => {
    if (!valid) return;
    const row = { name: form.name.trim(), email: form.email.trim() };
    onChange(editing === "new" ? [...rows, { id: `co-${Date.now().toString(36)}`, ...row }] : rows.map(r => r.id === editing ? { ...r, ...row } : r));
    setEditing(null);
  };
  const editor = (
    <tr className="bg-secondary/40">
      <td className="p-2"><input aria-label="Co-applicant name" value={form.name} maxLength={120} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} className={inputCls + " mt-0"} data-testid="input-coapp-name" autoFocus /></td>
      <td className="p-2"><input aria-label="Co-applicant email address" type="email" value={form.email} maxLength={200} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} className={inputCls + " mt-0"} data-testid="input-coapp-email" />
        {!emailOk(form.email.trim()) && <p className="mt-1 text-[12px] text-destructive">Enter a valid email or leave it blank.</p>}</td>
      <td className="whitespace-nowrap p-2 text-right">
        <button type="button" onClick={save} disabled={!valid} className="rounded-full p-2 text-primary hover:bg-muted disabled:opacity-40" aria-label="Save co-applicant" data-testid="button-coapp-save"><Check className="h-4 w-4" /></button>
        <button type="button" onClick={() => setEditing(null)} className="rounded-full p-2 hover:bg-muted" aria-label="Cancel" data-testid="button-coapp-cancel"><X className="h-4 w-4" /></button>
      </td>
    </tr>
  );
  return (
    <div className="mt-2 overflow-x-auto rounded-xl border border-border">
      <table className="w-full min-w-[480px] text-left text-[14px]" data-testid="grid-coapplicants">
        <thead className="bg-muted/60 text-[12px] text-muted-foreground"><tr><th className="p-2.5 font-semibold">Name</th><th className="p-2.5 font-semibold">Email Address</th><th className="p-2.5"><span className="sr-only">Actions</span></th></tr></thead>
        <tbody className="divide-y divide-border">
          {rows.map(r => editing === r.id ? <Fragment key={r.id}>{editor}</Fragment> : (
            <tr key={r.id} data-testid={`row-coapp-${r.id}`}>
              <td className="break-words p-2.5">{r.name}</td><td className="break-all p-2.5">{r.email || <span className="text-muted-foreground">None</span>}</td>
              <td className="whitespace-nowrap p-2 text-right">
                <button type="button" onClick={() => start(r)} disabled={!!editing} className="rounded-full p-2 hover:bg-muted disabled:opacity-40" aria-label={`Edit ${r.name}`} data-testid={`button-coapp-edit-${r.id}`}><Pencil className="h-4 w-4" /></button>
                <button type="button" onClick={() => onChange(rows.filter(x => x.id !== r.id))} disabled={!!editing} className="rounded-full p-2 text-destructive hover:bg-muted disabled:opacity-40" aria-label={`Delete ${r.name}`} data-testid={`button-coapp-delete-${r.id}`}><Trash2 className="h-4 w-4" /></button>
              </td>
            </tr>
          ))}
          {editing === "new" && editor}
          {!rows.length && editing !== "new" && <tr><td colSpan={3} className="p-4 text-center text-[13px] text-muted-foreground">No co-applicants. That's fine if you're applying alone.</td></tr>}
        </tbody>
      </table>
      <div className="border-t border-border p-2">
        <button type="button" onClick={() => start()} disabled={!!editing} className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-semibold text-primary hover:bg-muted disabled:opacity-40" data-testid="button-coapp-add"><Plus className="h-4 w-4" />Add co-applicant</button>
      </div>
    </div>
  );
}

export function StepApplication({ draft, set, ask }: StepProps) {
  return (
    <div className="mt-7 space-y-7">
      <StepIntro><li>Use fictional names and example.com emails. This practice draft is never sent to the City.</li></StepIntro>
      <Field id="coapplicants" label="Co-Applicants" onAsk={() => ask("Co-Applicants")}>
        <CoApplicantGrid rows={draft.coApplicants} onChange={coApplicants => set({ coApplicants })} />
      </Field>
      <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-input bg-card px-4 py-3 text-[14px] font-medium">
        <input type="checkbox" checked={draft.lessee} onChange={e => set({ lessee: e.target.checked })} className="h-4 w-4 accent-[hsl(218_58%_20%)]" data-testid="checkbox-lessee" />
        Click to add lessee to application
      </label>
      {draft.lessee && (
        <div className="grid gap-5 border-l-2 border-accent/70 pl-4 sm:grid-cols-2" data-testid="panel-lessee">
          {([["lessee-name", "Lessee Name", "lesseeName"], ["lessee-address", "Lessee Address", "lesseeAddress"], ["lessee-city", "Lessee City", "lesseeCity"]] as const).map(([id, label, key]) => (
            <div key={id} className={id === "lessee-address" ? "sm:col-span-2" : ""}>
              <Field id={id} label={label} onAsk={() => ask(label)}>
                <input id={`fx-${id}`} value={draft[key]} maxLength={200} onChange={e => set({ [key]: e.target.value })} className={inputCls} data-testid={`input-${id}`} />
              </Field>
            </div>
          ))}
          <Field id="lessee-state" label="Lessee State" required onAsk={() => ask("Lessee State")}>
            <select id="fx-lessee-state" value={draft.lesseeState} onChange={e => set({ lesseeState: e.target.value })} className={inputCls} data-testid="select-lessee-state">
              <option value="">(No selection)</option>
              {STATES.map(s => <option key={s}>{s}</option>)}
            </select>
          </Field>
          <Field id="lessee-zip" label="Lessee Zip Code" onAsk={() => ask("Lessee Zip Code")}>
            <input id="fx-lessee-zip" inputMode="numeric" value={draft.lesseeZip} maxLength={10} onChange={e => set({ lesseeZip: e.target.value })} className={inputCls} data-testid="input-lessee-zip" />
          </Field>
          <p className="text-[12px] text-muted-foreground sm:col-span-2">Turning the lessee box off hides these fields but keeps what you typed.</p>
        </div>
      )}
    </div>
  );
}
