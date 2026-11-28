import { useCallback, useEffect, useRef, useState } from "react";
import { getWorkflowDraft, saveWorkflowDraft, type WorkflowDraftEnvelope } from "@workspace/api-client-react";
import { emptyWorkflowDraft, type WorkflowDraft, type WorkflowId } from "@workspace/permit-workflows";
import { guestKey, importMarkerKey, isEmptyDraft, parseDraft, writeOptions } from "@/lib/workflow";
import { WORKFLOWS, validWorkflowDraft } from "@workspace/permit-workflows";

type Status = "loading" | "ready" | "load-error";
export interface Conflict { remote: WorkflowDraftEnvelope }

const statusOf = (e: unknown) => (e as { status?: number })?.status ?? 0;
function readLocal(key: string) { try { return localStorage.getItem(key); } catch { return null; } }
function writeLocal(key: string, value: string) { try { localStorage.setItem(key, value); return true; } catch { return false; } }

/**
 * One workflow draft for one owner+project (account) or this browser (guest).
 * Account saves use workflow-specific compare-and-swap revisions; a 409 never silently replaces either copy.
 * The component using this hook must be keyed by owner/project/workflow so state never crosses scopes.
 */
export function useWorkflowDraft(workflow: WorkflowId, ownerId: string | null, draftId?: string) {
  const account = !!ownerId && !!draftId;
  const [guestInitial] = useState(() => account ? null : parseDraft(workflow, readLocal(guestKey(workflow))));
  const [draft, setDraftState] = useState<WorkflowDraft>(() => guestInitial ?? emptyWorkflowDraft());
  const [status, setStatus] = useState<Status>(account ? "loading" : "ready");
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState<Conflict | null>(null);
  const [importOffer, setImportOffer] = useState<WorkflowDraft | null>(null);
  const [importKind, setImportKind] = useState<"guest" | "recovery">("guest");
  const [localFailed, setLocalFailed] = useState(false);
  const [offline, setOffline] = useState(() => typeof navigator !== "undefined" && navigator.onLine === false);
  const [notice, setNotice] = useState("");

  const draftRef = useRef(draft);
  const revisionRef = useRef(0);
  const dirtyRef = useRef(false);
  const savingRef = useRef(false);
  const readyRef = useRef(!account);
  const conflictRef = useRef(false);
  const mounted = useRef(true);
  const abortRef = useRef<AbortController | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const unloadSave = useRef<(() => void) | null>(null);
  const recoveryKey = `permit.workflow.recovery.${workflow}.${ownerId}.${draftId}`;
  const remember = (value: WorkflowDraft | null) => {
    if (!account) return;
    try {
      if (value) sessionStorage.setItem(recoveryKey, JSON.stringify(value));
      else sessionStorage.removeItem(recoveryKey);
    } catch { setLocalFailed(true); }
  };
  unloadSave.current = account ? () => {
    if (!readyRef.current || conflictRef.current || !dirtyRef.current || savingRef.current) return;
    void saveWorkflowDraft(workflow, { revision: revisionRef.current, draft: draftRef.current }, { draftId: draftId! }, { ...writeOptions, keepalive: true }).catch(() => undefined);
  } : null;
  useEffect(() => {
    if (!account) return;
    const warn = (e: BeforeUnloadEvent) => {
      if (dirtyRef.current || savingRef.current || conflictRef.current) { e.preventDefault(); e.returnValue = ""; }
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [account]);

  useEffect(() => {
    mounted.current = true;
    const on = () => setOffline(false), off = () => setOffline(true);
    window.addEventListener("online", on); window.addEventListener("offline", off);
    return () => {
      mounted.current = false;
      // Best-effort delivery; the synchronously stored session copy also protects
      // edits typed while an earlier save is still in flight.
      if (unloadSave.current) unloadSave.current();
      else abortRef.current?.abort();
      if (timer.current) clearTimeout(timer.current);
      window.removeEventListener("online", on); window.removeEventListener("offline", off);
    };
  }, []);

  const load = useCallback(async () => {
    if (!account) return;
    abortRef.current?.abort();
    const ac = new AbortController(); abortRef.current = ac;
    readyRef.current = false; setStatus("loading"); setError("");
    try {
      const env = await getWorkflowDraft(workflow, { draftId: draftId! }, { credentials: "include", cache: "no-store", signal: ac.signal });
      if (!mounted.current || ac.signal.aborted) return;
      const remote = validWorkflowDraft(WORKFLOWS[workflow], env.draft) ? env.draft : null;
      if (env.draft && !remote) {
        // Fail closed: never present (or autosave) an empty form over unreadable saved data.
        setStatus("load-error");
        setError("The saved answers for this application could not be read. Nothing was changed. Retry, or contact support before editing.");
        return;
      }
      const next = remote ?? emptyWorkflowDraft();
      revisionRef.current = env.revision;
      draftRef.current = next; setDraftState(next);
      dirtyRef.current = false; setDirty(false);
      setSavedAt(env.updatedAt);
      readyRef.current = true; setStatus("ready");
      let recovery: WorkflowDraft | null = null;
      try { recovery = parseDraft(workflow, sessionStorage.getItem(recoveryKey)); } catch { /* Storage may be disabled. */ }
      if (recovery && JSON.stringify(recovery) !== JSON.stringify(next)) {
        setImportKind("recovery"); setImportOffer(recovery);
        return; // Never overwrite a remote copy automatically after an interrupted save.
      }
      remember(null);
      // Offer (never auto-apply) a guest browser draft once per owner/project/workflow.
      const guestRaw = readLocal(guestKey(workflow));
      const guest = parseDraft(workflow, guestRaw);
      if (guest && !isEmptyDraft(guest) && readLocal(importMarkerKey(workflow, ownerId!, draftId!)) !== guestRaw) {
        setImportKind("guest"); setImportOffer(guest);
      }
    } catch (e) {
      if (!mounted.current || ac.signal.aborted) return;
      setStatus("load-error");
      setError(statusOf(e) === 401 ? "Your sign-in expired. Sign in again to load this project." : "We couldn’t load this application from your account. Nothing has been changed.");
    }
  }, [account, workflow, draftId, ownerId]);
  useEffect(() => { void load(); }, [load]);

  const flush = useCallback(async (overrideRevision?: number) => {
    if (!account || !readyRef.current || savingRef.current || conflictRef.current) return;
    if (!dirtyRef.current && overrideRevision === undefined) return;
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    const sent = draftRef.current;
    const revision = overrideRevision ?? revisionRef.current;
    const ac = new AbortController(); abortRef.current = ac;
    savingRef.current = true; setSaving(true); setError("");
    try {
      const env = await saveWorkflowDraft(workflow, { revision, draft: sent }, { draftId: draftId! }, { ...writeOptions, signal: ac.signal });
      if (!mounted.current || ac.signal.aborted) return;
      revisionRef.current = env.revision; setSavedAt(env.updatedAt ?? new Date().toISOString());
      if (draftRef.current === sent) { dirtyRef.current = false; setDirty(false); remember(null); }
    } catch (e) {
      if (!mounted.current || ac.signal.aborted) return;
      if (statusOf(e) === 409) {
        conflictRef.current = true;
        try {
          const remote = await getWorkflowDraft(workflow, { draftId: draftId! }, { credentials: "include", cache: "no-store" });
          if (mounted.current) setConflict({ remote });
        } catch {
          if (mounted.current) setConflict({ remote: { revision: -1, draft: null, updatedAt: null } });
        }
      } else setError(statusOf(e) === 401 ? "Your sign-in expired. Sign in again, then retry saving." : "Your latest answers are not saved to your account yet.");
    } finally {
      if (mounted.current) { savingRef.current = false; setSaving(false); }
    }
    // Keep saving if the resident typed while the request was in flight.
    if (mounted.current && dirtyRef.current && !conflictRef.current && draftRef.current !== sent) schedule();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account, workflow, draftId]);

  const schedule = useCallback(() => {
    if (!account || !readyRef.current) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { timer.current = null; void flush(); }, 900);
  }, [account, flush]);

  const setDraft = useCallback((fn: (d: WorkflowDraft) => WorkflowDraft) => {
    // Never write anything (including an empty draft) before the account copy has loaded.
    if (!readyRef.current || conflictRef.current) return;
    const next = fn(draftRef.current);
    draftRef.current = next; setDraftState(next);
    if (account) { remember(next); dirtyRef.current = true; setDirty(true); schedule(); }
    else {
      const ok = writeLocal(guestKey(workflow), JSON.stringify(next));
      setLocalFailed(!ok); if (ok) setSavedAt(new Date().toISOString());
    }
  }, [account, schedule, workflow]);

  const markImportHandled = (raw: string | null) => { if (raw !== null) writeLocal(importMarkerKey(workflow, ownerId!, draftId!), raw); };
  const acceptImport = () => {
    if (!importOffer) return;
    if (importKind === "guest") markImportHandled(readLocal(guestKey(workflow)));
    setImportOffer(null);
    setDraft(() => importOffer);
    setNotice("The selected browser copy is being saved as this project’s application answers. Supporting files did not change.");
  };
  const declineImport = () => {
    if (importKind === "guest") markImportHandled(readLocal(guestKey(workflow)));
    else remember(null);
    setImportOffer(null);
    setNotice(importKind === "recovery" ? "Kept the account copy and discarded this tab’s unsaved recovery copy." : "Kept the account copy. The guest draft was left untouched and will not be offered again for this project.");
  };

  const resolveConflict = (choice: "reload" | "overwrite") => {
    const c = conflict; if (!c) return;
    if (choice === "reload") {
      conflictRef.current = false; setConflict(null);
      if (c.remote.revision < 0) { void load(); return; }
      if (c.remote.draft && !validWorkflowDraft(WORKFLOWS[workflow], c.remote.draft)) {
        readyRef.current = false; setStatus("load-error");
        setError("The saved account version could not be read. Your recovery copy was kept; nothing was overwritten.");
        return;
      }
      const remote = validWorkflowDraft(WORKFLOWS[workflow], c.remote.draft) ? c.remote.draft : emptyWorkflowDraft();
      revisionRef.current = c.remote.revision;
      draftRef.current = remote; setDraftState(remote);
      dirtyRef.current = false; setDirty(false); setSavedAt(c.remote.updatedAt);
      remember(null);
      setNotice("Loaded the newer account copy. Your unsaved edits in this tab were discarded.");
    } else {
      if (c.remote.revision < 0) return;
      conflictRef.current = false; setConflict(null);
      dirtyRef.current = true; setDirty(true);
      setNotice("Saving this tab’s answers over the other version.");
      void flush(c.remote.revision);
    }
  };

  /** Clears answers for this application only, then saves immediately with the current revision. */
  const reset = () => {
    setDraft(() => emptyWorkflowDraft());
    if (account) {
      // A reset must not bring the old guest copy back on the next load.
      const raw = readLocal(guestKey(workflow)); if (raw) markImportHandled(raw);
      void flush();
    }
    setNotice("Answers for this application were cleared. Supporting files, other applications and helper chat were kept.");
  };

  const busy = account && (status !== "ready" || saving || dirty || !!conflict || !!importOffer);
  return {
    account, draft, setDraft, status, saving, dirty, savedAt, error, conflict, importOffer, importKind, localFailed, offline, notice, busy,
    load, retry: () => void (status === "load-error" ? load() : flush()), saveNow: () => void flush(),
    acceptImport, declineImport, resolveConflict, reset, dismissNotice: () => setNotice(""),
  };
}
export type WorkflowDraftManager = ReturnType<typeof useWorkflowDraft>;
