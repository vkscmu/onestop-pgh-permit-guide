import { type ReactNode, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { SimulatorSwitcher } from "@/components/simulator-switcher";
import { ArrowLeft, ArrowRight, Check, ExternalLink, FileText, Mail, MessageCircleQuestion, Pencil, Printer, RotateCcw, ShieldAlert } from "lucide-react";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { FieldRow } from "@/components/field-row";
import { SamplePanel } from "@/components/sample-panel";
import { HelpPanel } from "@/components/help-panel";
import { SupportingDocuments, AttachmentSummary } from "@/components/supporting-documents";
import { useDocuments } from "@/hooks/use-documents";
import { usePermitDraft } from "@/hooks/use-permit-draft";
import { DraftStatus } from "@/components/draft-status";
import { ResetApplication } from "@/components/reset-application";
import type { PermitDocument } from "@workspace/api-client-react";
import { useFieldChecks } from "@/hooks/use-field-checks";
import {
  DOC_CHECKLIST, EMPTY_DRAFT, FIELDS, FIELD_KEYS, GUIDE_PDF, PORTAL_URL, STEPS, SUPPORT_MAIL,
  type Draft, type FieldKey, isVisible, localError, missingFields, stepOf,
} from "@/lib/intake";
import { cn } from "@/lib/utils";
import { buildRowReference } from "@/lib/reference-export";
import { ReferenceDownloads } from "@/components/reference-downloads";

import { LocationLookup, LocationStatus, type LocationSelection } from "@/components/location-lookup";
import { useAuth } from "@workspace/replit-auth-web";
import { useProjectDrafts } from "@/hooks/use-project-drafts";
import { ProjectPicker } from "@/components/project-picker";
import { SessionScope } from "@/lib/use-session-state";

export default function Home() {
  const auth = useAuth();
  if (auth.isLoading) return <main className="p-8" role="status">Loading your permit guide…</main>;
  return <ProjectWorkspace key={auth.user?.id ?? "guest"} ownerId={auth.user?.id} />;
}

function ProjectWorkspace({ ownerId }: { ownerId?: string }) {
  const projects = useProjectDrafts(ownerId);
  const [reload, setReload] = useState(0);
  if (ownerId && (projects.loading || !projects.selected)) return <main className="p-8">
    {projects.loading ? <p role="status">Loading your project drafts…</p> : <p role="alert">{projects.error} <button onClick={() => void projects.load()} className="underline">Retry projects</button></p>}
  </main>;
  const scope = ownerId ? `${ownerId}.${projects.selected!.id}` : "guest";
  return <SessionScope.Provider value={scope}>
    <Intake key={`${scope}.${reload}`} ownerId={ownerId} projects={projects} onRenamed={() => setReload(v => v + 1)} />
  </SessionScope.Provider>;
}

function Intake({ ownerId, projects, onRenamed }: {
  ownerId?: string; projects: ReturnType<typeof useProjectDrafts>; onRenamed: () => void;
}) {
  const documents = useDocuments("right-of-way", projects.selected?.id);
  const account = usePermitDraft(ownerId, projects.selected?.id, projects.selected?.isDefault);
  const { draft, step, ack, doneAt } = account.value;
  const location = account.value.location ?? null;
  const setDraft = (draft: Draft) => account.setValue(v => ({ ...v, draft }));
  const setLocation = (location: LocationSelection | null) => account.setValue(v => ({ ...v, location }));
  const setStep = (step: number) => account.setValue(v => ({ ...v, step }));
  const setAck = (ack: boolean) => account.setValue(v => ({ ...v, ack }));
  const setDoneAt = (doneAt: string | null) => account.setValue(v => ({ ...v, doneAt }));
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const [dir, setDir] = useState(1);
  const [touched, setTouched] = useState<Set<FieldKey>>(new Set());
  const [activeField, setActiveField] = useState<FieldKey | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [seed, setSeed] = useState<string | null>(null);
  const { checks, check, reset: resetChecks } = useFieldChecks();

  useEffect(() => { window.scrollTo({ top: 0, behavior: "smooth" }); }, [step, doneAt]);

  const update = (k: FieldKey, v: string) => {
    if (k === "address") setLocation(null);
    resetChecks();
    const next = { ...draftRef.current, [k]: v };
    draftRef.current = next;
    setDraft(next);
    if (ack) setAck(false);
  };
  const runCheck = (k: FieldKey) => {
    setTouched((t) => new Set(t).add(k));
    const d = draftRef.current;
    if (!d[k].trim()) return;
    void check(k, d, () => draftRef.current);
  };
  const go = (n: number) => { setDir(n > step ? 1 : -1); setStep(n); setActiveField(null); };
  const askAbout = (k: FieldKey) => { setActiveField(k); setSeed(`Can you help me with the "${FIELDS[k].label}" field?`); setHelpOpen(true); };

  const s = STEPS[step];
  const visible = s.fields.filter((f) => isVisible(f, draft));
  const missing = missingFields(draft);
  const stepMissing = visible.filter((f) => localError(f, draft));

  const checkStep = () => visible.forEach((f) => runCheck(f));
  const next = () => {
    if (stepMissing.length) { setTouched((t) => { const n = new Set(t); stepMissing.forEach((f) => n.add(f)); return n; }); }
    go(step + 1);
  };
  const resetAll = () => {
    const fresh = { ...EMPTY_DRAFT };
    draftRef.current = fresh; setDraft(fresh); setLocation(null); setAck(false); setDoneAt(null); setTouched(new Set()); resetChecks(); go(0);
  };
  const documentsStatus = !documents.auth.user ? "guest" as const : documents.query.isError ? "unavailable" as const : (documents.query.isSuccess && !documents.busy) ? "loaded" as const : "loading" as const;
  const packet = buildRowReference(draft, documents.documents.map(d => ({ name: d.name, size: d.size, category: d.category, comments: d.comments ?? undefined })), { projectName: projects.selected?.name, location, acknowledged: ack, completedAt: doneAt, documentsStatus });
  const exportBusy = documentsStatus === "loading" || account.blocked;
  const exportReason = exportBusy ? "Wait for your draft and private attachments to finish loading or uploading." : undefined;
  const exportsNode = (compact?: boolean) => <ReferenceDownloads packet={packet} compact={compact} disabled={exportBusy} disabledReason={exportReason} />;
  const progress = doneAt ? 100 : (step / (STEPS.length - 1)) * 100;

  return (
    <div className="paper-grain relative min-h-[100dvh]">
      {/* Masthead */}
      <header className="relative z-10 bg-sidebar text-sidebar-foreground">
        <div className="bg-sidebar-primary text-sidebar-primary-foreground no-print">
          <p className="mx-auto max-w-6xl px-5 py-1.5 text-center text-[12px] font-semibold tracking-wide" data-testid="text-poc-banner">
            Proof of concept · Not an official City application · Use fictional personal details; public addresses are OK for lookup
          </p>
        </div>
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-5">
          <div>
            <p className="text-[26px] font-bold leading-none tracking-tight">OneStop<span className="text-sidebar-primary">PGH</span></p>
            <p className="mt-1 font-mono text-[11px] uppercase tracking-[0.2em] text-sidebar-foreground/60">Right-of-way permit guide</p>
          </div>
          <div className="no-print flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[13px]">
            <span className="mr-2 flex items-center gap-1.5 text-sidebar-foreground/70" data-testid="status-saved">
              <span className="h-1.5 w-1.5 rounded-full bg-sidebar-primary" />
              {documents.auth.user ? account.error ? "Account save needs attention" : account.blocked ? "Loading account draft" : account.saving || account.pending ? "Saving draft…" : "Account draft" : account.localFailed ? "Browser save unavailable" : "Guest draft · this browser"}
            </span>
            <SimulatorSwitcher current="row" />
            <ResetApplication application="this right-of-way application" accountSaved={!!ownerId}
              disabled={account.blocked || projects.busy || documents.busy || helpOpen} onReset={resetAll} />
            <a href={GUIDE_PDF} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full border border-sidebar-border px-3 py-1.5 hover:border-sidebar-primary" data-testid="link-guide-pdf"><FileText className="h-3.5 w-3.5" />2020 source guide</a>
            <a href={PORTAL_URL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full border border-sidebar-border px-3 py-1.5 hover:border-sidebar-primary" data-testid="link-portal">Official portal<ExternalLink className="h-3 w-3" /></a>
          </div>
        </div>
        <div className="h-1 bg-sidebar-accent"><motion.div className="h-full bg-sidebar-primary" animate={{ width: `${progress}%` }} transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }} /></div>
      </header>

      <main className="relative z-10 mx-auto max-w-6xl px-5 pb-32 pt-8 md:pt-12">
        {ownerId && <ProjectPicker manager={projects} disabled={account.blocked || account.pending || account.saving || documents.busy || helpOpen} onRenamed={onRenamed} />}
        <DraftStatus manager={account} auth={documents.auth} />
        <fieldset disabled={account.blocked || projects.busy} className="min-w-0">
        {(step === 4 || doneAt) && <LocationStatus selection={location} />}
        {doneAt ? (
          <Receipt draft={draft} documents={documents.documents} doneAt={doneAt} exports={exportsNode()} onEdit={() => { setDoneAt(null); setAck(false); go(4); }} onReset={resetAll} />
        ) : (
          <>
            <div className="mt-6 max-w-2xl">
              <h1 className="font-display text-[34px] leading-[1.1] text-primary md:text-[44px]">Let's draft your permit request, one small step at a time.</h1>
              <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">Nothing here is a test. A helper reads each answer when you leave the field and offers notes; a finished sample sits alongside for comparison. This practice draft is never sent to the City.</p>
            </div>

            <nav className="no-print mt-8 flex gap-1 overflow-x-auto pb-1" aria-label="Steps">
              {STEPS.map((st, i) => {
                const incomplete = st.fields.some((f) => missing.includes(f));
                return (
                  <button key={st.id} onClick={() => go(i)} data-testid={`tab-step-${st.id}`} aria-current={i === step ? "step" : undefined}
                    className={cn("flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-[13px] font-medium transition-colors", i === step ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted")}>
                    <span className={cn("flex h-5 w-5 items-center justify-center rounded-full font-mono text-[10px]", i === step ? "bg-accent text-accent-foreground" : !incomplete && i < 4 ? "bg-[hsl(158_38%_36%)] text-primary-foreground" : "border border-current")}>
                      {!incomplete && i < 4 && i !== step ? <Check className="h-3 w-3" /> : i + 1}
                    </span>
                    {st.title}
                  </button>
                );
              })}
            </nav>

            <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:gap-8">
              <section className="rounded-2xl border border-card-border bg-card p-5 shadow-[0_1px_0_hsl(36_20%_84%),0_20px_40px_-30px_hsl(218_52%_16%/.35)] md:p-8">
                <AnimatePresence mode="wait" custom={dir}>
                  <motion.div key={step} custom={dir} initial={{ opacity: 0, x: 24 * dir }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 * dir }} transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}>
                    <div className="amber-rule mb-4" />
                    <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">Step {step + 1} of {STEPS.length}</p>
                    <h2 className="font-display mt-1 text-[28px] text-primary">{s.title}</h2>
                    <p className="text-[14px] text-muted-foreground">{s.blurb}</p>

                    {step < 4 ? (
                      <div className="mt-7 space-y-7">
                        {s.id === "location" && <LocationLookup address={draft.address} selection={location}
                          onSelect={selected => { update("address", selected.value); setLocation(selected); }}
                          onManual={() => { setLocation(null); setAck(false); }} />}
                        {visible.map((f) => (
                          <FieldRow key={f} field={f} draft={draft} check={checks[f]} showLocalError={touched.has(f)} localError={localError(f, draft)}
                            onChange={(v) => update(f, v)} onBlurCheck={() => runCheck(f)} onFocus={() => setActiveField(f)} onAsk={() => askAbout(f)} />
                        ))}
                        {s.id === "project" && draft.applicantRole === "Homeowner" && (
                          <p className="rounded-xl bg-muted px-4 py-3 text-[13px] text-muted-foreground">This simplified demo hides contractor details for homeowners. In the official application, provide contractor details if someone else will do the work, even when you own the property.</p>
                        )}
                      </div>
                    ) : (
                      <Review draft={draft} documents={documents.documents} missing={missing} checks={checks} ack={ack} setAck={setAck} onEdit={(f) => { go(stepOf(f)); setTimeout(() => document.getElementById(`f-${f}`)?.focus(), 380); }}
                        onComplete={() => setDoneAt(new Date().toISOString())} exports={exportsNode()} />
                    )}
                  </motion.div>
                </AnimatePresence>

                <div className="no-print mt-10 flex flex-wrap items-center gap-3 border-t border-border pt-5">
                  {step > 0 && <button onClick={() => go(step - 1)} className="inline-flex items-center gap-1.5 rounded-full px-4 py-2.5 text-sm font-medium hover:bg-muted" data-testid="button-back"><ArrowLeft className="h-4 w-4" />Back</button>}
                  {step < 4 && <button onClick={checkStep} className="rounded-full border border-input px-4 py-2.5 text-sm font-medium hover:border-primary" data-testid="button-check-step">Check this step</button>}
                  <div className="flex-1" />
                  {step < 4 && (
                    <button onClick={next} className="inline-flex items-center gap-1.5 rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90" data-testid="button-next">
                      {step === 3 ? "Review" : "Continue"}<ArrowRight className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </section>

              <div className="space-y-6 lg:sticky lg:top-6 lg:self-start">
                {step < 4 && <SamplePanel step={step} activeField={activeField} />}
                <SupportingDocuments manager={documents} />
                <div className="no-print flex flex-wrap gap-2 text-[13px]">
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <button className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-muted-foreground hover:bg-muted hover:text-destructive" data-testid="button-reset"><RotateCcw className="h-3.5 w-3.5" />Clear form answers</button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle className="font-display text-2xl text-primary">Clear this draft?</AlertDialogTitle>
                        <AlertDialogDescription>Every form answer will be cleared{documents.auth.user ? " and the empty draft will be saved to your account" : " from this browser"}. Uploaded documents and helper chat will stay. Remove documents separately if you are changing projects. Download a copy first if you want to keep the answers. This can't be undone.</AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel data-testid="button-reset-cancel">Keep my draft</AlertDialogCancel>
                        <AlertDialogAction onClick={resetAll} className="bg-destructive text-destructive-foreground hover:bg-destructive/90" data-testid="button-reset-confirm">Clear form answers</AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              </div>
            </div>
          </>
        )}
        </fieldset>
      </main>

      <footer className="no-print relative z-10 border-t border-border">
        <div className="mx-auto max-w-6xl px-5 py-6 text-[12px] leading-relaxed text-muted-foreground">
          Demo workflow based on the May 2020 guide. AI guidance also uses dated City sources checked November 20, 2026. This is not a full official application. See{" "}
          <a href="https://www.pittsburghpa.gov/Business-Development/Mobility-and-Infrastructure/Right-of-Way-Management/Applicant-Guidance" target="_blank" rel="noreferrer" className="underline">current DOMI applicant guidance</a>. Confirm requirements with the City:{" "}
          <a href={SUPPORT_MAIL} className="font-medium text-primary underline" data-testid="link-support">DOMIpermits@pittsburghpa.gov</a>.
        </div>
      </footer>

      {!helpOpen && !account.blocked && (
        <motion.button initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} onClick={() => setHelpOpen(true)}
          className="no-print fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 rounded-full bg-sidebar px-5 py-3.5 text-sm font-semibold text-sidebar-foreground shadow-[0_16px_40px_-12px_hsl(218_58%_10%/.6)] ring-2 ring-sidebar-primary/70" data-testid="button-open-help">
          <MessageCircleQuestion className="h-4 w-4 text-sidebar-primary" />Ask the helper
        </motion.button>
      )}
      <HelpPanel open={helpOpen && !account.blocked} onClose={() => setHelpOpen(false)} draft={draft} field={activeField} stepTitle={doneAt ? "Completion receipt" : s.title} seed={seed} onSeedUsed={() => setSeed(null)} onApply={(changes) => {
        changes.forEach(c => update(c.field, c.value));
        setAck(false); setDoneAt(null);
        changes.forEach(c => runCheck(c.field));
      }} />
    </div>
  );
}

function Review({ draft, documents, missing, checks, ack, setAck, onEdit, onComplete, exports }: {
  exports: ReactNode; draft: Draft; documents: PermitDocument[]; missing: FieldKey[]; checks: ReturnType<typeof useFieldChecks>["checks"]; ack: boolean; setAck: (v: boolean) => void; onEdit: (f: FieldKey) => void; onComplete: () => void;
}) {
  const ready = missing.length === 0 && ack;
  return (
    <div className="mt-6">
      {missing.length > 0 ? (
        <div className="rounded-xl border border-destructive/25 bg-destructive/5 p-4" data-testid="panel-missing">
          <p className="flex items-center gap-2 text-[14px] font-semibold text-destructive"><ShieldAlert className="h-4 w-4" />{missing.length} {missing.length === 1 ? "answer still needs" : "answers still need"} a look</p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {missing.map((f) => (
              <li key={f}><button onClick={() => onEdit(f)} className="rounded-full border border-destructive/30 bg-card px-3 py-1 text-[13px] hover:border-destructive" data-testid={`link-missing-${f}`}>{FIELDS[f].label} · {localError(f, draft)}</button></li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="rounded-xl bg-[hsl(158_38%_36%/.08)] px-4 py-3 text-[14px] text-[hsl(158_38%_26%)]" data-testid="text-all-complete">Every required answer is filled in. Nice work.</p>
      )}

      {STEPS.slice(0, 4).map((st) => (
        <div key={st.id} className="mt-6">
          <h3 className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">{st.title}</h3>
          <dl className="mt-2 divide-y divide-border rounded-xl border border-border">
            {st.fields.filter((f) => isVisible(f, draft)).map((f) => {
              const c = checks[f];
              const status = c?.phase === "done" && c.value === draft[f] ? c.feedback.status : null;
              return (
                <div key={f} className="flex items-start gap-3 px-4 py-3" data-testid={`review-${f}`}>
                  <div className="min-w-0 flex-1">
                    <dt className="text-[12px] font-semibold text-muted-foreground">{FIELDS[f].label}</dt>
                    <dd className={cn("mt-0.5 whitespace-pre-wrap break-words text-[14px]", !draft[f] && "italic text-muted-foreground")}>{draft[f] || "Not filled in"}</dd>
                    {status && status !== "valid" && <p className="mt-1 text-[12px] text-[hsl(32_80%_36%)]">Helper note: {status === "warning" ? "worth a second look" : "needs attention"} (not an official rejection)</p>}
                  </div>
                  <button onClick={() => onEdit(f)} className="no-print inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-medium text-primary hover:bg-muted" data-testid={`button-edit-${f}`}><Pencil className="h-3 w-3" />Edit</button>
                </div>
              );
            })}
          </dl>
        </div>
      ))}

      <AttachmentSummary documents={documents} />
      <label className="no-print mt-8 flex cursor-pointer gap-3 rounded-xl border border-input bg-muted/50 p-4 text-[14px] leading-relaxed" data-testid="label-ack">
        <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} className="mt-1 h-4 w-4 accent-[hsl(218_58%_20%)]" data-testid="checkbox-ack" />
        <span>I understand this is a proof of concept. My draft is <strong>not submitted to the City</strong>, the helper's notes are not official decisions or record checks, and I used fictional personal details. Any selected county location record is not permit approval.</span>
      </label>
      <button disabled={!ready} onClick={onComplete} className="no-print mt-4 w-full rounded-full bg-primary px-6 py-3.5 text-[15px] font-semibold text-primary-foreground transition-opacity disabled:cursor-not-allowed disabled:opacity-40" data-testid="button-complete">
        Finish demo draft
      </button>
      {!ready && <p className="mt-2 text-center text-[12px] text-muted-foreground">{missing.length ? "Fill in the answers listed above to finish." : "Tick the acknowledgement to finish."}</p>}
      <div className="no-print mt-8 border-t border-border pt-6" data-testid="panel-row-review-export">
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">Reference copy</p>
        <p className="mt-1 text-[13px] text-muted-foreground">Download your answers so far, even if incomplete. Downloading does not finish, submit or verify anything.</p>
        <div className="mt-3">{exports}</div>
      </div>
    </div>
  );
}

function Receipt({ draft, documents, doneAt, exports, onEdit, onReset }: { draft: Draft; documents: PermitDocument[]; doneAt: string; exports: ReactNode; onEdit: () => void; onReset: () => void }) {
  return (
    <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }} className="mx-auto max-w-3xl" data-testid="panel-receipt">
      <div className="rounded-2xl border-2 border-dashed border-accent bg-secondary/60 px-5 py-4 text-[14px] font-semibold text-secondary-foreground">
        NOT SUBMITTED. This draft was not sent to the City of Pittsburgh. To apply for real, use the official OneStopPGH portal.
      </div>
      <div className="mt-6 rounded-2xl border border-card-border bg-card p-6 md:p-10">
        <div className="amber-rule mb-4" />
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">Demo completion receipt · {new Date(doneAt).toLocaleString()}</p>
        <h1 className="font-display mt-2 text-[34px] leading-tight text-primary">Your practice draft is complete.</h1>
        <p className="mt-2 text-[15px] text-muted-foreground">Everything required is filled in and checked for completeness. That is not the same as verified against City records or approved.</p>
        <dl className="mt-8 grid gap-x-8 gap-y-4 sm:grid-cols-2">
          {FIELD_KEYS.filter((f) => isVisible(f, draft)).map((f) => (
            <div key={f} className={cn(FIELDS[f].kind === "textarea" && "sm:col-span-2")}>
              <dt className="text-[12px] font-semibold text-muted-foreground">{FIELDS[f].label}</dt>
              <dd className="mt-0.5 whitespace-pre-wrap break-words text-[14px]" data-testid={`receipt-${f}`}>{draft[f] || "Not provided"}</dd>
            </div>
          ))}
        </dl>
        <AttachmentSummary documents={documents} />
        <div className="no-print mt-8" data-testid="panel-row-receipt-export">{exports}</div>
        <div className="no-print mt-10 flex flex-wrap gap-2 border-t border-border pt-6">
          <button onClick={() => window.print()} className="inline-flex items-center gap-1.5 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground" data-testid="button-print"><Printer className="h-4 w-4" />Print</button>
          <button onClick={onEdit} className="inline-flex items-center gap-1.5 rounded-full px-4 py-2.5 text-sm font-medium hover:bg-muted" data-testid="button-receipt-edit"><Pencil className="h-4 w-4" />Edit answers</button>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <button className="inline-flex items-center gap-1.5 rounded-full px-4 py-2.5 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-destructive" data-testid="button-receipt-reset"><RotateCcw className="h-4 w-4" />Clear form answers</button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle className="font-display text-2xl text-primary">Clear form answers?</AlertDialogTitle>
                <AlertDialogDescription>This erases the form answers from this browser. Documents and helper chat stay. Remove attachments separately if you are changing projects. Download or print first if you want a copy.</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Keep it</AlertDialogCancel>
                <AlertDialogAction onClick={onReset} className="bg-destructive text-destructive-foreground hover:bg-destructive/90" data-testid="button-receipt-reset-confirm">Clear form answers</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>
      <div className="no-print mt-6 grid gap-4 sm:grid-cols-[1.4fr_1fr]">
        <a href={PORTAL_URL} target="_blank" rel="noreferrer" className="group rounded-2xl bg-sidebar p-6 text-sidebar-foreground" data-testid="link-receipt-portal">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-sidebar-primary">Next, for real</p>
          <p className="font-display mt-1 text-xl">Apply on the official OneStopPGH portal <ArrowRight className="inline h-4 w-4 transition-transform group-hover:translate-x-1" /></p>
          <p className="mt-1 text-[13px] text-sidebar-foreground/60">Current fees, documents, and contractor requirements are set there, not here.</p>
        </a>
        <a href={SUPPORT_MAIL} className="rounded-2xl border border-border bg-card p-6" data-testid="link-receipt-support">
          <Mail className="h-5 w-5 text-primary" />
          <p className="mt-2 font-semibold text-primary">Email DOMI permits</p>
          <p className="text-[13px] text-muted-foreground">DOMIpermits@pittsburghpa.gov</p>
        </a>
      </div>
    </motion.div>
  );
}
