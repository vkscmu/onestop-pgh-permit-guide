import type { usePermitDraft } from "@/hooks/use-permit-draft";
import type { useDocuments } from "@/hooks/use-documents";

export function DraftStatus({ manager: m, auth }: {
  manager: ReturnType<typeof usePermitDraft>; auth: ReturnType<typeof useDocuments>["auth"];
}) {
  return <section className="no-print mt-6 rounded-xl border border-border bg-card p-4 text-sm" aria-label="Save and resume" data-testid="draft-account-panel">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="max-w-2xl">
        <h2 className="font-semibold text-primary">{auth.user ? "Save this project" : "Start now. Finish when you’re ready."}</h2>
        <p className="mt-1 text-muted-foreground">
          {auth.user ? <>Signed in as {auth.user.email ?? "a resident"}. Your answers, current step, and supporting files belong to this account. Contact details below do not change your sign-in.</>
            : "Sign in to save your answers and return on any device. You can also try the form without signing in; guest answers stay only in this browser."}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">Signed-in projects keep separate practice drafts and supporting files. No email is sent. Helper chat stays in this tab’s session. Nothing is submitted to the City.</p>
      </div>
      {!auth.user ? <button onClick={auth.login} className="rounded-full bg-primary px-4 py-2 font-semibold text-primary-foreground" data-testid="button-draft-login">Sign in to save & return</button>
        : <div className="flex flex-wrap items-center gap-3">
          <button onClick={() => void m.save(true)} disabled={m.blocked || m.saving} className="rounded-full bg-primary px-4 py-2 font-semibold text-primary-foreground disabled:opacity-50" data-testid="button-save-later">Save & come back later</button>
          <button onClick={auth.logout} disabled={m.pending || m.saving || m.blocked} className="underline disabled:opacity-40" data-testid="button-draft-logout">Sign out</button>
        </div>}
    </div>
    <p className="mt-2" role="status" data-testid="draft-save-status">
      {m.blocked ? (m.choice ? "Choose a draft below before continuing." : "Loading your saved draft…")
        : auth.user ? m.saving ? "Saving to your account…" : m.pending ? "Changes are not saved to your account yet." : m.savedAt ? `Saved to your account · ${new Date(m.savedAt).toLocaleString()}` : "Ready to save your first answers."
          : m.localFailed ? "Browser saving is unavailable. Sign in or download a copy before leaving." : "Guest draft saved in this browser."}
    </p>
    {m.localFailed && auth.user && <p className="mt-2 text-destructive">Browser backup unavailable. Wait for “Saved to your account” before leaving.</p>}
    {m.notice && <p role="status" className="mt-2 font-medium text-primary" data-testid="draft-notice">{m.notice}</p>}
    {m.error && <div role="alert" className="mt-3 text-destructive">{m.error} <button onClick={m.retry} className="font-semibold underline" data-testid="button-retry-draft">Retry</button>
      {auth.user && <button onClick={auth.login} className="ml-3 underline">Sign in again</button>}</div>}
    {m.choice && <div className="mt-4 rounded-lg border border-primary/25 bg-muted p-4" role="alert" data-testid="draft-conflict">
      <h3 className="font-semibold">{m.choice.conflict ? "A different version is saved to your account" : "You have a draft in this browser"}</h3>
      <p className="mt-1">Your browser copy and account copy are kept separate until you choose. Choosing the browser copy replaces only this project’s form answers, not its supporting files or other projects. Download a copy below first if you want to keep both.</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div><p className="font-semibold">Browser copy</p><p className="break-words">{m.choice.browser.draft.contactName || "No contact name"} · {m.choice.browser.draft.description.slice(0, 80) || "No project description"}</p>
          <button onClick={m.chooseBrowser} className="mt-2 rounded-full border border-input bg-card px-3 py-2 font-medium" data-testid="button-use-browser-draft">Use browser copy</button></div>
        <div><p className="font-semibold">Account copy</p><p className="break-words">{m.choice.remote.snapshot?.draft.contactName || "No contact name"} · {m.choice.remote.updatedAt ? new Date(m.choice.remote.updatedAt).toLocaleString() : "No saved answers yet"}</p>
          <button onClick={m.chooseAccount} className="mt-2 rounded-full bg-primary px-3 py-2 font-medium text-primary-foreground" data-testid="button-use-account-draft">Use account copy</button></div>
      </div>
    </div>}
  </section>;
}
