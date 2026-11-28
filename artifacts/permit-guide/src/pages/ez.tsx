import { useCallback, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowRight, Check, ExternalLink, Lock, MessageCircleQuestion } from "lucide-react";
import { useAuth } from "@workspace/replit-auth-web";
import { useEzDraft } from "@/hooks/use-ez-draft";
import { useEzGuide } from "@/hooks/use-ez-guide";
import {
  CAPTURE_DATE, EMPTY_EZ, EZ_STEPS, FINISH_STEP, LICENSE_STEP, TRADE_META, ezContext, finishBlocked, structureDescription, type EzDraft, type Trade,
} from "@/lib/ez";
import { PORTAL_URL } from "@/lib/intake";
import { cn } from "@/lib/utils";
import { buildEzReference } from "@/lib/reference-export";
import { ReferenceDownloads } from "@/components/reference-downloads";
import { SimulatorSwitcher } from "@/components/simulator-switcher";
import { ResetApplication } from "@/components/reset-application";
import { EligibilityFields } from "@/components/ez/eligibility-fields";
import { ScopePicker } from "@/components/ez/scope-picker";
import { ReadOnlySummary } from "@/components/ez/summary";
import { LicenseStep } from "@/components/ez/license-step";
import { EzGuidePanel } from "@/components/ez/guide-panel";
import { EzDraftPanel } from "@/components/ez/draft-panel";

export default function EzPage({ trade }: { trade: Trade }) {
  const auth = useAuth();
  if (auth.isLoading) return (
    <main className="mx-auto max-w-6xl space-y-4 p-8" role="status" aria-label={`Loading ${TRADE_META[trade].name} practice`}>
      <div className="h-10 w-2/3 animate-pulse rounded-xl bg-muted" /><div className="h-64 animate-pulse rounded-2xl bg-muted/70" />
    </main>
  );
  const u = auth.user;
  const name = u ? [u.firstName, u.lastName].filter(Boolean).join(" ").trim() || null : null;
  // Keyed remount: a different trade or account never shares in-memory state.
  return <EzSimulator key={`${trade}:${u?.id ?? "guest"}`} trade={trade} userId={u?.id ?? null} applicantName={name} />;
}

function EzSimulator({ trade, userId, applicantName }: { trade: Trade; userId: string | null; applicantName: string | null }) {
  const meta = TRADE_META[trade];
  const store = useEzDraft(trade, userId);
  const { draft, step, setDraft, setStep } = store;
  const guide = useEzGuide(trade, userId);
  const [dir, setDir] = useState(1);
  const [gateMsg, setGateMsg] = useState<string | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [seed, setSeed] = useState<string | null>(null);
  const [focusField, setFocusField] = useState<string | undefined>();

  const set = useCallback((patch: Partial<EzDraft>) => setDraft(d => ({ ...d, ...patch })), [setDraft]);
  const update = useCallback((fn: (d: EzDraft) => EzDraft) => setDraft(fn), [setDraft]);
  const ask = (label: string) => { setFocusField(label); setSeed(`Can you help me with "${label}"?`); setHelpOpen(true); };
  const onSeedUsed = useCallback(() => setSeed(null), []);
  const closeHelp = useCallback(() => setHelpOpen(false), []);

  const go = (n: number) => {
    if (n >= FINISH_STEP) { setDir(1); setStep(LICENSE_STEP); setGateMsg(finishBlocked()); return; }
    if (n > 0 && !draft.scope) { setGateMsg("Choose one work scope to open the application steps."); setStep(0); return; }
    setGateMsg(null); setDir(n > step ? 1 : -1); setStep(n);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const packet = buildEzReference(trade, draft, applicantName);

  const desc = structureDescription(trade, draft);
  const progress = (step / FINISH_STEP) * 100;
  const props = { trade, draft, set, update, ask };

  return (
    <div className="paper-grain relative min-h-[100dvh]">
      <header className="relative z-10 bg-sidebar text-sidebar-foreground">
        <div className="no-print bg-sidebar-primary text-sidebar-primary-foreground">
          <p className="mx-auto max-w-6xl px-5 py-1.5 text-center text-[12px] font-semibold tracking-wide" data-testid="text-ez-banner">Practice space · Never filed or paid · No license is checked or assigned</p>
        </div>
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-5">
          <div>
            <p className="text-[26px] font-bold leading-none tracking-tight">OneStop<span className="text-sidebar-primary">PGH</span></p>
            <p className="mt-1 font-mono text-[11px] uppercase tracking-[0.2em] text-sidebar-foreground/60">{meta.name} permit practice</p>
          </div>
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-[13px]">
            <span className="no-print mr-1 flex items-center gap-1.5 text-sidebar-foreground/70" data-testid="status-ez-saved">
              <span className={cn("h-1.5 w-1.5 rounded-full", store.error ? "bg-destructive" : "bg-sidebar-primary")} />
              {store.error ? "Browser save failed" : `Saved in this browser · ${userId ? "your account" : "guest"}`}
            </span>
            <SimulatorSwitcher current={trade} />
            <ResetApplication application={meta.name} onReset={() => { setDraft(EMPTY_EZ); setGateMsg(null); setDir(-1); setStep(0); }} />
            <a href={PORTAL_URL} target="_blank" rel="noreferrer" className="no-print inline-flex items-center gap-1.5 rounded-full border border-sidebar-border px-3 py-1.5 hover:border-sidebar-primary" data-testid="link-ez-portal">Official portal<ExternalLink className="h-3 w-3" /></a>
          </div>
        </div>
        <div className="h-1 bg-sidebar-accent"><motion.div className="h-full bg-sidebar-primary" animate={{ width: `${progress}%` }} transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }} /></div>
      </header>

      <main className="relative z-10 mx-auto max-w-6xl px-5 pb-32 pt-8 md:pt-12">
        {store.error && <p role="alert" className="mb-4 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-[13px] text-destructive" data-testid="text-ez-storage-error">{store.error}</p>}
        <div className="max-w-2xl">
          <h1 className="font-display text-[34px] leading-[1.1] text-primary md:text-[44px]">See every {meta.short.toLowerCase()} question before you apply.</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">Labels, choices and defaults mirror a captured OneStopPGH {meta.name} application. You start blank. Nothing here is filed, paid or sent to the City.</p>
        </div>

        <nav className="no-print mt-8 flex gap-1 overflow-x-auto pb-1" aria-label="Steps">
          {EZ_STEPS.map((st, i) => (
            <button key={st.id} type="button" onClick={() => go(i)} aria-current={i === step ? "step" : undefined} data-testid={`tab-ez-${st.id}`}
              className={cn("flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-[13px] font-medium transition-colors", i === step ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted")}>
              <span className={cn("flex h-5 w-5 items-center justify-center rounded-full font-mono text-[10px]", i === step ? "bg-accent text-accent-foreground" : i < step ? "bg-[hsl(158_38%_36%)] text-primary-foreground" : "border border-current")}>
                {i === FINISH_STEP ? <Lock className="h-3 w-3" /> : i < step ? <Check className="h-3 w-3" /> : i === 0 ? "E" : i}
              </span>
              {st.title}
            </button>
          ))}
        </nav>

        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:gap-8">
          <section className="min-w-0 rounded-2xl border border-card-border bg-card p-5 shadow-[0_1px_0_hsl(36_20%_84%),0_20px_40px_-30px_hsl(218_52%_16%/.35)] md:p-8">
            <dl className="grid grid-cols-1 gap-3 rounded-xl bg-muted/50 px-4 py-3 text-[12.5px] sm:grid-cols-2" data-testid="panel-ez-header">
              <div className="min-w-0"><dt className="text-muted-foreground">Description (Structure type - work type)</dt>
                <dd className="mt-0.5 break-words font-mono text-primary" data-testid="text-ez-description">{desc ?? "Not captured for this structure type"}</dd></div>
              <div className="min-w-0"><dt className="text-muted-foreground">Permit Location</dt>
                <dd className="mt-0.5 break-words font-mono text-primary" data-testid="text-ez-permit-location">{draft.displayAddress || "-"}</dd></div>
            </dl>
            <AnimatePresence mode="wait" custom={dir}>
              <motion.div key={step} initial={{ opacity: 0, x: 24 * dir }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 * dir }} transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }} className="mt-6">
                <div className="amber-rule mb-4" />
                <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">{step === 0 ? "Before the steps" : `Step ${step} of 3`}</p>
                <h2 className="font-display mt-1 text-[28px] text-primary">{EZ_STEPS[step].title}</h2>
                {gateMsg && <p role="alert" className="mt-3 rounded-xl bg-destructive/10 px-4 py-3 text-[13px] font-medium text-destructive" data-testid="text-ez-gate">{gateMsg}</p>}
                {step === 0 && <div className="mt-7 space-y-8"><EligibilityFields {...props} /><ScopePicker {...props} /></div>}
                {step === 1 && <div className="mt-7 space-y-8"><EligibilityFields {...props} /><ScopePicker {...props} /><ReadOnlySummary trade={trade} draft={draft} applicantName={applicantName} /></div>}
                {step === 2 && <>
                  <LicenseStep {...props} />
                  <div className="no-print mt-8 rounded-2xl border border-dashed border-accent bg-secondary/30 p-5" data-testid="panel-ez-export">
                    <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">Practice handoff</p>
                    <p className="font-display mt-1 text-xl text-primary">Take your answers to the official portal</p>
                    <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">This is the last captured step. City Finish, fees and final attestations were not captured and stay locked. Your reference can be incomplete; no license or upload is required to download it. Downloading does not file or submit anything.</p>
                    <div className="mt-3"><ReferenceDownloads packet={packet} /></div>
                  </div>
                </>}
              </motion.div>
            </AnimatePresence>
            <div className="no-print mt-10 flex flex-wrap items-center gap-3 border-t border-border pt-5">
              {step > 0 && <button type="button" onClick={() => go(step - 1)} className="inline-flex items-center gap-1.5 rounded-full px-4 py-2.5 text-sm font-medium hover:bg-muted" data-testid="button-ez-back"><ArrowLeft className="h-4 w-4" />Back</button>}
              <div className="flex-1" />
              <button type="button" onClick={() => go(step + 1)} className="inline-flex items-center gap-1.5 rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90" data-testid="button-ez-next">
                {step === LICENSE_STEP ? "Go to Finish" : "Continue"}<ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </section>

          <aside className="no-print min-w-0 space-y-5 lg:sticky lg:top-6 lg:self-start">
            <div className="rounded-2xl border border-dashed border-accent bg-secondary/40 p-5 text-[13px] text-secondary-foreground" data-testid="text-ez-finish-note">
              <p className="flex items-center gap-2 font-semibold"><Lock className="h-3.5 w-3.5" />Finish was not captured</p>
              <p className="mt-1 leading-relaxed">The capture stopped at License Selection. Fees, final attestations, payment and submission were never seen, so this practice ends there.</p>
            </div>
            <EzDraftPanel trade={trade} signedIn={!!userId} savedAt={store.savedAt} onSave={() => store.saveNow()} onDownload={() => go(LICENSE_STEP)}
              onClear={() => { setDraft(EMPTY_EZ); setGateMsg(null); setStep(0); }} />
            <div className="rounded-2xl bg-sidebar p-5 text-sidebar-foreground">
              <p className="font-display text-lg">Unsure what a field wants?</p>
              <p className="mt-1 text-[13px] text-sidebar-foreground/70">The typed {meta.name} guide explains fields from the captured reference. It never fills answers or checks licenses.</p>
              <button type="button" onClick={() => setHelpOpen(true)} className="mt-3 inline-flex items-center gap-2 rounded-full bg-sidebar-primary px-4 py-2 text-sm font-semibold text-sidebar-primary-foreground" data-testid="button-open-ez-guide"><MessageCircleQuestion className="h-4 w-4" />Open guide</button>
            </div>
          </aside>
        </div>
      </main>

      <footer className="no-print relative z-10 border-t border-border">
        <div className="mx-auto max-w-6xl px-5 py-6 text-[12px] leading-relaxed text-muted-foreground">
          Based on one captured OneStopPGH {meta.name} application ({CAPTURE_DATE}). The portal may change; unvisited branches are marked, not guessed. For a real permit use the <a href={PORTAL_URL} target="_blank" rel="noreferrer" className="underline">official portal</a>.
        </div>
      </footer>

      {!helpOpen && (
        <motion.button type="button" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} onClick={() => setHelpOpen(true)}
          className="no-print fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 rounded-full bg-sidebar px-5 py-3.5 text-sm font-semibold text-sidebar-foreground shadow-[0_16px_40px_-12px_hsl(218_58%_10%/.6)] ring-2 ring-sidebar-primary/70" data-testid="button-ez-fab-guide">
          <MessageCircleQuestion className="h-4 w-4 text-sidebar-primary" />Ask the {meta.short.toLowerCase()} guide
        </motion.button>
      )}
      <EzGuidePanel trade={trade} open={helpOpen} onClose={closeHelp} guide={guide} context={ezContext(trade, draft, step, focusField)} seed={seed} onSeedUsed={onSeedUsed} />
    </div>
  );
}
