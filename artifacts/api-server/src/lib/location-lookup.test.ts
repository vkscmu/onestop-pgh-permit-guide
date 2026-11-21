import assert from "node:assert/strict";
import { test } from "node:test";
import { lookupLocation, locationWhere } from "./location-lookup";

const input = { query: "414 Grant Street, Pittsburgh, PA", kind: "address" as const };
const response = (data: unknown, status = 200) => (async () => new Response(JSON.stringify(data), { status })) as typeof fetch;
const record = { ADDRESS_ID: "SSAP132736", FULL_ADDRESS: "414 GRANT ST", MUNICIPALITY: "CITY OF PITTSBURGH", PARCELID: "0002J00002000000" };

test("normalizes street suffixes and quotes literal SQL safely", () => {
  assert.match(locationWhere(input), /414 GRANT ST%/);
  assert.match(locationWhere({ query: "12 O'NEIL%", kind: "address" }), /12 O''NEIL%/);
  assert.equal(locationWhere({ query: "0002-J-00002-000000", kind: "parcel" }), "STATUS = 'ACTIVE' AND PARCELID = '0002J00002000000'");
});
test("returns only source records, provenance, and truncation", async () => {
  const result = await lookupLocation(input, response({ features: [{ attributes: record }], exceededTransferLimit: true }));
  assert.equal(result.status, "matches");
  assert.equal(result.records[0].parcelId, record.PARCELID);
  assert.equal(result.truncated, true);
  assert.ok(Date.parse(result.checkedAt));
});
test("empty results are no_match, not unavailable", async () => {
  const result = await lookupLocation(input, response({ features: [] }));
  assert.equal(result.status, "no_match");
  assert.deepEqual(result.records, []);
});
test("network, timeout, HTTP, ArcGIS errors and malformed data fail explicitly", async () => {
  const failures = [
    response({}, 503), response({ error: { code: 500 } }), response({}), response(null),
    response({ features: [{ attributes: {} }] }),
    (async () => { throw new Error("network"); }) as typeof fetch,
    (async () => { throw new DOMException("Timeout", "TimeoutError"); }) as typeof fetch,
  ];
  for (const fetcher of failures) assert.equal((await lookupLocation(input, fetcher)).status, "unavailable");
});
test("uses fixed county endpoint, bounded results, no geometry, and timeout signal", async () => {
  await lookupLocation(input, (async (url, options) => {
    const target = new URL(String(url));
    assert.equal(target.hostname, "gisdata.alleghenycounty.us");
    assert.equal(target.searchParams.get("returnGeometry"), "false");
    assert.equal(target.searchParams.get("resultRecordCount"), "20");
    assert.ok(options?.signal);
    return new Response('{"features":[]}');
  }) as typeof fetch);
});
test("live public building, parcel search and nonexistent address", { skip: process.env.TEST_LIVE_GIS !== "1" }, async () => {
  const address = await lookupLocation(input);
  assert.equal(address.status, "matches");
  assert.ok(address.records.some(r => r.address === record.FULL_ADDRESS && r.municipality === record.MUNICIPALITY));
  const parcel = await lookupLocation({ query: record.PARCELID, kind: "parcel" });
  assert.equal(parcel.status, "matches");
  assert.ok(parcel.records.every(r => r.parcelId === record.PARCELID));
  assert.equal((await lookupLocation({ query: "99999999 NONEXISTENT EXAMPLE WAY", kind: "address" })).status, "no_match");
});
