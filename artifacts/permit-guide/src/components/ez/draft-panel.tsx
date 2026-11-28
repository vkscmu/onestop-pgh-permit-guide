import { Download, HardDriveDownload, RotateCcw } from "lucide-react";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { TRADE_META, type Trade } from "@/lib/ez";

const btn = "inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-[13px] text-muted-foreground hover:bg-muted hover:text-primary";

export function EzDraftPanel({ trade, signedIn, savedAt, onSave, onDownload, onClear }: {
  trade: Trade; signedIn: boolean; savedAt: string | null; onSave: () => void; onDownload: () => void; onClear: () => void;
}) {
  const name = TRADE_META[trade].name;
  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">Your practice draft</p>
      <p className="mt-2 text-[13px] text-muted-foreground" data-testid="text-ez-save-detail">
        {name} answers are saved only in this browser{signedIn ? " for your signed-in account" : " as a guest"}, separate from your other simulators. {savedAt ? `Last saved ${new Date(savedAt).toLocaleTimeString()}.` : "Not saved yet."} Not stored on our server.
      </p>
      <div className="mt-3 flex flex-wrap gap-1">
        <button type="button" onClick={onSave} className={btn} data-testid="button-ez-save"><HardDriveDownload className="h-3.5 w-3.5" />Save locally</button>
        <button type="button" onClick={onDownload} className={btn} data-testid="button-ez-download"><Download className="h-3.5 w-3.5" />PDF / JSON reference</button>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <button type="button" className={btn} data-testid="button-ez-reset"><RotateCcw className="h-3.5 w-3.5" />Clear answers</button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle className="font-display text-2xl text-primary">Clear {name} answers?</AlertDialogTitle>
              <AlertDialogDescription>Every {name} answer in this browser{signedIn ? " for this account" : " for guests"} will be cleared. Guide chat and your other simulators are unaffected.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel data-testid="button-ez-reset-cancel">Keep my answers</AlertDialogCancel>
              <AlertDialogAction onClick={onClear} className="bg-destructive text-destructive-foreground hover:bg-destructive/90" data-testid="button-ez-reset-confirm">Clear answers</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </div>
  );
}
