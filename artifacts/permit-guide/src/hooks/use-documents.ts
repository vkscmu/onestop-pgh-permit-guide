import { useEffect, useRef, useState } from "react";
import { useAuth } from "@workspace/replit-auth-web";
import type { WorkflowId } from "@workspace/permit-workflows";
import { useQueryClient } from "@tanstack/react-query";
import {
  useListDocuments, requestDocumentUpload, completeDocumentUpload, deleteDocument,
  updateDocumentMetadata,
  type DocumentInput,
} from "@workspace/api-client-react";

const writeOptions = { credentials: "include" as const, headers: { "X-Requested-With": "permit-guide" } };
function message(error: unknown) {
  const data = (error as { data?: { error?: string } })?.data;
  return data?.error ?? (error instanceof Error ? error.message : "Please try again.");
}
export function useDocuments(workflow: "right-of-way" | "fence" | WorkflowId = "right-of-way", draftId?: string) {
  const auth = useAuth();
  const queryClient = useQueryClient();
  const queryKey = ["documents", auth.user?.id, draftId ?? "default"];
  const query = useListDocuments(draftId ? { draftId } : undefined, { query: { queryKey, enabled: !!auth.user && !auth.isLoading, retry: false, staleTime: 0, refetchOnWindowFocus: true }, request: { credentials: "include", cache: "no-store" } });
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const xhrRef = useRef<XMLHttpRequest | null>(null);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [retryFile, setRetryFile] = useState<{ file: File; category: DocumentInput["category"]; comments: string; id?: string } | null>(null);
  const owner = `${auth.user?.id ?? "guest"}:${draftId ?? "default"}:${workflow}`;
  const ownerRef = useRef(owner);
  const epoch = useRef(0);
  ownerRef.current = owner;
  useEffect(() => {
    ownerRef.current = owner;
    epoch.current++;
    xhrRef.current?.abort();
    xhrRef.current = null;
    busyRef.current = false;
    setBusy(false); setProgress(0); setError(""); setNotice(""); setRetryFile(null);
    return () => { ownerRef.current = ""; xhrRef.current?.abort(); };
  }, [owner]);
  const documents = !auth.isLoading && auth.user
    ? (query.data ?? []).filter(d => (d.workflow ?? "right-of-way") === workflow && (!draftId || d.draftId === draftId)) : [];
  const refresh = () => queryClient.invalidateQueries({ queryKey });
  const upload = async (file: File, category: DocumentInput["category"], previousId?: string, comments = "") => {
    if (busyRef.current || !auth.user) return;
    const currentOwner = owner;
    const version = epoch.current;
    const current = () => ownerRef.current === currentOwner && epoch.current === version;
    setError(""); setNotice("");
    const contentType = /\.pdf$/i.test(file.name) ? "application/pdf"
      : /\.png$/i.test(file.name) ? "image/png" : /\.jpe?g$/i.test(file.name) ? "image/jpeg" : null;
    if (!contentType || (file.type && file.type !== contentType) || file.size <= 0 || file.size > 10 * 1024 * 1024 || file.name.length > 200) {
      setError("Choose a nonempty PDF, JPEG, or PNG up to 10 MB, with a filename under 201 characters."); return;
    }
    busyRef.current = true; setBusy(true); setProgress(0);
    let id = previousId;
    setRetryFile(null);
    try {
      if (previousId) {
        try { await deleteDocument(previousId, writeOptions); }
        catch (e) { if ((e as { status?: number }).status !== 404) throw e; }
        id = undefined;
      }
      const reservation = await requestDocumentUpload({ name: file.name, size: file.size, contentType, category, comments, workflow, ...(draftId ? { draftId } : {}) }, writeOptions);
      id = reservation.id;
      if (!current()) return;
      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest(); xhrRef.current = xhr;
        xhr.open("PUT", reservation.uploadUrl);
        xhr.setRequestHeader("Content-Type", contentType);
        xhr.timeout = 120_000;
        xhr.upload.onprogress = e => { if (e.lengthComputable) setProgress(Math.round(e.loaded / e.total * 100)); };
        xhr.onload = () => xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error("The upload did not finish. Retry the file."));
        xhr.onerror = () => reject(new Error("The connection was interrupted. Retry when you are online."));
        xhr.ontimeout = () => reject(new Error("The upload timed out. Please retry."));
        xhr.onabort = () => reject(new Error("Upload cancelled."));
        xhr.send(file);
      });
      if (!current()) return;
      await completeDocumentUpload(id, writeOptions);
      await refresh();
      if (current()) setNotice(`${file.name} uploaded privately. It has not been submitted or approved.`);
    } catch (e) {
      if (current()) { setError(message(e)); setRetryFile({ file, category, comments, id }); }
    } finally { if (current()) { xhrRef.current = null; busyRef.current = false; setBusy(false); } }
  };
  const remove = async (id: string) => {
    if (busyRef.current || !window.confirm("Permanently delete this supporting document? Your form and chat will stay.")) return;
    const version = epoch.current;
    const current = () => ownerRef.current === owner && epoch.current === version;
    busyRef.current = true; setBusy(true); setError(""); setNotice("");
    try { await deleteDocument(id, writeOptions); await refresh(); if (current()) setNotice("Document removed."); }
    catch (e) { if (current()) setError(message(e)); }
    finally { if (current()) { busyRef.current = false; setBusy(false); } }
  };
  const updateMetadata = async (id: string, category: string, comments: string) => {
    if (busyRef.current || !auth.user) return false;
    const version = epoch.current;
    const current = () => ownerRef.current === owner && epoch.current === version;
    busyRef.current = true; setBusy(true); setError(""); setNotice("");
    try {
      await updateDocumentMetadata(id, { category, comments }, writeOptions);
      await refresh();
      if (current()) setNotice("Document type and comments saved. The file remains unverified.");
      return current();
    } catch (e) { if (current()) setError(message(e)); return false; }
    finally { if (current()) { busyRef.current = false; setBusy(false); } }
  };
  const download = async (id: string, name: string) => {
    const version = epoch.current;
    const current = () => ownerRef.current === owner && epoch.current === version;
    setError("");
    try {
      const res = await fetch(`/api/documents/${encodeURIComponent(id)}/download`, { credentials: "include", cache: "no-store" });
      if (!res.ok) throw new Error("The document could not be downloaded. Log in again if your session expired.");
      const blob = await res.blob();
      if (!current()) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a"); a.href = url; a.download = name; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
    } catch (e) { if (current()) setError(message(e)); }
  };
  return { auth, documents, busy, progress, error, notice, upload, remove, download, updateMetadata, query,
    retry: retryFile ? () => upload(retryFile.file, retryFile.category, retryFile.id, retryFile.comments) : null };
}
export type DocumentManager = ReturnType<typeof useDocuments>;
