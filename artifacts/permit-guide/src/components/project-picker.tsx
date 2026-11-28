import { useState } from "react";
import type { useProjectDrafts } from "@/hooks/use-project-drafts";

export function ProjectPicker({ manager: m, disabled, onRenamed, title = "Your right-of-way projects" }: {
  manager: ReturnType<typeof useProjectDrafts>; disabled: boolean; onRenamed: () => void; title?: string;
}) {
  const [mode, setMode] = useState<"new" | "rename" | null>(null);
  const [name, setName] = useState("");
  const locked = disabled || m.busy || m.loading;
  return <section aria-label="Project drafts" className="no-print rounded-xl border border-border bg-card p-4">
    <h2 className="font-semibold text-primary">{title}</h2>
    <p className="mt-1 text-sm text-muted-foreground">Each named project keeps its own answers and private supporting files. Nothing is submitted to the City.</p>
    <div className="mt-3 flex flex-wrap items-center gap-3">
      <label htmlFor="project-draft" className="text-sm font-medium">Current project</label>
      <select id="project-draft" data-testid="select-project-draft" value={m.selected?.id ?? ""} disabled={locked || !!mode}
        onChange={e => m.select(e.target.value)} className="max-w-full rounded-md border border-input bg-background px-3 py-2 text-sm disabled:opacity-50">
        {m.projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
      <button type="button" disabled={locked} onClick={() => { setMode("new"); setName(""); }} className="text-sm font-semibold underline disabled:opacity-50" data-testid="button-new-project">New project</button>
      <button type="button" disabled={locked} onClick={() => { setMode("rename"); setName(m.selected?.name ?? ""); }} className="text-sm underline disabled:opacity-50" data-testid="button-rename-project">Rename project</button>
      <button type="button" disabled={locked || !!mode} onClick={() => void m.load()} className="text-sm underline disabled:opacity-50">Refresh projects</button>
    </div>
    {disabled && <p className="mt-2 text-xs text-muted-foreground">Finish saving answers or uploading files, resolve any draft choice, and close the helper before changing projects.</p>}
    {mode && <form className="mt-3 flex flex-wrap items-center gap-2" onSubmit={async e => {
      e.preventDefault();
      const ok = await (mode === "new" ? m.create(name) : m.rename(name));
      if (ok) { if (mode === "rename") onRenamed(); setMode(null); }
    }}>
      <label htmlFor="project-name" className="text-sm">{mode === "new" ? "New project name" : "Project name"}</label>
      <input autoFocus id="project-name" data-testid="input-project-name" maxLength={100} required value={name} onChange={e => setName(e.target.value)} disabled={locked} className="max-w-full rounded-md border border-input bg-background px-3 py-2 text-sm" />
      <button type="submit" disabled={locked || !name.trim()} className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50" data-testid="button-confirm-project">{m.busy ? "Saving…" : mode === "new" ? "Create project" : "Save name"}</button>
      <button type="button" disabled={m.busy} onClick={() => setMode(null)} className="text-sm underline">Cancel</button>
    </form>}
    {m.error && <p role="alert" className="mt-2 text-sm text-destructive">{m.error}</p>}
  </section>;
}
