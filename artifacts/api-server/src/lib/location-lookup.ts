import { LookupLocationResponse, type LocationInput, type LocationResult } from "@workspace/api-zod";

export const LOCATION_SOURCE = "https://gisdata.alleghenycounty.us/arcgis/rest/services/Addressing/Addressing_AddressPoints/MapServer/0";

// Literal SQL values only: do not allow LIKE wildcards or quote injection.
export function locationWhere(input: LocationInput): string {
  const suffixes: Record<string, string> = { STREET: "ST", AVENUE: "AVE", ROAD: "RD", BOULEVARD: "BLVD", DRIVE: "DR", LANE: "LN", COURT: "CT", PLACE: "PL" };
  const query = input.query.trim().toUpperCase().split(",")[0].trim().replace(/\s+/g, " ").replace(/\b(STREET|AVENUE|ROAD|BOULEVARD|DRIVE|LANE|COURT|PLACE)\b/g, word => suffixes[word]).replace(/\./g, "");
  const literal = query.replace(/'/g, "''").replace(/[%_]/g, "");
  if (!/[A-Z0-9]/.test(literal)) throw new Error("Empty search");
  if (input.kind === "parcel") {
    return `STATUS = 'ACTIVE' AND PARCELID = '${literal.replace(/[^A-Z0-9]/g, "")}'`;
  }
  // Match an address prefix; county suffix abbreviations (ST, AVE) are recommended.
  return `STATUS = 'ACTIVE' AND UPPER(FULL_ADDRESS) LIKE '${literal}%'`;
}

export async function lookupLocation(input: LocationInput, fetcher: typeof fetch = fetch): Promise<LocationResult> {
  const base = { sourceUrl: LOCATION_SOURCE, checkedAt: new Date().toISOString(), truncated: false };
  try {
    const url = new URL(`${LOCATION_SOURCE}/query`);
    url.search = new URLSearchParams({
      f: "json", where: locationWhere(input), outFields: "ADDRESS_ID,FULL_ADDRESS,MUNICIPALITY,PARCELID",
      returnGeometry: "false", resultRecordCount: "20", orderByFields: "FULL_ADDRESS,ADDRESS_ID",
    }).toString();
    const response = await fetcher(url, { signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error("County service HTTP error");
    const data = await response.json() as { error?: unknown; features?: { attributes?: Record<string, unknown> }[]; exceededTransferLimit?: boolean } | null;
    if (!data || data.error || !Array.isArray(data.features)) throw new Error("County service invalid response");
    const records = data.features.map((feature: { attributes?: Record<string, unknown> }) => {
      const a = feature.attributes;
      if (!a || typeof a.ADDRESS_ID !== "string" || typeof a.FULL_ADDRESS !== "string" || typeof a.MUNICIPALITY !== "string") {
        throw new Error("County service schema changed");
      }
      return { id: a.ADDRESS_ID, address: a.FULL_ADDRESS, municipality: a.MUNICIPALITY, parcelId: a.PARCELID ?? "" };
    });
    return LookupLocationResponse.parse({ ...base, status: records.length ? "matches" : "no_match", records, truncated: data.exceededTransferLimit === true });
  } catch {
    return { ...base, status: "unavailable", records: [] };
  }
}
