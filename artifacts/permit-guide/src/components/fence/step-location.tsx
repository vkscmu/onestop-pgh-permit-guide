import { useRef, useState } from "react";
import { Search, FlaskConical } from "lucide-react";
import { useLookupLocation } from "@workspace/api-client-react";
import { CAPTURED_PARCEL, CMU_DISPLAY_ADDRESSES, type ParcelRow } from "@/lib/fence";
import { cn } from "@/lib/utils";
import { Field, StepIntro, inputCls, type StepProps } from "./controls";

type Results = { source: ParcelRow["source"]; rows: ParcelRow[]; status?: string; checkedAt?: string };

export const displayOptionsFor = (p: ParcelRow | null) =>
  !p ? [] : p.source === "captured-example" && p.parcelNumber === CAPTURED_PARCEL.parcelNumber ? CMU_DISPLAY_ADDRESSES : p.address ? [p.address] : [];

export function StepLocation({ draft, set, ask }: StepProps) {
  const [results, setResults] = useState<Results | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const seq = useRef(0);
  const { mutateAsync } = useLookupLocation();

  const changeQuery = (parcelSearch: string) => { seq.current++; setResults(null); setFailed(false); setBusy(false); set({ parcelSearch, parcel: null, displayAddress: "" }); };
  const newSearch = () => set({ parcel: null, displayAddress: "" });

  const searchCounty = async () => {
    const q = draft.parcelSearch.trim();
    if (q.length < 3) return;
    const n = ++seq.current; newSearch(); setBusy(true); setFailed(false); setResults(null);
    try {
      const kind = /^\d{4}-?[a-z]/i.test(q) ? "parcel" : "address";
      const r = await mutateAsync({ data: { query: q, kind } });
      if (n !== seq.current) return;
      setResults({ source: "county", status: r.status, checkedAt: r.checkedAt, rows: r.records.filter(x => x.parcelId).map(x => ({ parcelNumber: x.parcelId, address: x.address, netAcres: "", source: "county" })) });
    } catch { if (n === seq.current) setFailed(true); }
    finally { if (n === seq.current) setBusy(false); }
  };
  const loadCaptured = () => {
    seq.current++; setBusy(false); setFailed(false); newSearch();
    set({ parcelSearch: CAPTURED_PARCEL.address, parcel: null, displayAddress: "" });
    setResults({ source: "captured-example", rows: [{ ...CAPTURED_PARCEL, source: "captured-example" }] });
  };
  const options = displayOptionsFor(draft.parcel);

  return (
    <div className="mt-7 space-y-7">
      <StepIntro><li>Search for the property first, pick a parcel, then choose its Display Address.</li></StepIntro>
      <Field id="parcel-search" label="Search Parcels/Addresses" onAsk={() => ask("Search Parcels/Addresses")}
        note="Live search uses Allegheny County address records, which do not include Net Acres or the portal's Display Address list. A match is not ownership verification or approval.">
        <div className="mt-2 flex flex-col gap-2 sm:flex-row">
          <input id="fx-parcel-search" type="search" value={draft.parcelSearch} maxLength={300} onChange={e => changeQuery(e.target.value)}
            onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); void searchCounty(); } }} className={inputCls + " mt-0 flex-1"} placeholder="Address or parcel number" data-testid="input-parcel-search" />
          <button type="button" onClick={() => void searchCounty()} disabled={busy || draft.parcelSearch.trim().length < 3}
            className="inline-flex items-center justify-center gap-1.5 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-40" data-testid="button-parcel-search"><Search className="h-4 w-4" />Search county records</button>
        </div>
        <button type="button" onClick={loadCaptured} className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-dashed border-accent px-3.5 py-1.5 text-[13px] font-medium text-secondary-foreground hover:bg-secondary/60" data-testid="button-captured-search">
          <FlaskConical className="h-3.5 w-3.5" />Show captured example search (not live)
        </button>
      </Field>

      {busy && <div role="status" className="space-y-2" aria-label="Searching"><div className="h-9 animate-pulse rounded-lg bg-muted" /><div className="h-9 animate-pulse rounded-lg bg-muted/70" /></div>}
      {failed && <p role="alert" className="rounded-xl bg-destructive/5 p-3 text-[13px] text-destructive">County lookup failed. <button type="button" className="font-semibold underline" onClick={() => void searchCounty()} data-testid="button-parcel-retry">Retry</button></p>}
      {results && (
        <div data-testid="panel-parcel-results">
          <p className="text-[14px] font-semibold text-primary">Parcel</p>
          {results.source === "captured-example"
            ? <p className="mt-1 text-[12px] font-medium text-secondary-foreground" data-testid="text-captured-label">Captured example from the reference screenshot. Not a live county lookup. The CMU location is illustrative, not a real project.</p>
            : <p className="mt-1 text-[12px] text-muted-foreground">Allegheny County records{results.checkedAt ? ` · checked ${new Date(results.checkedAt).toLocaleString()}` : ""}{results.status === "unavailable" ? " · lookup unavailable right now" : ""}</p>}
          {results.rows.length ? (
            <div className="mt-2 overflow-x-auto rounded-xl border border-border">
              <table className="w-full min-w-[460px] text-left text-[14px]">
                <thead className="bg-muted/60 text-[12px] text-muted-foreground"><tr><th className="p-2.5"><span className="sr-only">Select</span></th><th className="p-2.5">Parcel Number</th><th className="p-2.5">Address</th><th className="p-2.5">Net Acres</th></tr></thead>
                <tbody className="divide-y divide-border">
                  {results.rows.map(r => {
                    const on = draft.parcel?.parcelNumber === r.parcelNumber && draft.parcel.source === r.source;
                    return (
                      <tr key={r.parcelNumber + r.address} className={cn(on && "bg-primary/[.05]")}>
                        <td className="p-2.5"><input type="radio" name="parcel" checked={on} aria-label={`Select parcel ${r.parcelNumber}`}
                          onChange={() => set({ parcel: r, displayAddress: "" })} className="h-4 w-4 accent-[hsl(218_58%_20%)]" data-testid={`radio-parcel-${r.parcelNumber}`} /></td>
                        <td className="p-2.5 font-mono text-[13px]">{r.parcelNumber}</td><td className="p-2.5">{r.address}</td>
                        <td className="p-2.5">{r.netAcres || <span className="text-[12px] text-muted-foreground">Not in county lookup</span>}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : <p className="mt-2 rounded-xl bg-muted p-4 text-[13px] text-muted-foreground">No parcels matched. Try the street number and name, or a parcel number.</p>}
        </div>
      )}
      {draft.parcel && !results && <p className="rounded-xl bg-muted px-4 py-3 text-[13px]" data-testid="text-selected-parcel">Selected parcel {draft.parcel.parcelNumber} · {draft.parcel.address}{draft.parcel.source === "captured-example" ? " (captured example, not live)" : " (county record)"}</p>}

      <Field id="display-address" label="Display Address" required onAsk={() => ask("Display Address")}
        note={!draft.parcel ? "Select a parcel to see its addresses." : draft.parcel.source === "captured-example" ? "Addresses observed for the captured CMU parcel only." : undefined}
        unobserved={draft.parcel?.source === "county" ? "the portal's Display Address list for this parcel was not captured. Only the county record's address is offered." : undefined}>
        <select id="fx-display-address" value={draft.displayAddress} disabled={!draft.parcel} onChange={e => set({ displayAddress: e.target.value })} className={inputCls + " disabled:opacity-50"} data-testid="select-display-address">
          <option value="">(No selection)</option>
          {options.map(o => <option key={o}>{o}</option>)}
        </select>
      </Field>
      <Field id="specific-location" label="Applicant Specific Location" onAsk={() => ask("Applicant Specific Location")} note="For example, where on the lot the fence runs.">
        <textarea id="fx-specific-location" rows={3} maxLength={2000} value={draft.specificLocation} onChange={e => set({ specificLocation: e.target.value })} className={inputCls} data-testid="input-specific-location" />
      </Field>
    </div>
  );
}
