import { useState } from "react";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { STRUCTURE_TYPES, WORK_TYPES, hasDependentAnswers, resetDependents } from "@/lib/fence";
import { Choices, Field, StepIntro, inputCls, type StepProps } from "./controls";

type Pending = { key: "structureType" | "workType"; label: string; value: string };

export function StepStart({ draft, set, ask }: StepProps) {
  const [pending, setPending] = useState<Pending | null>(null);
  const change = (key: Pending["key"], label: string, value: string) => {
    if (draft[key] === value) return; // reselecting keeps every answer
    if (draft[key] && hasDependentAnswers(draft)) setPending({ key, label, value });
    else set({ [key]: value });
  };
  return (
    <div className="mt-7 space-y-7">
      <StepIntro><li>Pick the structure and work type for your project. Start with your own answers; no project type is selected for you.</li></StepIntro>
      <Field id="structure-type" label="Structure Type" required group onAsk={() => ask("Structure Type")}>
        <Choices id="structure-type" options={STRUCTURE_TYPES} value={draft.structureType} onToggle={v => change("structureType", "Structure Type", v)} />
      </Field>
      <Field id="work-type" label="Work Type" required group onAsk={() => ask("Work Type")}
        note="In the captured portal, changing Work Type (even reselecting it) reset the questionnaire. Here your Project Information answers are kept unless you choose to reset them.">
        <Choices id="work-type" options={WORK_TYPES} value={draft.workType} onToggle={v => change("workType", "Work Type", v)} />
      </Field>
      <Field id="description" label="Describe the Proposed Work" onAsk={() => ask("Describe the Proposed Work")}>
        <textarea id="fx-description" rows={4} maxLength={2000} value={draft.description} onChange={e => set({ description: e.target.value })} className={inputCls} data-testid="input-description" />
      </Field>
      <Field id="value" label="What is the Value of the Construction?" onAsk={() => ask("What is the Value of the Construction?")} note="Construction value for this practice draft.">
        <input id="fx-value" type="number" inputMode="decimal" step="0.01" min={0} value={draft.value} onChange={e => set({ value: e.target.value })} className={inputCls} data-testid="input-value" />
      </Field>
      <Field id="parent-number" label="Building and Development Application Parent Number" onAsk={() => ask("Building and Development Application Parent Number")}
        unobserved="the portal offered a search here. This practice space has no official lookup, so the number you type is not verified.">
        <input id="fx-parent-number" value={draft.parentNumber} maxLength={60} onChange={e => set({ parentNumber: e.target.value })} className={inputCls} placeholder="Manual entry, unverified" data-testid="input-parent-number" />
      </Field>

      <AlertDialog open={!!pending} onOpenChange={o => { if (!o) setPending(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display text-2xl text-primary">Change {pending?.label}?</AlertDialogTitle>
            <AlertDialogDescription>You already answered Project Information questions. Keep them, or reset them to start fresh for "{pending?.value}". Other steps and uploaded files are not affected either way.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="button-worktype-cancel">Cancel</AlertDialogCancel>
            <AlertDialogAction className="bg-muted text-primary hover:bg-muted/80" onClick={() => { if (pending) set({ [pending.key]: pending.value }); setPending(null); }} data-testid="button-worktype-keep">Change and keep answers</AlertDialogAction>
            <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={() => { if (pending) set({ ...resetDependents(draft), [pending.key]: pending.value }); setPending(null); }} data-testid="button-worktype-reset">Change and reset</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
