import type { EzDraft, Trade } from "@/lib/ez";

export interface EzStepProps {
  trade: Trade;
  draft: EzDraft;
  set: (patch: Partial<EzDraft>) => void;
  update: (fn: (d: EzDraft) => EzDraft) => void;
  ask: (label: string) => void;
}
