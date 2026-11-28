import { AnimatePresence, motion } from "framer-motion";
import { Info, Search } from "lucide-react";
import { Field, inputCls } from "@/components/fence/controls";
import { LICENSE_RULES, SELF_PERFORMANCE_WORDING, TRADE_META, licenseFormatOk, onCapturedPath, selfPerformanceAvailable } from "@/lib/ez";
import type { EzStepProps } from "./types";

export function LicenseStep({ trade, draft, set, ask }: EzStepProps) {
  const meta = TRADE_META[trade];
  const selfPerf = selfPerformanceAvailable(trade, draft);
  const showLookup = !(selfPerf && draft.nonContractor);
  const n = draft.licenseNumber.trim();

  return (
    <div className="mt-7 space-y-7">
      <ul className="space-y-2 text-[13.5px] leading-relaxed text-muted-foreground" data-testid="list-ez-license-rules">
        {LICENSE_RULES.map(r => <li key={r} className="flex gap-2"><span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-accent" />{r}</li>)}
      </ul>

      {selfPerf && (
        <div className="space-y-3 rounded-xl border border-border bg-muted/40 p-4" data-testid="panel-ez-self-performance">
          <label className="flex cursor-pointer items-start gap-3 text-[14px] font-semibold text-primary">
            <input type="checkbox" checked={draft.nonContractor} onChange={e => set({ nonContractor: e.target.checked, selfAttest: false })}
              className="mt-0.5 h-4 w-4 accent-[hsl(218_58%_20%)]" data-testid="checkbox-ez-non-contractor" />
            Enter Non-Contractor Applicant
          </label>
          <p className="pl-7 text-[12px] text-muted-foreground">Observed only for REPLACEMENT OF DEVICES/FIXTURES (MINOR ALTERATION).</p>
          <AnimatePresence initial={false}>
            {draft.nonContractor && (
              <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.2 }} className="pl-7">
                <p className="text-[13px] font-semibold text-primary">Self Performance Attestation</p>
                <label className="mt-1.5 flex cursor-pointer items-start gap-3 text-[14px] leading-relaxed">
                  <input type="checkbox" checked={draft.selfAttest} onChange={e => set({ selfAttest: e.target.checked })}
                    className="mt-1 h-4 w-4 shrink-0 accent-[hsl(218_58%_20%)]" data-testid="checkbox-ez-self-attest" />
                  <span>{SELF_PERFORMANCE_WORDING}</span>
                </label>
                <p className="mt-2 rounded-lg border border-dashed border-accent/70 bg-secondary/40 px-2.5 py-1.5 text-[12px] text-secondary-foreground" data-testid="text-ez-attest-practice">
                  Practice only. Checking this does not verify that you qualify and is not a real attestation to the City. Finish stays blocked.
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
      {trade === "mechanical" && (
        <p className="flex gap-2 rounded-xl bg-muted/60 px-4 py-3 text-[12.5px] text-muted-foreground" data-testid="text-ez-mech-no-self">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />No non-contractor or self-performance checkbox was shown for either mechanical scope, even though the portal's general text mentions minor-alteration self-performance. None is offered here.
        </p>
      )}
      {trade === "electrical" && !selfPerf && draft.structureType && !onCapturedPath(draft) && draft.scope === "replacement-devices" && (
        <p className="rounded-xl border border-dashed border-accent bg-secondary/40 px-4 py-3 text-[12.5px] text-secondary-foreground" data-testid="text-ez-self-not-captured">
          Whether self-performance is offered for {draft.structureType} was not captured, so it is not shown.
        </p>
      )}

      {showLookup && (
        <Field id="ez-license" label="City License Number" required onAsk={() => ask("City License Number")}
          note={`Format shown by the portal: ${meta.licenseFormat}`}>
          <div className="mt-2 flex flex-col gap-2 sm:flex-row">
            <input id="fx-ez-license" type="search" value={draft.licenseNumber} maxLength={40} autoComplete="off"
              onChange={e => set({ licenseNumber: e.target.value, licenseSearched: false })}
              onKeyDown={e => { if (e.key === "Enter" && n) { e.preventDefault(); set({ licenseSearched: true }); } }}
              className={inputCls + " mt-0 flex-1 font-mono uppercase"} placeholder={meta.licenseFormat.split(" or ")[0]} data-testid="input-ez-license" />
            <button type="button" onClick={() => set({ licenseSearched: true })} disabled={!n}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full border border-primary px-5 py-2.5 text-sm font-semibold text-primary hover:bg-primary/5 disabled:opacity-40" data-testid="button-ez-license-search">
              <Search className="h-4 w-4" />Look up
            </button>
          </div>
          <AnimatePresence>
            {draft.licenseSearched && n && (
              <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-3 rounded-xl border border-border bg-card p-4 text-[13px] leading-relaxed" data-testid="panel-ez-license-result" role="status">
                <p className="font-semibold text-primary">No live license check in this practice space</p>
                <p className="mt-1 text-muted-foreground">
                  The real portal searches the City license list here. This simulator is not connected to it, so it cannot confirm, show or assign any license. That says nothing about whether a matching license exists.
                </p>
                <p className="mt-2 text-[12px]" data-testid="text-ez-license-format">
                  {licenseFormatOk(trade, n) ? `"${n.toUpperCase()}" fits the ${meta.licensePrefix} pattern shown by the portal.` : `"${n.toUpperCase()}" does not fit the pattern shown (${meta.licenseFormat}). Check the number on the license.`}
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        </Field>
      )}
    </div>
  );
}
