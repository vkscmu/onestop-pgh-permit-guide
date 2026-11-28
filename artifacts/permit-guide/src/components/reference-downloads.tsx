import { useMemo, useState } from "react";
import { Download, FileJson, FileText, Loader2 } from "lucide-react";
import type { ReferencePacket } from "@/lib/reference-export";
import { referenceHeading } from "@/lib/reference-export";
import { downloadReferenceJson, downloadReferencePdf, referenceFontLicenseUrl } from "@/lib/reference/download";
import { cn } from "@/lib/utils";

export function ReferenceDownloads({ packet, compact = false, disabled = false, disabledReason }: {
  packet: ReferencePacket; compact?: boolean; disabled?: boolean; disabledReason?: string;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Keep the PDF and JSON timestamp paired until answers/attachment state change.
  const fingerprint = JSON.stringify({ ...packet, generatedAt: "" });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const snapshot = useMemo(() => packet, [fingerprint]);
  const pdf = async () => {
    if (pending || disabled) return;
    setPending(true); setError(null);
    try { await downloadReferencePdf(snapshot); }
    catch { setError("The PDF could not be created. Try again, or download the JSON to keep your exact answers."); }
    finally { setPending(false); }
  };
  const json = () => {
    if (disabled || pending) return;
    setError(null);
    try { downloadReferenceJson(snapshot); }
    catch { setError("The JSON could not be downloaded. Please allow downloads in your browser and try again."); }
  };
  return (
    <section className={cn("no-print min-w-0", !compact && "rounded-2xl border border-border bg-card p-5")} aria-label="Download your reference files" data-testid="reference-downloads">
      <p className="flex items-center gap-2 text-sm font-semibold text-primary"><Download className="h-4 w-4" />Your PDF & JSON reference</p>
      {snapshot.projectName && <p className="mt-2 break-words text-sm font-semibold text-primary" data-testid="reference-project-heading">{referenceHeading(snapshot)}</p>}
      <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">{compact ? "Current answers, including blanks. Not submitted." : "The PDF lists field labels and your answers for copying into the official portal. The JSON contains the same reference data. Incomplete drafts can be downloaded."}</p>
      <div className="mt-3 flex flex-wrap gap-2" aria-busy={pending}>
        <button type="button" onClick={() => void pdf()} disabled={disabled || pending} className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2.5 text-[13px] font-semibold text-primary-foreground disabled:opacity-40" data-testid="button-reference-pdf">
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}{pending ? "Creating PDF…" : "Download PDF"}
        </button>
        <button type="button" onClick={json} disabled={disabled || pending} className="inline-flex items-center gap-1.5 rounded-full border border-input px-4 py-2.5 text-[13px] font-semibold text-primary hover:bg-muted disabled:opacity-40" data-testid="button-reference-json"><FileJson className="h-4 w-4" />Download JSON</button>
      </div>
      {disabled && disabledReason && <p className="mt-2 text-[12px] text-muted-foreground">{disabledReason}</p>}
      {(snapshot.documentsStatus === "loading" || snapshot.documentsStatus === "unavailable") && <p className="mt-2 text-[12px] text-secondary-foreground">Attachment metadata may be incomplete. This is noted in both files; supporting file contents are not embedded.</p>}
      <p className="mt-3 text-[12px] leading-relaxed text-muted-foreground">Upload these only if the official portal accepts them. JSON import compatibility is unconfirmed. Neither file submits an application. Files may contain personal information; share carefully.</p>
      {!compact && <a href={referenceFontLicenseUrl} target="_blank" rel="noreferrer" className="mt-2 inline-block text-[11px] text-muted-foreground underline">PDF font license</a>}
      {error && <p role="alert" className="mt-2 text-[13px] text-destructive">{error}</p>}
    </section>
  );
}
