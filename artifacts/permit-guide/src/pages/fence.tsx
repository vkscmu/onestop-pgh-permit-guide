import { type ReactNode, useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { SimulatorSwitcher } from "@/components/simulator-switcher";
import { ResetApplication } from "@/components/reset-application";
import { ArrowLeft, ArrowRight, Check, ExternalLink, FlaskConical, HardDriveDownload, Lock, MessageCircleQuestion, Printer, RotateCcw } from "lucide-react";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useDocuments, type DocumentManager } from "@/hooks/use-documents";
import { useFenceDraft } from "@/hooks/use-fence-draft";
import { useFenceGuide } from "@/hooks/use-fence-guide";
import { CAPTURED_SAMPLE, EMPTY_FENCE, FENCE_STEPS, FINISH_STEP, fenceContext, finishBlocked, missingFence, onCapturedPath, type FenceDraft, type Missing } from "@/lib/fence";
import { PORTAL_URL } from "@/lib/intake";
import { cn } from "@/lib/utils";
import { buildFenceReference } from "@/lib/reference-export";
import { ReferenceDownloads } from "@/components/reference-downloads";
import { StepStart } from "@/components/fence/step-start";
import { StepProject } from "@/components/fence/step-project";
import { StepApplication } from "@/components/fence/step-application";
import { StepLocation } from "@/components/fence/step-location";
import { StepDocuments } from "@/components/fence/step-documents";
import { StepFinish } from "@/components/fence/step-finish";
import { FenceGuidePanel } from "@/components/fence/guide-panel";

export default function FencePage() {
  const documents = useDocuments("fence");
  if (documents.auth.isLoading) return (
    <main className="mx-auto max-w-6xl space-y-4 p-8" role="status" aria-label="Loading EZ Building practice">
      <div className="h-10 w-2/3 animate-pulse rounded-xl bg-muted" /><div className="h-64 animate-pulse rounded-2xl bg-muted/70" />
    </main>
  );
  return <FenceIntake key={documents.auth.user?.id ?? "guest"} m={documents} />;
}

function ConfirmButton({ label, title, body, confirm, onConfirm, testId, icon }: { label: string; title: string; body: string; confirm: string; onConfirm: () => void; testId: string; icon: ReactNode }) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <button type="button" className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-[13px] text-muted-foreground hover:bg-muted hover:text-primary" data-testid={testId}>{icon}{label}</button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader><AlertDialogTitle className="font-display text-2xl text-primary">{title}</AlertDialogTitle><AlertDialogDescription>{body}</AlertDialogDescription></AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel data-testid={`${testId}-cancel`}>Keep my answers</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm} className="bg-destructive text-destructive-foreground hover:bg-destructive/90" data-testid={`${testId}-confirm`}>{confirm}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function FenceIntake({ m }: { m: DocumentManager }) {
  const userId = m.auth.user?.id ?? null;
  const store = useFenceDraft(userId);
  const { draft, step, setDraft, setStep } = store;
  const guide = useFenceGuide(userId);
  const [dir, setDir] = useState(1);
  const [gateMsg, setGateMsg] = useState<string | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [seed, setSeed] = useState<string | null>(null);
  const [focusField, setFocusField] = useState<string | undefined>();

  const set = useCallback((patch: Partial<FenceDraft>) => setDraft(d => ({ ...d, ...patch })), [setDraft]);
  const docsKnown = !m.auth.user || m.query.isSuccess;
  const blocked = finishBlocked(draft, m.documents) ?? (m.auth.user && !docsKnown && onCapturedPath(draft) ? "Documents are still loading." : null);
  useEffect(() => { if (!blocked) setGateMsg(null); }, [blocked]);

  const go = (n: number) => {
    if (n === FINISH_STEP && blocked) { setGateMsg(blocked); setDir(n > step ? 1 : -1); setStep(4); return; }
    setGateMsg(null); setDir(n > step ? 1 : -1); setStep(n);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  // Recheck the site plan gate when files change (for example after a deletion).
  useEffect(() => {
    if (step === FINISH_STEP && docsKnown && finishBlocked(draft, m.documents)) { setStep(4); setGateMsg("The Scaled Site Plan is no longer uploaded, so Finish was closed."); }
  }, [step, docsKnown, draft, m.documents, setStep]);
  useEffect(() => {
    if (step === FINISH_STEP && !draft.demoNumber) set({ demoNumber: `DEMO-FENCE-${String(Math.floor(100000 + Math.random() * 900000))}` });
  }, [step, draft.demoNumber, set]);

  const ask = (label: string) => { setFocusField(label); setSeed(`Can you help me with "${label}"?`); setHelpOpen(true); };
  const onSeedUsed = useCallback(() => setSeed(null), []);
  const closeHelp = useCallback(() => setHelpOpen(false), []);
  const onGoto = (x: Missing) => { go(x.step); };

  const documentsStatus = !m.auth.user ? "guest" as const : m.query.isError ? "unavailable" as const : (m.query.isSuccess && !m.busy) ? "loaded" as const : "loading" as const;
  const applicantName = m.auth.user ? [m.auth.user.firstName, m.auth.user.lastName].filter(Boolean).join(" ").trim() || null : null;
  const packet = buildFenceReference(draft, m.documents.map(d => ({ name: d.name, size: d.size, category: d.category, comments: d.comments ?? undefined })), { applicantName, documentsStatus });
  const exportBusy = documentsStatus === "loading";
  const exportReason = exportBusy ? "Wait for your private attachments to finish loading or uploading." : undefined;

  const missing = missingFence(draft);
  const progress = (step / FINISH_STEP) * 100;
  const props = { draft, set, ask };

  return (
    <div className="paper-grain relative min-h-[100dvh]">
      <header className="relative z-10 bg-sidebar text-sidebar-foreground">
        <div className="no-print bg-sidebar-primary text-sidebar-primary-foreground">
          <p className="mx-auto max-w-6xl px-5 py-1.5 text-center text-[12px] font-semibold tracking-wide" data-testid="text-fence-banner">Practice space · Never submitted to the City · Use fictional personal details</p>
        </div>
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-5">
          <div>
            <p className="text-[26px] font-bold leading-none tracking-tight">OneStop<span className="text-sidebar-primary">PGH</span></p>
            <p className="mt-1 font-mono text-[11px] uppercase tracking-[0.2em] text-sidebar-foreground/60">EZ Building / EZ Permit practice</p>
          </div>
          <div className="no-print flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[13px]">
            <span className="mr-2 flex items-center gap-1.5 text-sidebar-foreground/70" data-testid="status-fence-saved">
              <span className={cn("h-1.5 w-1.5 rounded-full", store.error ? "bg-destructive" : "bg-sidebar-primary")} />
              {store.error ? "Browser save failed" : `Saved in this browser only · ${userId ? "your account" : "guest"}`}
            </span>
            <SimulatorSwitcher current="fence" />
            <ResetApplication application="EZ Building / EZ Permit" disabled={helpOpen}
              onReset={() => { setDraft(EMPTY_FENCE); go(0); }} />
            <a href={PORTAL_URL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full border border-sidebar-border px-3 py-1.5 hover:border-sidebar-primary" data-testid="link-fence-portal">Official portal<ExternalLink className="h-3 w-3" /></a>
          </div>
        </div>
        <div className="h-1 bg-sidebar-accent"><motion.div className="h-full bg-sidebar-primary" animate={{ width: `${progress}%` }} transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }} /></div>
      </header>

      <main className="relative z-10 mx-auto max-w-6xl px-5 pb-32 pt-8 md:pt-12">
        {store.error && <p role="alert" className="mb-4 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-[13px] text-destructive" data-testid="text-storage-error">{store.error}</p>}
        <div className="max-w-2xl">
          <h1 className="font-display text-[34px] leading-[1.1] text-primary md:text-[44px]">Prepare your building project, one step at a time.</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">Start with your structure and work type, then choose the scopes that apply. Project-specific questions appear based on your selections.</p>
          <p className="mt-2 text-[13px] text-muted-foreground">Practice with observed Building & Development fields. Additional requirements and eligibility for an official EZ permit must be confirmed in the City portal.</p>
        </div>

        <nav className="no-print mt-8 flex gap-1 overflow-x-auto pb-1" aria-label="Steps">
          {FENCE_STEPS.map((st, i) => {
            const done = i < FINISH_STEP && !missing.some(x => x.step === i) && i < step;
            const locked = i === FINISH_STEP && !!blocked;
            return (
              <button key={st.id} type="button" onClick={() => go(i)} aria-current={i === step ? "step" : undefined} data-testid={`tab-fence-${st.id}`}
                className={cn("flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-[13px] font-medium transition-colors", i === step ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted")}>
                <span className={cn("flex h-5 w-5 items-center justify-center rounded-full font-mono text-[10px]", i === step ? "bg-accent text-accent-foreground" : done ? "bg-[hsl(158_38%_36%)] text-primary-foreground" : "border border-current")}>
                  {locked ? <Lock className="h-3 w-3" /> : done ? <Check className="h-3 w-3" /> : i + 1}
                </span>
                {st.title}
              </button>
            );
          })}
        </nav>

        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:gap-8">
          <section className="min-w-0 rounded-2xl border border-card-border bg-card p-5 shadow-[0_1px_0_hsl(36_20%_84%),0_20px_40px_-30px_hsl(218_52%_16%/.35)] md:p-8">
            <AnimatePresence mode="wait" custom={dir}>
              <motion.div key={step} initial={{ opacity: 0, x: 24 * dir }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 * dir }} transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}>
                <div className="amber-rule mb-4" />
                <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">Step {step + 1} of {FENCE_STEPS.length}</p>
                <h2 className="font-display mt-1 text-[28px] text-primary">{FENCE_STEPS[step].title}</h2>
                {gateMsg && step === 4 && <p role="alert" className="mt-3 rounded-xl bg-secondary px-4 py-3 text-[13px] font-medium text-secondary-foreground" data-testid="text-gate-message">{gateMsg}</p>}
                {step >= 1 && step < FINISH_STEP && draft.structureType && draft.workType && !onCapturedPath(draft) && (
                  <p className="mt-3 rounded-xl border border-dashed border-accent bg-secondary/40 px-4 py-3 text-[13px] text-secondary-foreground" data-testid="text-scope-limit">
                    Continue with your selected building project. The reference did not show all follow-up questions or document requirements for these choices; confirm them in the official portal.
                  </p>
                )}
                {step === 0 && <StepStart {...props} />}
                {step === 1 && <StepProject {...props} />}
                {step === 2 && <StepApplication {...props} />}
                {step === 3 && <StepLocation {...props} />}
                {step === 4 && <StepDocuments draft={draft} m={m} />}
                {step === 5 && <StepFinish draft={draft} set={set} documents={m.documents} onGoto={onGoto} />}
                {(step === 5 || (step === 4 && !!blocked)) && (
                  <div className="no-print mt-8 border-t border-border pt-6" data-testid="panel-fence-export">
                    <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">Take your answers with you</p>
                    <p className="mt-1 text-[13px] text-muted-foreground">{step === 4 ? "Finish is still locked, but you can download what you have so far. " : ""}A reference copy only. Downloading does not submit, pay for or verify anything.</p>
                    <div className="mt-3"><ReferenceDownloads packet={packet} disabled={exportBusy} disabledReason={exportReason} /></div>
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
            <div className="no-print mt-10 flex flex-wrap items-center gap-3 border-t border-border pt-5">
              {step > 0 && <button type="button" onClick={() => go(step - 1)} className="inline-flex items-center gap-1.5 rounded-full px-4 py-2.5 text-sm font-medium hover:bg-muted" data-testid="button-fence-back"><ArrowLeft className="h-4 w-4" />Back</button>}
              <div className="flex-1" />
              {step < FINISH_STEP && (
                <button type="button" onClick={() => go(step + 1)} className="inline-flex items-center gap-1.5 rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90" data-testid="button-fence-next">
                  {step === 4 ? "Go to Finish" : "Continue"}<ArrowRight className="h-4 w-4" />
                </button>
              )}
            </div>
          </section>

          <aside className="no-print min-w-0 space-y-5 lg:sticky lg:top-6 lg:self-start">
            <div className="rounded-2xl border border-border bg-card p-5">
              <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">Your practice draft</p>
              <p className="mt-2 text-[13px] text-muted-foreground" data-testid="text-save-detail">
                Saved only in this browser{userId ? " for your signed-in account" : " as a guest"}. {store.savedAt ? `Last saved ${new Date(store.savedAt).toLocaleTimeString()}.` : "Not saved yet."} Not stored on our server.
              </p>
              <div className="mt-3 flex flex-wrap gap-1">
                <button type="button" onClick={() => store.saveNow()} className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-[13px] text-muted-foreground hover:bg-muted hover:text-primary" data-testid="button-save-local"><HardDriveDownload className="h-3.5 w-3.5" />Save locally</button>
                                <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-[13px] text-muted-foreground hover:bg-muted hover:text-primary" data-testid="button-print-draft"><Printer className="h-3.5 w-3.5" />Print</button>
                <ConfirmButton label="Load captured example" title="Replace answers with the captured example?" testId="button-load-sample" icon={<FlaskConical className="h-3.5 w-3.5" />}
                  body="Your current building answers will be overwritten with the DEMO ONLY fence example and fictional details. This is one example project, not a default. Uploaded files are not touched and no placeholder file is attached. Your right-of-way draft is separate and unaffected."
                  confirm="Load example" onConfirm={() => { setDraft({ ...CAPTURED_SAMPLE, demoNumber: draft.demoNumber }); go(0); }} />
                <ConfirmButton label="Clear answers" title="Clear building answers?" testId="button-fence-reset" icon={<RotateCcw className="h-3.5 w-3.5" />}
                  body="Every building answer in this browser will be cleared. Uploaded files and guide chat stay; delete files separately on Documents. Your right-of-way draft is unaffected."
                  confirm="Clear answers" onConfirm={() => { setDraft(EMPTY_FENCE); go(0); }} />
              </div>
              <div className="mt-3 border-t border-border pt-3"><ReferenceDownloads packet={packet} compact disabled={exportBusy} disabledReason={exportReason} /></div>
            </div>
            <div className="rounded-2xl bg-sidebar p-5 text-sidebar-foreground">
              <p className="font-display text-lg">Stuck on a question?</p>
              <p className="mt-1 text-[13px] text-sidebar-foreground/70">The typed building guide explains fields for your selected project. It never fills answers for you. Voice interviews are only on the right-of-way guide.</p>
              <button type="button" onClick={() => setHelpOpen(true)} className="mt-3 inline-flex items-center gap-2 rounded-full bg-sidebar-primary px-4 py-2 text-sm font-semibold text-sidebar-primary-foreground" data-testid="button-open-fence-guide"><MessageCircleQuestion className="h-4 w-4" />Open building guide</button>
            </div>
          </aside>
        </div>
      </main>

      <footer className="no-print relative z-10 border-t border-border">
        <div className="mx-auto max-w-6xl px-5 py-6 text-[12px] leading-relaxed text-muted-foreground">
          Generic building practice based on observed OneStopPGH fields (November 2026). Fence was the example used to explore the form, not a restriction on this simulator. Unvisited branches and EZ eligibility remain unverified. Example fees and properties are not defaults or quotes. For a real permit use the <a href={PORTAL_URL} target="_blank" rel="noreferrer" className="underline">official portal</a>.
        </div>
      </footer>

      {!helpOpen && (
        <motion.button type="button" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} onClick={() => setHelpOpen(true)}
          className="no-print fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 rounded-full bg-sidebar px-5 py-3.5 text-sm font-semibold text-sidebar-foreground shadow-[0_16px_40px_-12px_hsl(218_58%_10%/.6)] ring-2 ring-sidebar-primary/70" data-testid="button-fab-guide">
          <MessageCircleQuestion className="h-4 w-4 text-sidebar-primary" />Ask the building guide
        </motion.button>
      )}
      <FenceGuidePanel open={helpOpen} onClose={closeHelp} guide={guide} context={fenceContext(draft, step, focusField)} seed={seed} onSeedUsed={onSeedUsed} />
    </div>
  );
}
