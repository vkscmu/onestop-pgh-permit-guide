import { RotateCcw } from "lucide-react";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

export function ResetApplication({ application, onReset, disabled = false, accountSaved = false }: {
  application: string;
  onReset: () => void;
  disabled?: boolean;
  accountSaved?: boolean;
}) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <button type="button" disabled={disabled} data-testid="button-reset-application"
          className="no-print inline-flex items-center gap-1.5 rounded-full border border-sidebar-border px-3 py-2 text-[13px] text-sidebar-foreground hover:bg-sidebar-accent disabled:cursor-not-allowed disabled:opacity-50">
          <RotateCcw className="h-3.5 w-3.5" />Reset application
        </button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="font-display text-2xl text-primary">Reset {application}?</AlertDialogTitle>
          <AlertDialogDescription>
            This clears all form answers in this application and returns you to the first step.
            {accountSaved ? " The empty draft will be saved to the current project in your account." : " The empty draft will be saved in this browser."}
            {" "}Your other applications, uploaded documents, and helper chat will stay.
            Download a reference copy first if you want to keep these answers. This cannot be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel data-testid="button-reset-application-cancel">Keep my answers</AlertDialogCancel>
          <AlertDialogAction onClick={onReset} data-testid="button-reset-application-confirm"
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
            Reset application
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
