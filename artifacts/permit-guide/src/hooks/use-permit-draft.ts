import { useCallback, useEffect, useRef, useState } from "react";
import { getPermitDraft, savePermitDraft, type AccountDraft } from "@workspace/api-client-react";
import { STORAGE_KEY } from "@/lib/intake";
import { restoreDraft, snapshotOf, type Saved } from "@/lib/saved-draft";

type Backup = { value: Saved; revision: number; dirty: boolean };
// Caller remounts on owner/project changes: in-flight responses can only update
// the old project and can never enter the newly selected project's state.
export function usePermitDraft(ownerId?: string, draftId?: string, isDefault = false) {
  const legacyKey = ownerId ? `${STORAGE_KEY}.account.${ownerId}` : STORAGE_KEY;
  const key = ownerId && draftId ? `${legacyKey}.project.${draftId}` : legacyKey;
  const initial = useRef<Backup | null>(null);
  if (!initial.current) {
    try {
      const raw = localStorage.getItem(key) ?? (isDefault ? localStorage.getItem(legacyKey) : null);
      const parsed = JSON.parse(raw ?? "null");
      initial.current = { value: restoreDraft(raw), revision: parsed?.revision ?? 0, dirty: parsed?.dirty === true };
    } catch { initial.current = { value: restoreDraft(null), revision: 0, dirty: false }; }
  }
  const [value, setState] = useState(initial.current.value);
  const current = useRef(value); current.current = value;
  const revision = useRef(initial.current.revision);
  const dirty = useRef(initial.current.dirty);
  const busy = useRef(false);
  const [ready, setReady] = useState(!ownerId);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [localFailed, setLocalFailed] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [choice, setChoice] = useState<{ remote: AccountDraft; browser: Saved; conflict: boolean } | null>(null);
  const [tick, setTick] = useState(0);
  const [pending, setPending] = useState(dirty.current);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  const backup = useCallback(() => {
    try {
      localStorage.setItem(key, JSON.stringify({
        ...snapshotOf(current.current), revision: revision.current, dirty: dirty.current,
      }));
      if (isDefault && key !== legacyKey) localStorage.removeItem(legacyKey);
      setLocalFailed(false);
    } catch { setLocalFailed(true); }
  }, [key, legacyKey, isDefault]);

  const setValue = useCallback((action: Saved | ((v: Saved) => Saved)) => {
    const next = typeof action === "function" ? action(current.current) : action;
    current.current = next;
    dirty.current = true;
    setPending(true); setNotice(""); setState(next);
    backup();
    setTick(t => t + 1);
  }, [backup]);

  const adopt = useCallback((remote: AccountDraft) => {
    const restored = restoreDraft(JSON.stringify(remote.snapshot));
    current.current = restored; setState(restored);
    revision.current = remote.revision; dirty.current = false;
    setPending(false); setSavedAt(remote.updatedAt); setReady(true); setChoice(null); setError("");
    backup();
    setNotice(remote.snapshot ? "Welcome back. Your account draft is ready to continue." : "");
  }, [backup]);

  const load = useCallback(async () => {
    setError("");
    try {
      const remote = await getPermitDraft(draftId ? { draftId } : undefined, { credentials: "include", cache: "no-store" });
      if (!mounted.current) return;
      if (dirty.current && revision.current !== remote.revision) {
        setChoice({ remote, browser: current.current, conflict: true }); return;
      }
      if (dirty.current) {
        setReady(true); setTick(t => t + 1); return;
      }
      let guest = restoreDraft(null);
      // Only offer an anonymous browser draft on the first visit for this account.
      try {
        if ((!draftId || isDefault) && !localStorage.getItem(key) && !localStorage.getItem(legacyKey)) guest = restoreDraft(localStorage.getItem(STORAGE_KEY));
      } catch { /* cloud remains usable without browser storage */ }
      if (Object.values(guest.draft).some(v => v.trim())) {
        setChoice({ remote, browser: guest, conflict: false }); return;
      }
      adopt(remote);
    } catch {
      if (mounted.current) setError("We couldn’t load your account draft. Retry before editing, or download the browser copy.");
    }
  }, [adopt, key, legacyKey, draftId, isDefault]);
  useEffect(() => { if (ownerId) void load(); else backup(); }, [ownerId, load, backup]);

  const save = useCallback(async (leaving = false) => {
    if (!ownerId || !ready || choice || busy.current) return;
    if (!dirty.current) { if (leaving) setNotice("Your draft is saved to your account. You can close this page and sign in later to continue."); return; }
    busy.current = true; setSaving(true); setError("");
    const sent = current.current;
    try {
      const result = await savePermitDraft({ revision: revision.current, snapshot: snapshotOf(sent) }, draftId ? { draftId } : undefined, {
        credentials: "include", headers: { "X-Requested-With": "permit-guide" },
      });
      if (!mounted.current) return;
      revision.current = result.revision;
      dirty.current = current.current !== sent;
      setPending(dirty.current); setSavedAt(result.updatedAt);
      backup();
      if (dirty.current) setTick(t => t + 1);
      else if (leaving) setNotice("Your draft is saved to your account. You can close this page and sign in later to continue.");
    } catch (e) {
      if (!mounted.current) return;
      if ((e as { status?: number }).status === 409) {
        try {
          const remote = await getPermitDraft(draftId ? { draftId } : undefined, { credentials: "include", cache: "no-store" });
          if (mounted.current) setChoice({ remote, browser: current.current, conflict: true });
        } catch { setError("A newer draft exists, but we couldn’t load it. Retry when connected."); }
      } else setError("Not saved to your account. Check your connection or sign in again, then retry. Keep this page open or download a copy.");
    } finally { busy.current = false; if (mounted.current) setSaving(false); }
  }, [ownerId, draftId, ready, choice, backup]);

  useEffect(() => {
    if (!ownerId || !ready || choice || !dirty.current || error || saving) return;
    const timer = setTimeout(() => void save(), 700);
    return () => clearTimeout(timer);
  }, [tick, ownerId, ready, choice, error, saving, save]);
  useEffect(() => {
    const beforeUnload = (e: BeforeUnloadEvent) => {
      if (ownerId && dirty.current) { e.preventDefault(); e.returnValue = ""; }
    };
    window.addEventListener("beforeunload", beforeUnload);
    return () => window.removeEventListener("beforeunload", beforeUnload);
  }, [ownerId]);

  const chooseBrowser = () => {
    if (!choice) return;
    revision.current = choice.remote.revision;
    const selected = choice.browser;
    setChoice(null); setReady(true); setError("");
    setValue(selected);
    if (!choice.conflict) { try { localStorage.removeItem(STORAGE_KEY); } catch { /* optional cleanup */ } }
  };
  return { value, setValue, ready, saving, error, localFailed, savedAt, notice, choice, pending,
    save, retry: () => ready ? void save() : void load(), chooseBrowser,
    chooseAccount: () => { if (choice) adopt(choice.remote); },
    blocked: !!ownerId && (!ready || !!choice) };
}
