import { useCallback, useEffect, useRef, useState } from "react";
import { createPermitDraft, listPermitDrafts, renamePermitDraft, type ProjectDraft } from "@workspace/api-client-react";

const writeOptions = { credentials: "include" as const, headers: { "X-Requested-With": "permit-guide" } };
export function useProjectDrafts(ownerId?: string) {
  const [projects, setProjects] = useState<ProjectDraft[]>([]);
  const [selectedId, setSelectedId] = useState<string>();
  const [loading, setLoading] = useState(!!ownerId);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [error, setError] = useState("");
  const mounted = useRef(true);
  const key = `permit.selected-project.${ownerId}`;
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const select = (id: string) => {
    if (!projects.some(p => p.id === id)) return;
    setSelectedId(id);
    try { sessionStorage.setItem(key, id); } catch { /* Selection still works without session storage. */ }
  };
  const load = useCallback(async () => {
    if (!ownerId) return;
    setLoading(true); setError("");
    try {
      const rows = await listPermitDrafts({ credentials: "include", cache: "no-store" });
      if (!mounted.current) return;
      setProjects(rows);
      let previous: string | null = null;
      try { previous = sessionStorage.getItem(key); } catch { /* optional */ }
      setSelectedId(current => rows.find(p => p.id === current || (!current && p.id === previous))?.id
        ?? rows.find(p => p.isDefault)?.id ?? rows[0]?.id);
    } catch { if (mounted.current) setError("We couldn’t load your projects. Retry when connected."); }
    finally { if (mounted.current) setLoading(false); }
  }, [ownerId, key]);
  useEffect(() => { void load(); }, [load]);

  const change = async (name: string, rename = false) => {
    if (busyRef.current || !ownerId) return false;
    const trimmed = name.trim();
    if (!trimmed || trimmed.length > 100) { setError("Use a project name between 1 and 100 characters."); return false; }
    busyRef.current = true; setBusy(true); setError("");
    try {
      // Read the current revision: renaming must not conflict with our own autosave.
      const rows = rename ? await listPermitDrafts({ credentials: "include", cache: "no-store" }) : projects;
      const current = rows.find(p => p.id === selectedId);
      if (rename && !current) throw new Error("Missing project");
      const saved = rename
        ? await renamePermitDraft(current!.id, { name: trimmed, revision: current!.revision }, writeOptions)
        : await createPermitDraft({ name: trimmed }, writeOptions);
      if (!mounted.current) return false;
      setProjects(old => [...old.filter(p => p.id !== saved.id), saved]);
      setSelectedId(saved.id);
      try { sessionStorage.setItem(key, saved.id); } catch { /* optional */ }
      return true;
    } catch { if (mounted.current) setError("The project could not be changed. Retry or refresh the project list if it changed elsewhere."); return false; }
    finally { busyRef.current = false; if (mounted.current) setBusy(false); }
  };
  return { projects, selected: projects.find(p => p.id === selectedId), select, loading, busy, error, load,
    create: (name: string) => change(name), rename: (name: string) => change(name, true) };
}
