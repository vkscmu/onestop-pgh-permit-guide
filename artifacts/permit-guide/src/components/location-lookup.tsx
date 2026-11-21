import { useEffect, useRef, useState } from "react";
import { useLookupLocation, type LocationRecord, type LocationResult } from "@workspace/api-client-react";

export interface LocationSelection {
  record: LocationRecord;
  checkedAt: string;
  value: string;
}

export function LocationStatus({ selection }: { selection: LocationSelection | null }) {
  return <p className="mt-3 rounded-xl bg-muted p-3 text-sm" data-testid="location-record-status">
    {selection ? <>Selected county record: <strong>{selection.record.address}</strong> · {selection.record.municipality}
      {selection.record.parcelId && <> · Parcel {selection.record.parcelId}</>}
      <br />Matched in Allegheny County address records on {new Date(selection.checkedAt).toLocaleString()}.
      {selection.record.municipality !== "CITY OF PITTSBURGH" && <><br /><strong>This record is outside the City of Pittsburgh.</strong></>}
    </> : <>Manual location · No county record selected.</>}
    <br />A record match is not permit approval, ownership verification, or confirmation that the proposed work is in the City's jurisdiction. AI notes are plausibility checks only.
  </p>;
}

export function LocationLookup({ address, selection, onSelect, onManual }: {
  address: string; selection: LocationSelection | null;
  onSelect: (selection: LocationSelection) => void; onManual: () => void;
}) {
  const [query, setQuery] = useState(address);
  const [kind, setKind] = useState<"address" | "parcel">("address");
  const [result, setResult] = useState<LocationResult | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const sequence = useRef(0);
  const { mutateAsync } = useLookupLocation();
  const invalidate = () => { sequence.current++; setResult(null); setFailed(false); setBusy(false); };
  useEffect(() => { invalidate(); }, [address]);
  useEffect(() => () => { sequence.current++; }, []);
  const search = async () => {
    const n = ++sequence.current;
    setBusy(true); setResult(null); setFailed(false);
    try {
      const response = await mutateAsync({ data: { query: query.trim(), kind } });
      if (n === sequence.current) setResult(response);
    } catch { if (n === sequence.current) setFailed(true); }
    finally { if (n === sequence.current) setBusy(false); }
  };
  return <div className="rounded-xl border border-border p-4 space-y-3" data-testid="location-lookup">
    <h3 className="font-semibold">Official county record lookup</h3>
    <p className="text-sm text-muted-foreground">Search public Allegheny County address records. For this demo, try the public building at 414 Grant St. Use fictional personal/contact details elsewhere. Searches are sent to the county GIS service.</p>
    <label className="block text-sm">Search by
      <select className="ml-2 rounded border p-2 bg-card" value={kind} onChange={e => { setKind(e.target.value as "address" | "parcel"); invalidate(); }}>
        <option value="address">Street address</option><option value="parcel">County parcel ID</option>
      </select>
    </label>
    <label className="block text-sm" htmlFor="county-query">{kind === "address" ? "Street number and name (use ST or AVE)" : "Full county parcel ID"}
      <input id="county-query" value={query} maxLength={300} onChange={e => { setQuery(e.target.value); invalidate(); }}
        onKeyDown={e => { if (e.key === "Enter" && query.trim().length >= 3 && !busy) { e.preventDefault(); void search(); } }}
        className="mt-1 w-full rounded-lg border border-input bg-card p-3" placeholder={kind === "address" ? "414 Grant St" : "0002J00002000000"} />
    </label>
    <button type="button" onClick={() => void search()} disabled={busy || query.trim().length < 3} className="rounded-full bg-primary px-4 py-2 text-sm text-primary-foreground disabled:opacity-40">{busy ? "Searching county records…" : "Search county records"}</button>
    <div aria-live="polite" className="text-sm">
      {(failed || result?.status === "unavailable") && <p>County lookup is temporarily unavailable. Retry, or keep your manual location below; your draft is preserved.</p>}
      {result?.status === "no_match" && <p>No county address record found. Check spelling, try a street abbreviation or full parcel ID, or keep a manual location. This does not mean the property does not exist; vacant parcels may have no address point.</p>}
      {result?.status === "matches" && <>
        <p>Choose the record that describes your location; nothing is selected automatically.</p>
        {result.truncated && <p>Showing the first 20 records. Refine your search for more specific results.</p>}
        <ul className="mt-2 space-y-2">{result.records.map(record => <li key={record.id}>
          <button type="button" className="w-full rounded-lg border p-3 text-left hover:bg-muted" onClick={() => onSelect({ record, checkedAt: result.checkedAt, value: record.address })}>
            <strong>{record.address}</strong><br />{record.municipality} · Parcel {record.parcelId || "not listed"}
            {record.municipality !== "CITY OF PITTSBURGH" && <span className="block font-semibold">Outside City of Pittsburgh</span>}
            <span className="block underline">Use this record</span>
          </button>
        </li>)}</ul>
      </>}
    </div>
    <button type="button" onClick={() => { invalidate(); onManual(); }} className="text-sm underline">Use manual entry instead</button>
    <LocationStatus selection={selection} />
    <a className="block text-sm underline" href="https://gisdata.alleghenycounty.us/arcgis/rest/services/Addressing/Addressing_AddressPoints/MapServer/0" target="_blank" rel="noreferrer">Source: Allegheny County Address Points</a>
    <p className="text-xs text-muted-foreground">Manual entry stays available. Explain nearby-address substitutions in Specific location and confirm the actual work site in the official portal.</p>
  </div>;
}
