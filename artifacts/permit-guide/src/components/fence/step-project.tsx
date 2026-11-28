import type { ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ACCESSORIES, FENCE_HEIGHTS, SCOPES, SITE_WORK_TYPES, YES_NO, showAccessories, showFenceHeight, showSiteWork } from "@/lib/fence";
import { Choices, Field, StepIntro, inputCls, toggleIn, type StepProps } from "./controls";

const Reveal = ({ show, children }: { show: boolean; children: ReactNode }) => (
  <AnimatePresence initial={false}>
    {show && <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}
      className="space-y-7 border-l-2 border-accent/70 pl-4">{children}</motion.div>}
  </AnimatePresence>
);

const UNOBSERVED_OPTIONS = "the answer choices for this question were not captured. Type your answer; nothing is invented here.";

export function StepProject({ draft, set, ask }: StepProps) {
  return (
    <div className="mt-7 space-y-7">
      <StepIntro>
        <li>Select the Scope of Work that best applies to your project. Based on your selection, additional questions will appear below for you to complete.</li>
        <li>Select all work scopes that apply.</li>
      </StepIntro>
      {(draft.structureType || draft.workType) && <p className="font-semibold text-primary" data-testid="text-project-heading">{draft.structureType || "Structure Type not chosen"}: {draft.workType || "Work Type not chosen"}</p>}
      <Field id="scope" label="Scope of Work" required group note="Select all that apply" onAsk={() => ask("Scope of Work")}>
        <Choices id="scope" multiple options={SCOPES} value={draft.scope} onToggle={o => set({ scope: toggleIn(draft.scope, o) })} />
      </Field>
      {draft.scope.includes("House") && <p className="rounded-xl bg-muted px-4 py-3 text-[13px] text-muted-foreground" data-testid="unobserved-house">Unobserved: follow-up questions for House were not captured, so none are shown.</p>}
      <Field id="proposed-use" label="Describe the Proposed Use" required onAsk={() => ask("Describe the Proposed Use")}>
        <textarea id="fx-proposed-use" rows={3} maxLength={2000} value={draft.proposedUse} onChange={e => set({ proposedUse: e.target.value })} className={inputCls} data-testid="input-proposed-use" />
      </Field>
      <Field id="multiple-units" label="Includes Multiple Detached Dwelling Units" required group onAsk={() => ask("Includes Multiple Detached Dwelling Units")}>
        <Choices id="multiple-units" options={YES_NO} value={draft.multipleUnits} onToggle={o => set({ multipleUnits: o })} />
      </Field>

      <Reveal show={showAccessories(draft)}>
        <Field id="accessories" label="Select the Other (Accessory) Structure Type" group note="Select all that apply" onAsk={() => ask("Select the Other (Accessory) Structure Type")}>
          <Choices id="accessories" multiple columns options={ACCESSORIES} value={draft.accessories} onToggle={o => set({ accessories: toggleIn(draft.accessories, o) })} />
        </Field>
        {draft.accessories.some(a => a !== "Fence") && <p className="text-[12px] text-muted-foreground" data-testid="unobserved-accessories">Unobserved: follow-up questions for accessory types other than Fence were not captured.</p>}
        <Reveal show={showFenceHeight(draft)}>
          <Field id="fence-height" label="What is the fence height?" required onAsk={() => ask("What is the fence height?")}>
            <select id="fx-fence-height" value={draft.fenceHeight} onChange={e => set({ fenceHeight: e.target.value })} className={inputCls} data-testid="select-fence-height">
              <option value="">(No selection)</option>
              {FENCE_HEIGHTS.map(h => <option key={h}>{h}</option>)}
            </select>
          </Field>
          {draft.fenceHeight === "> 6 Feet" && <p className="text-[12px] text-muted-foreground" data-testid="unobserved-tall-fence">Unobserved: the captured path used {"<="} 6 Feet. Requirements for taller fences were not captured.</p>}
        </Reveal>
      </Reveal>

      <Reveal show={showSiteWork(draft)}>
        {([["curb-cut", "Curb Cut Needed?", "curbCut"], ["land-disturbance", "Land Disturbance?", "landDisturbance"], ["impervious", "Impervious Surface?", "impervious"]] as const).map(([id, label, key]) => (
          <Field key={id} id={id} label={label} required unobserved={UNOBSERVED_OPTIONS} onAsk={() => ask(label)}>
            <input id={`fx-${id}`} value={draft[key]} maxLength={200} onChange={e => set({ [key]: e.target.value })} className={inputCls} data-testid={`input-${id}`} />
          </Field>
        ))}
        <Field id="site-work-type" label="Select the Site Work Type" onAsk={() => ask("Select the Site Work Type")}
          unobserved="whether more than one site work type can be chosen was not captured; this practice version takes one.">
          <select id="fx-site-work-type" value={draft.siteWorkType} onChange={e => set({ siteWorkType: e.target.value })} className={inputCls} data-testid="select-site-work-type">
            <option value="">(No selection)</option>
            {SITE_WORK_TYPES.map(h => <option key={h}>{h}</option>)}
          </select>
        </Field>
      </Reveal>
    </div>
  );
}
