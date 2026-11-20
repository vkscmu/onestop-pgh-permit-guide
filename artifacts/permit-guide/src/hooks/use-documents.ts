import { useEffect, useRef, useState } from "react";
import { useAuth } from "@workspace/replit-auth-web";
import { useQueryClient } from "@tanstack/react-query";
import {
  useListDocuments, requestDocumentUpload, completeDocumentUpload, deleteDocument,
  type DocumentInput,
} from "@workspace/api-client-react";

const writeOptions = { credentials: "include" as const, headers: { "X-Requested-With": "permit-guide" } };
function message(error: unknown) {
  const data = (error as { data?: { error?: string } })?.data;
  return data?.error ?? (error instanceof Error ? error.message : "Please try again.");
}
export function useDocuments() {
  const auth = useAuth();
  const queryClient = useQueryClient();
  const query = useListDocuments({ query: { queryKey: ["documents", auth.user?.id], enabled: !!auth.user && !auth.isLoading, retry: false }, request: { credentials: "include" } });
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const xhrRef = useRef<XMLHttpRequest | null>(null);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [retryFile, setRetryFile] = useState<{ file: File; category: DocumentInput["category"]; id?: string } | null>(null);
  useEffect(() => () => xhrRef.current?.abort(), []);
  const documents = !auth.isLoading && auth.user ? query.data ?? [] : [];
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["documents", auth.user?.id] });
  const upload = async (file: File, category: DocumentInput["category"], previousId?: string) => {
    if (busyRef.current || !auth.user) return;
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
      const reservation = await requestDocumentUpload({ name: file.name, size: file.size, contentType, category }, writeOptions);
      id = reservation.id;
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
      await completeDocumentUpload(id, writeOptions);
      await refresh();
      setNotice(`${file.name} uploaded privately. It has not been submitted or approved.`);
    } catch (e) {
      setError(message(e)); setRetryFile({ file, category, id });
    } finally { xhrRef.current = null; busyRef.current = false; setBusy(false); }
  };
  const remove = async (id: string) => {
    if (busyRef.current || !window.confirm("Permanently delete this supporting document? Your form and chat will stay.")) return;
    busyRef.current = true; setBusy(true); setError(""); setNotice("");
    try { await deleteDocument(id, writeOptions); await refresh(); setNotice("Document removed."); }
    catch (e) { setError(message(e)); }
    finally { busyRef.current = false; setBusy(false); }
  };
  const download = async (id: string, name: string) => {
    setError("");
    try {
      const res = await fetch(`/api/documents/${encodeURIComponent(id)}/download`, { credentials: "include", cache: "no-store" });
      if (!res.ok) throw new Error("The document could not be downloaded. Log in again if your session expired.");
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a"); a.href = url; a.download = name; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
    } catch (e) { setError(message(e)); }
  };
  return { auth, documents, busy, progress, error, notice, upload, remove, download, query,
    retry: retryFile ? () => upload(retryFile.file, retryFile.category, retryFile.id) : null };
}
export type DocumentManager = ReturnType<typeof useDocuments>;
