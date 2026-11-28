import { useCallback, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowRight, ExternalLink, Lock, MessageCircleQuestion, ShieldAlert } from "lucide-react";
import { useAuth } from "@workspace/replit-auth-web";
import { WORKFLOWS, orderedSections, visibleField, type WorkflowField, type WorkflowId } from "@workspace/permit-workflows";
import { useProjectDrafts } from "@/hooks/use-project-drafts";
import { useWorkflowDraft } from "@/hooks/use-workflow-draft";
import { useWorkflowGuide } from "@/hooks/use-workflow-guide";
import { useDocuments } from "@/hooks/use-documents";
import { ProjectPicker } from "@/components/project-picker";
import { SimulatorSwitcher } from "@/components/simulator-switcher";
import { ResetApplication } from "@/components/reset-application";
import { ReferenceDownloads } from "@/components/reference-downloads";
import { FieldControl } from "@/components/workflow/field-control";
import { CoApplicants } from "@/components/workflow/co-applicants";
import { SourceReference } from "@/components/workflow/source-reference";
import { WorkflowGuidePanel } from "@/components/workflow/guide-panel";
import { WorkflowSavePanel } from "@/components/workflow/save-panel";
import { WorkflowDocuments } from "@/components/workflow/workflow-documents";
import { WorkflowReview } from "@/components/workflow/workflow-review";
import { buildWorkflowReference } from "@/lib/reference-export";
import { PORTAL_URL } from "@/lib/intake";
import { CAPTURE_NOTE, WORKFLOW_META, hiddenAnswerLabels, sectionProgress, shareableDraft } from "@/lib/workflow";
import { cn } from "@/lib/utils";

function Skeleton({ label }: { label: string }) {
  return <main className="mx-auto max-w-6xl space-y-4 p-8" role="status" aria-label={label}>
    <div className="h-10 w-2/3 animate-pulse rounded-xl bg-muted" /><div className="h-64 animate-pulse rounded-2xl bg-muted/70" />
  </main>;
}

export default function WorkflowPage({ id }: { id: WorkflowId }) {
  const auth = useAuth();
  if (auth.isLoading) return <Skeleton label={`Loading ${WORKFLOWS[id].title} practice`} />;
  if (!auth.user) return <WorkflowSimulator key={`guest:${id}`} id={id} ownerId={null} />;
  return <AccountWorkflow key={`${auth.user.id}:${id}`} id={id} ownerId={auth.user.id} />;
}

function AccountWorkflow({ id, ownerId }: { id: WorkflowId; ownerId: string }) {
  const projects = useProjectDrafts(ownerId);
  if (projects.loading && !projects.selected) return <Skeleton label="Loading your projects" />;
  if (!projects.selected) return <main className="mx-auto max-w-xl p-8 text-center" role="alert">
    <p className="font-display text-2xl text-primary">Your projects could not be loaded</p>
    <p className="mt-2 text-muted-foreground">{projects.error || "No project is available yet."} Nothing has been changed.</p>
    <button type="button" onClick={() => void projects.load()} className="mt-4 rounded-full bg-primary px-5 py-2.5 font-semibold text-primary-foreground" data-testid="button-retry-projects">Retry</button>
  </main>;
  // Keyed remount per owner/project/workflow so no pending result or file list crosses scopes.
  return <WorkflowSimulator key={`${ownerId}:${projects.selected.id}:${id}`} id={id} ownerId={ownerId} projects={projects} />;
}

function WorkflowSimulator({ id, ownerId, projects }: { id: WorkflowId; ownerId: string | null; projects?: ReturnType<typeof useProjectDrafts> }) {
  const w = WORKFLOWS[id];
  const meta = WORKFLOW_META[id];
  const auth = useAuth();
  const project = projects?.selected;
  const store = useWorkflowDraft(id, ownerId, project?.id);
  const docs = useDocuments(id, project?.id);
  const guide = useWorkflowGuide(id, ownerId ?? "guest", project?.id ?? "browser");
  const [helpOpen, setHelpOpen] = useState(false);
  const [focus, setFocus] = useState<WorkflowField | null>(null);
  const [dir, setDir] = useState(1);
  const { draft, setDraft } = store;
  const sections = orderedSections(w);
  const step = Math.min(draft.step, sections.length - 1);
  const section = sections[step];
  const portalIndex = w.portalSteps.indexOf(section);
  const editable = store.status === "ready" && !store.conflict && !store.importOffer;

  const go = (n: number) => {
    const next = Math.max(0, Math.min(sections.length - 1, n));
    setDir(next > step ? 1 : -1);
    setDraft(d => ({ ...d, step: next }));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const setAnswer = (fid: string, v: string | string[]) => setDraft(d => ({ ...d, answers: { ...d.answers, [fid]: v } }));
  const ask = useCallback((f: WorkflowField) => { setFocus(f); setHelpOpen(true); }, []);
  const closeHelp = useCallback(() => setHelpOpen(false), []);
  const sendGuide = (message: string, field?: string) => void guide.ask(message, shareableDraft(w, draft), field);

  const hidden = hiddenAnswerLabels(w, draft.answers);
  const hiddenHere = section.fields.filter(f => !visibleField(f, draft.answers) && (draft.answers[f.id]?.length ?? 0) > 0);
  const clearHidden = () => setDraft(d => {
    const answers = { ...d.answers };
    for (const f of hiddenHere) delete answers[f.id];
    return { ...d, answers };
  });

  const documentsStatus = !auth.user ? "guest" as const : docs.query.isLoading ? "loading" as const : docs.query.isError ? "unavailable" as const : "loaded" as const;
  const packet = buildWorkflowReference(id, draft, docs.documents, documentsStatus, project?.name);
  const exportBusy = docs.busy || (!!auth.user && docs.query.isLoading) || store.status !== "ready";
  const exportReason = store.status !== "ready" ? "Available once this application has loaded." : "Wait for your supporting-file list to finish loading or uploading.";
  const switchBlocked = store.busy || docs.busy || !!guide.pending || helpOpen;
  const isLast = step === sections.length - 1;

  return <div className="paper-grain relative min-h-[100dvh]">
    <header className="relative z-10 bg-sidebar text-sidebar-foreground">
      <div className="no-print bg-sidebar-primary text-sidebar-primary-foreground">
        <p className="mx-auto max-w-6xl px-5 py-1.5 text-center text-[12px] font-semibold tracking-wide" data-testid="text-workflow-banner">Practice space · Not affiliated with the City · Nothing is filed, paid, scheduled or verified</p>
      </div>
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-5">
        <div className="min-w-0">
          <p className="text-[26px] font-bold leading-none tracking-tight">OneStop<span className="text-sidebar-primary">PGH</span></p>
          <p className="mt-1 font-mono text-[11px] uppercase tracking-[0.2em] text-sidebar-foreground/60">{meta.kicker}</p>
        </div>
        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[13px]">
          <ResetApplication application={w.title} accountSaved={store.account} disabled={!editable || store.saving} onReset={() => { setDir(-1); store.reset(); }} />
          <a href={PORTAL_URL} target="_blank" rel="noreferrer" className="no-print inline-flex items-center gap-1.5 rounded-full border border-sidebar-border px-3 py-1.5 hover:border-sidebar-primary" data-testid="link-workflow-portal">Official portal<ExternalLink className="h-3 w-3" /></a>
        </div>
        <SimulatorSwitcher current={id} />
      </div>
      <div className="mx-auto max-w-6xl px-5 pb-8">
        <div className="amber-rule mb-4" />
        <h1 className="font-display text-[32px] leading-tight md:text-[44px]" data-testid="text-workflow-title">{w.title}</h1>
        <p className="mt-2 max-w-2xl text-[15px] text-sidebar-foreground/75">{w.summary}</p>
      </div>
      <div className="h-1 bg-sidebar-accent"><motion.div className="h-full bg-sidebar-primary" animate={{ width: `${((step + 1) / sections.length) * 100}%` }} transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }} /></div>
    </header>

    <main className="relative z-10 mx-auto max-w-6xl px-5 pb-32 pt-8">
      <div className="mb-5 rounded-2xl border border-accent/60 bg-secondary/60 p-4 text-[13px] text-secondary-foreground" data-testid="text-source-limitation">
        <p className="flex items-center gap-2 font-semibold"><ShieldAlert className="h-4 w-4" />What this practice covers</p>
        <p className="mt-1 leading-relaxed">{w.limitation} {CAPTURE_NOTE}</p>
      </div>
      {projects && <div className="mb-5"><ProjectPicker manager={projects} title="Your projects" disabled={switchBlocked} onRenamed={() => undefined} /></div>}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section className="min-w-0">
          <nav aria-label="Steps" className="no-print mb-6 overflow-x-auto">
            <ol className="flex w-max gap-1.5">
              {sections.map((s, i) => {
                const p = sectionProgress(w, i, draft, sections);
                return <li key={s.id}><button type="button" disabled={!editable} onClick={() => go(i)} aria-current={i === step ? "step" : undefined} data-testid={`button-step-${s.id}`}
                  className={cn("rounded-full px-3.5 py-1.5 text-[12.5px] font-medium transition-colors disabled:opacity-50", i === step ? "bg-primary text-primary-foreground" : "bg-card text-muted-foreground hover:text-primary")}>
                  <span className="mr-1.5 font-mono text-[10.5px]">{i + 1}</span>{s.id === "people" && w.hasCoApplicants && !s.fields.length ? "Co-Applicants" : s.title}
                  {p.missing > 0 && <span className="ml-1.5 inline-block h-1.5 w-1.5 rounded-full bg-accent align-middle" aria-label={`${p.missing} required missing`} />}
                </button></li>;
              })}
            </ol>
          </nav>
          <SourceReference id={id} activePortalIndex={portalIndex} mobile />
          {store.status === "loading" ? <div className="mt-4 space-y-3" role="status" aria-label="Loading saved answers"><div className="h-8 w-1/2 animate-pulse rounded-lg bg-muted" /><div className="h-24 animate-pulse rounded-xl bg-muted/70" /><div className="h-24 animate-pulse rounded-xl bg-muted/60" /></div>
            : store.status === "load-error" ? <div role="alert" className="mt-4 rounded-2xl border border-destructive/40 bg-card p-5">
              <p className="font-semibold text-destructive">{store.error}</p>
              <button type="button" onClick={() => void store.load()} className="mt-3 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground" data-testid="button-workflow-reload">Retry loading</button>
            </div>
              : <AnimatePresence mode="wait" custom={dir}>
                <motion.div key={section.id} custom={dir} initial={{ opacity: 0, x: dir * 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: dir * -24 }} transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }} className="mt-4">
                  <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">Step {step + 1} of {sections.length}{portalIndex >= 0 && ` · portal step ${portalIndex + 1}`}</p>
                  <h2 className="font-display mt-1 text-[28px] text-primary" data-testid="text-step-title">{section.id === "people" && w.hasCoApplicants && !section.fields.length ? "Co-Applicants" : section.title}</h2>
                  {section.id === "scope" && !section.fields.some(f => visibleField(f, draft.answers)) && <p className="mt-4 rounded-xl bg-secondary p-4 text-sm" role="status">Start with Structure Type and Work Type. These follow-up questions were captured only for the single-family path described above. Other choices can be saved, but their unvisited questionnaires must be confirmed in OneStopPGH.</p>}
                  {section.id === "people" && w.hasCoApplicants && step === 0 && <p className="mt-1 text-[13px] text-muted-foreground">We start with people; in the portal this appears later as step {portalIndex + 1}. The reference keeps the portal’s order.</p>}
                  {section.id === "license" && <div className="mt-4 rounded-2xl border border-destructive/40 bg-card p-4 text-[13.5px]" data-testid="license-stop">
                    <p className="flex items-center gap-2 font-semibold text-destructive"><Lock className="h-4 w-4" />Practice stops here</p>
                    <p className="mt-1">In the capture, final review was blocked until a licensed contractor or an eligible homeowner was established. Numbers typed here are not checked and cannot unlock a final review. There is no homeowner bypass.</p>
                  </div>}
                  <fieldset disabled={!editable} className="mt-5 space-y-6">
                    {section.id === "people" && w.hasCoApplicants && <CoApplicants draft={draft} disabled={!editable} onChange={rows => setDraft(d => ({ ...d, coApplicants: rows }))} />}
                    {section.fields.filter(f => visibleField(f, draft.answers)).map(f => <FieldControl key={f.id} field={f} value={draft.answers[f.id]} onAsk={ask} disabled={!editable} onChange={v => setAnswer(f.id, v)} />)}
                  </fieldset>
                  {hiddenHere.length > 0 && <div className="mt-5 rounded-xl border border-dashed border-border p-3 text-[13px]" data-testid="hidden-answers">
                    <p>{hiddenHere.length} earlier answer{hiddenHere.length === 1 ? " is" : "s are"} hidden by your current choices ({hiddenHere.map(f => f.label).join("; ")}). Hidden answers are left out of your summary, helper context and downloads.</p>
                    <button type="button" onClick={clearHidden} className="mt-1 font-semibold underline" data-testid="button-clear-hidden">Clear hidden answers</button>
                  </div>}
                  {section.id === "documents" && <div className="mt-2"><WorkflowDocuments id={id} manager={docs} /></div>}
                  {section.id === "review" && <div className="mt-2"><WorkflowReview id={id} draft={draft} categories={docs.documents.map(d => d.category)} documentsReady={documentsStatus === "loaded" && !docs.busy} onEdit={i => go(sections.indexOf(w.portalSteps[i]))} /></div>}
                </motion.div>
              </AnimatePresence>}
          {store.status === "ready" && <div className="no-print mt-10 flex flex-wrap items-center gap-3 border-t border-border pt-5">
            {step > 0 && <button type="button" disabled={!editable} onClick={() => go(step - 1)} className="inline-flex items-center gap-1.5 rounded-full px-4 py-2.5 text-sm font-medium hover:bg-muted" data-testid="button-workflow-back"><ArrowLeft className="h-4 w-4" />Back</button>}
            <div className="flex-1" />
            {!isLast && <button type="button" disabled={!editable} onClick={() => go(step + 1)} className="inline-flex items-center gap-1.5 rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50" data-testid="button-workflow-next">Continue<ArrowRight className="h-4 w-4" /></button>}
            {isLast && !w.finishCaptured && <p className="text-[13px] text-muted-foreground" data-testid="text-no-finish">No further observed step. Download your reference below.</p>}
          </div>}
          {hidden.length > 0 && section.id === "review" && <p className="mt-3 text-[12px] text-muted-foreground">Hidden answers excluded: {hidden.join("; ")}.</p>}
          {!w.finishCaptured && store.status === "ready" && <div className="mt-8"><WorkflowDocuments id={id} manager={docs} practiceOnly /></div>}
        </section>

        <aside className="no-print min-w-0 space-y-4 lg:sticky lg:top-6 lg:self-start">
          <WorkflowSavePanel m={store} signedIn={!!auth.user} onLogin={auth.login} />
          <div className="hidden lg:block"><SourceReference id={id} activePortalIndex={portalIndex} /></div>
          <div className="rounded-2xl border border-border bg-card p-4">
            {!auth.user && <p className="mb-2 text-[12px] text-muted-foreground" data-testid="text-export-guest">Guest reference · unverified · no attachments listed.</p>}
            <ReferenceDownloads packet={packet} compact disabled={exportBusy} disabledReason={exportReason} />
          </div>
        </aside>
      </div>
    </main>

    <footer className="no-print relative z-10 border-t border-border">
      <div className="mx-auto max-w-6xl px-5 py-6 text-[12px] leading-relaxed text-muted-foreground">
        Based on observed OneStopPGH captures (source pages {w.sourcePages}). Unvisited branches may ask more. Captured fees and dates are historical, not quotes or availability. For a real application use the <a href={PORTAL_URL} target="_blank" rel="noreferrer" className="underline">official portal</a>.
      </div>
    </footer>

    {!helpOpen && <motion.button type="button" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} onClick={() => { setFocus(null); setHelpOpen(true); }}
      className="no-print fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 rounded-full bg-sidebar px-5 py-3.5 text-sm font-semibold text-sidebar-foreground shadow-[0_16px_40px_-12px_hsl(218_58%_10%/.6)] ring-2 ring-sidebar-primary/70" data-testid="button-open-workflow-guide">
      <MessageCircleQuestion className="h-4 w-4 text-sidebar-primary" />Ask the guide{guide.failed ? " · retry waiting" : ""}
    </motion.button>}
    <WorkflowGuidePanel title={meta.short} open={helpOpen} onClose={closeHelp} guide={guide} focus={focus} onClearFocus={() => setFocus(null)} onAsk={sendGuide} />
  </div>;
}
