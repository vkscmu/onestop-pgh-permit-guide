import { Field, inputCls } from "@/components/fence/controls";
import { STRUCTURE_TYPES, changeStructure, onCapturedPath } from "@/lib/ez";
import { PropertySearch } from "./property-search";
import type { EzStepProps } from "./types";

/** Eligibility inputs. Editable both before the scope picker and on Getting Started. */
export function EligibilityFields(props: EzStepProps) {
  const { trade, draft, set, update, ask } = props;
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
        <Field id="ez-structure-type" label="Structure Type:" required onAsk={() => ask("Structure Type:")}>
          <select id="fx-ez-structure-type" value={draft.structureType} onChange={e => update(d => changeStructure(d, e.target.value))}
            className={inputCls} data-testid="select-ez-structure-type">
            <option value="">(No selection)</option>
            {STRUCTURE_TYPES.map(o => <option key={o} value={o}>{o}</option>)}
          </select>
        </Field>
        <Field id="ez-total-value" label="Total Project Value" onAsk={() => ask("Total Project Value")}
          note="No required marker was shown. That does not prove it is optional.">
          <input id="fx-ez-total-value" type="number" inputMode="decimal" min={0} step="0.01" value={draft.totalProjectValue}
            onChange={e => set({ totalProjectValue: e.target.value })} className={inputCls} placeholder="0.00" data-testid="input-ez-total-value" />
        </Field>
      </div>
      {draft.structureType && !onCapturedPath(draft) && (
        <p className="rounded-xl border border-dashed border-accent bg-secondary/40 px-4 py-3 text-[13px] text-secondary-foreground" data-testid="text-ez-structure-limit">
          Only Residential - Single Family was followed past this point. For {draft.structureType}, the scope buttons below are shown for reference; what the portal does next was not captured, so no eligibility or defaults are invented.
        </p>
      )}
      {trade === "electrical" && (
        <Field id="ez-spid" label="Duquesne Light Look Up Number (SPID #)" onAsk={() => ask("Duquesne Light Look Up Number (SPID #)")}
          note="Shown on EZ Electrical only. No required marker was observed.">
          <input id="fx-ez-spid" type="text" maxLength={60} value={draft.spid} onChange={e => set({ spid: e.target.value })} className={inputCls} data-testid="input-ez-spid" />
        </Field>
      )}
      <PropertySearch {...props} />
    </div>
  );
}
