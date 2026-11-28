import { useRef, useState } from "react";
import { Search } from "lucide-react";
import { useLookupLocation, type LocationResult } from "@workspace/api-client-react";
import { Field, inputCls } from "@/components/fence/controls";
import { cn } from "@/lib/utils";
import type { EzParcel } from "@/lib/ez";
import type { EzStepProps } from "./types";

type Results = { status: LocationResult["status"]; checkedAt: string; truncated: boolean; rows: EzParcel[] };

/** Live Allegheny County search. No captured or fake parcels are ever offered. */
export function PropertySearch({ draft, set, ask }: EzStepProps) {
  const [results, setResults] = useState<Results | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const seq = useRef(0);
  const { mutateAsync } = useLookupLocation();

  const changeQuery = (parcelSearch: string) => {
    seq.current++; setResults(null); setFailed(false); setBusy(false);
    set({ parcelSearch, parcel: null, displayAddress: "" });
  };
  const search = async () => {
    const q = draft.parcelSearch.trim();
    if (q.length < 3) return;
    const n = ++seq.current;
    set({ parcel: null, displayAddress: "" }); setBusy(true); setFailed(false); setResults(null);
    try {
      const kind = /^\d{4}-?[a-z]/i.test(q) ? "parcel" : "address";
      const r = await mutateAsync({ data: { query: q, kind } });
      if (n !== seq.current) return;
      setResults({
        status: r.status, checkedAt: r.checkedAt, truncated: r.truncated,
        rows: r.records.filter(x => x.parcelId).map(x => ({ parcelNumber: x.parcelId, address: x.address, netAcres: null, source: "county", checkedAt: r.checkedAt })),
      });
    } catch { if (n === seq.current) setFailed(true); }
    finally { if (n === seq.current) setBusy(false); }
  };
  const p = draft.parcel;

  return (
    <div className="space-y-6">
      <Field id="ez-parcel-search" label="Search Parcels/Addresses" onAsk={() => ask("Search Parcels/Addresses")}
        note="Search by street number and street name or full parcel number. This practice search uses Allegheny County records. A match is not ownership verification or approval.">
        <div className="mt-2 flex flex-col gap-2 sm:flex-row">
          <input id="fx-ez-parcel-search" type="search" value={draft.parcelSearch} maxLength={300} onChange={e => changeQuery(e.target.value)}
            onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); void search(); } }}
            className={inputCls + " mt-0 flex-1"} placeholder="Street number and name, or parcel number" data-testid="input-ez-parcel-search" />
          <button type="button" onClick={() => void search()} disabled={busy || draft.parcelSearch.trim().length < 3}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-40" data-testid="button-ez-parcel-search">
            <Search className="h-4 w-4" />Search county records
          </button>
        </div>
      </Field>

      {busy && <div role="status" aria-label="Searching county records" className="space-y-2"><div className="h-9 animate-pulse rounded-lg bg-muted" /><div className="h-9 animate-pulse rounded-lg bg-muted/70" /></div>}
      {failed && <p role="alert" className="rounded-xl bg-destructive/5 p-3 text-[13px] text-destructive" data-testid="text-ez-parcel-error">County lookup failed. <button type="button" className="font-semibold underline" onClick={() => void search()} data-testid="button-ez-parcel-retry">Retry</button></p>}

      {results && (
        <div data-testid="panel-ez-parcel-results">
          <p className="text-[12px] text-muted-foreground">Allegheny County records · checked {new Date(results.checkedAt).toLocaleString()}{results.truncated ? " · showing the first matches, refine to narrow" : ""}</p>
          {results.status === "unavailable" ? (
            <p className="mt-2 rounded-xl bg-secondary p-4 text-[13px] text-secondary-foreground" data-testid="text-ez-lookup-unavailable">The county lookup is unavailable right now, so nothing can be selected. Try again shortly.</p>
          ) : results.rows.length ? (
            <div className="mt-2 overflow-x-auto rounded-xl border border-border">
              <table className="w-full min-w-[440px] text-left text-[14px]">
                <thead className="bg-muted/60 text-[12px] text-muted-foreground"><tr><th className="p-2.5"><span className="sr-only">Select</span></th><th className="p-2.5">Parcel Number</th><th className="p-2.5">Address</th><th className="p-2.5">Net Acres</th></tr></thead>
                <tbody className="divide-y divide-border">
                  {results.rows.map(r => {
                    const on = p?.parcelNumber === r.parcelNumber && p.address === r.address;
                    return (
                      <tr key={r.parcelNumber + r.address} className={cn("transition-colors", on && "bg-primary/[.05]")}>
                        <td className="p-2.5"><input type="radio" name="ez-parcel" checked={on} aria-label={`Select parcel ${r.parcelNumber}`}
                          onChange={() => set({ parcel: r, displayAddress: "" })} className="h-4 w-4 accent-[hsl(218_58%_20%)]" data-testid={`radio-ez-parcel-${r.parcelNumber}`} /></td>
                        <td className="p-2.5 font-mono text-[13px]">{r.parcelNumber}</td>
                        <td className="p-2.5">{r.address}</td>
                        <td className="p-2.5 text-[12px] text-muted-foreground">Unavailable from county</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : <p className="mt-2 rounded-xl bg-muted p-4 text-[13px] text-muted-foreground" data-testid="text-ez-no-match">No county records matched. Try the street number and name, or a full parcel number.</p>}
        </div>
      )}

      {p && (
        <dl className="grid grid-cols-1 gap-x-4 gap-y-2 rounded-xl border border-border bg-muted/40 p-4 text-[13px] sm:grid-cols-3" data-testid="panel-ez-selected-parcel">
          <div className="min-w-0"><dt className="text-[11px] uppercase tracking-wider text-muted-foreground">Parcel Number</dt><dd className="break-words font-mono" data-testid="text-ez-selected-parcel">{p.parcelNumber}</dd></div>
          <div className="min-w-0"><dt className="text-[11px] uppercase tracking-wider text-muted-foreground">Address</dt><dd className="break-words">{p.address}</dd></div>
          <div className="min-w-0"><dt className="text-[11px] uppercase tracking-wider text-muted-foreground">Net Acres</dt><dd className="text-muted-foreground">Unavailable from county</dd></div>
          <p className="text-[11px] text-muted-foreground sm:col-span-3">Source: Allegheny County record, checked {new Date(p.checkedAt).toLocaleDateString()}.</p>
        </dl>
      )}

      <Field id="ez-display-address" label="Display Address:" required onAsk={() => ask("Display Address:")}
        note={!p ? "Select a parcel to choose its address." : undefined}
        unobserved={p ? "the portal can list several addresses for one parcel. The county record gives only one, so only that address is offered here." : undefined}>
        <select id="fx-ez-display-address" value={draft.displayAddress} disabled={!p} onChange={e => set({ displayAddress: e.target.value })}
          className={inputCls + " disabled:opacity-50"} data-testid="select-ez-display-address">
          <option value="">(No selection)</option>
          {p?.address && <option value={p.address}>{p.address}</option>}
        </select>
      </Field>
    </div>
  );
}
