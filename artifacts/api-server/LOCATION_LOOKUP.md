# Official location lookup

## Source and limits

Allegheny County's [Address Management Get Data page](https://www.alleghenycounty.us/Government/Department-Directory/Information-Technology/Address-Management/Get-Data) explicitly makes Address Points available to the public through its GIS Open Data portal.

The implementation queries the county-hosted [Addressing_AddressPoints layer 0](https://gisdata.alleghenycounty.us/arcgis/rest/services/Addressing/Addressing_AddressPoints/MapServer/0) using its supported ArcGIS REST `query` operation. No key or commercial geocoder is needed. Research and live checks: November 20, 2026.

Queries use active records, address-prefix matching or exact full `PARCELID`, limited to 20 records, and return no geometry or owner details. Municipality comes from the county record, not postal city text. Results outside CITY OF PITTSBURGH are explicitly labeled. Common street suffixes are normalized; unit suffixes and other spelling variants may need manual correction.

This is an address-point lookup with parcel identifiers, not a complete cadastral search: vacant parcels and parcels without an address point may not appear. No-match does not establish nonexistence. A selected record establishes only that the county returned that record at the displayed time; it does not establish ownership, work-site jurisdiction, permit eligibility, or approval. Local saved selections are draft metadata, not trusted credentials.

Requests time out after eight seconds. Network errors, non-OK HTTP responses, ArcGIS error envelopes, and malformed responses return `unavailable` rather than a false no-match. Manual entry never depends on GIS availability. The UI preserves selected metadata through navigation, reload, review and JSON export, and clears it when the location is edited or the draft is reset.

## Repeatable checks

From the workspace root:

```sh
pnpm --filter @workspace/api-server exec esbuild src/lib/location-lookup.test.ts --bundle --platform=node --format=esm --outfile=/tmp/location-lookup.test.mjs
node --test /tmp/location-lookup.test.mjs
TEST_LIVE_GIS=1 node --test /tmp/location-lookup.test.mjs
```

Live examples: 414 Grant Street (Pittsburgh City-County Building), parcel 0002J00002000000, and a deliberately nonexistent address. Deterministic tests cover no matches, service/network/timeout failures, malformed data, query escaping, normalization, and bounded requests. Live checks intentionally fail if the upstream service is unavailable; they are opt-in so county outages do not make routine checks flaky.
