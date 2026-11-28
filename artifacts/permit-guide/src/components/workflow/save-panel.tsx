import { CloudOff, Loader2, LogIn, RefreshCw } from "lucide-react";
import type { WorkflowDraftManager } from "@/hooks/use-workflow-draft";
import { displayAnswer } from "@/lib/workflow";
import type { WorkflowDraft } from "@workspace/permit-workflows";

const preview = (d: WorkflowDraft | null) => {
  if (!d) return "No answers saved";
  const vals = Object.values(d.answers).map(displayAnswer).filter(Boolean);
  return vals.length ? `${vals.length} answer${vals.length === 1 ? "" : "s"} · ${vals[0].slice(0, 60)}` : "No answers";
};

/** Save/resume status for account or guest, with explicit conflict and import choices. */
export function WorkflowSavePanel({ m, signedIn, onLogin }: { m: WorkflowDraftManager; signedIn: boolean; onLogin: () => void }) {
  const status = !m.account ? (m.localFailed ? "Browser saving is unavailable. Download a reference before leaving." : m.savedAt ? "Guest draft saved in this browser." : "Guest draft · saves in this browser as you type.")
    : m.status === "loading" ? "Loading this application from your account…"
      : m.status === "load-error" ? "Not loaded."
        : m.conflict ? "Choose a version before continuing."
          : m.saving ? "Saving to your account…"
            : m.dirty ? "Changes not saved yet…"
              : m.savedAt ? `Saved to your account · ${new Date(m.savedAt).toLocaleString()}` : "Nothing saved yet. Your first answer will save to this project.";
  return <section aria-label="Save and resume" className="rounded-2xl border border-border bg-card p-4 text-[13.5px]" data-testid="panel-workflow-save">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="flex items-center gap-2 font-medium text-primary" role="status" data-testid="status-workflow-save">
        {(m.saving || m.status === "loading") && <Loader2 className="h-3.5 w-3.5 animate-spin" />}{status}
      </p>
      {!signedIn && <button type="button" onClick={onLogin} className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3.5 py-1.5 text-[13px] font-semibold text-primary-foreground" data-testid="button-workflow-login"><LogIn className="h-3.5 w-3.5" />Sign in to save projects</button>}
      {m.account && m.dirty && !m.saving && !m.conflict && <button type="button" onClick={m.saveNow} className="text-[13px] font-semibold underline" data-testid="button-workflow-save-now">Save now</button>}
    </div>
    {m.offline && <p className="mt-2 flex items-center gap-1.5 text-secondary-foreground" data-testid="text-offline"><CloudOff className="h-3.5 w-3.5" />You appear to be offline. Changes stay in this tab until you reconnect and retry.</p>}
    {m.account && m.localFailed && <p role="alert" className="mt-2 text-destructive">This browser could not keep a recovery copy. Wait for “Saved to your account” before leaving, or download your reference.</p>}
    {m.notice && <p role="status" className="mt-2 text-primary" data-testid="text-workflow-notice">{m.notice} <button type="button" onClick={m.dismissNotice} className="ml-1 text-[12px] underline">Dismiss</button></p>}
    {m.error && <p role="alert" className="mt-2 text-destructive" data-testid="text-workflow-error">{m.error} <button type="button" onClick={m.retry} className="ml-1 inline-flex items-center gap-1 font-semibold underline" data-testid="button-workflow-retry"><RefreshCw className="h-3 w-3" />Retry</button></p>}
    {m.conflict && <div role="alert" className="mt-3 rounded-xl border border-accent bg-secondary/60 p-3" data-testid="workflow-conflict">
      <p className="font-semibold text-primary">This application changed somewhere else</p>
      <p className="mt-1 text-[13px]">Another tab or device saved a different version of this project’s answers. Nothing was replaced. Choose which version to keep; supporting files are not affected.</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div className="rounded-lg bg-card p-3"><p className="font-semibold">Account version</p><p className="text-[12.5px] text-muted-foreground">{m.conflict.remote.revision < 0 ? "Could not be loaded" : preview(m.conflict.remote.draft)}</p>
          <button type="button" onClick={() => m.resolveConflict("reload")} className="mt-2 rounded-full bg-primary px-3 py-1.5 text-[13px] font-semibold text-primary-foreground" data-testid="button-conflict-reload">Reload account version</button></div>
        <div className="rounded-lg bg-card p-3"><p className="font-semibold">This tab</p><p className="text-[12.5px] text-muted-foreground">{preview(m.draft)}</p>
          <button type="button" disabled={m.conflict.remote.revision < 0} onClick={() => m.resolveConflict("overwrite")} className="mt-2 rounded-full border border-input px-3 py-1.5 text-[13px] font-semibold disabled:opacity-50" data-testid="button-conflict-overwrite">Keep this tab and overwrite</button></div>
      </div>
    </div>}
    {m.importOffer && <div role="alert" className="mt-3 rounded-xl border border-primary/25 bg-muted p-3" data-testid="workflow-import-offer">
      <p className="font-semibold text-primary">{m.importKind === "recovery" ? "Unsaved answers were recovered from this tab" : "You have a guest draft for this application in this browser"}</p>
      <p className="mt-1 text-[13px]">{preview(m.importOffer)}. Using it replaces only this project’s answers for this application. It is never applied automatically.</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" onClick={m.acceptImport} className="rounded-full bg-primary px-3 py-1.5 text-[13px] font-semibold text-primary-foreground" data-testid="button-import-guest">Use browser copy</button>
        <button type="button" onClick={m.declineImport} className="rounded-full border border-input px-3 py-1.5 text-[13px] font-semibold" data-testid="button-keep-account">Keep account copy</button>
      </div>
    </div>}
    <p className="mt-2 text-[11.5px] text-muted-foreground">{m.account ? "Each named project keeps separate answers per application." : "Guest answers stay in this browser only. Sign in to keep named projects across devices."} Nothing is submitted to the City.</p>
  </section>;
}
