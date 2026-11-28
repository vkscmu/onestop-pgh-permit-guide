"""Allegheny County address-point lookup against a mocked county service."""

from __future__ import annotations

import os
from datetime import datetime

import httpx
import pytest

from apps.permits.services import location
from apps.permits.services.location import location_where, lookup_location

QUERY = "414 Grant Street, Pittsburgh, PA"
RECORD = {"ADDRESS_ID": "SSAP132736", "FULL_ADDRESS": "414 GRANT ST",
          "MUNICIPALITY": "CITY OF PITTSBURGH", "PARCELID": "0002J00002000000"}


def county(data=None, status=200, raises=None, seen=None):
    def handler(request):
        if seen is not None:
            seen.append(request)
        if raises:
            raise raises
        return httpx.Response(status, json=data)

    return httpx.Client(transport=httpx.MockTransport(handler))


def test_normalizes_street_suffixes_and_quotes_literal_sql():
    assert "414 GRANT ST%" in location_where(QUERY, "address")
    assert "12 O''NEIL%" in location_where("12 O'NEIL%", "address")
    assert location_where("0002-J-00002-000000", "parcel") == "STATUS = 'ACTIVE' AND PARCELID = '0002J00002000000'"
    with pytest.raises(ValueError):
        location_where("%%", "address")


def test_returns_only_source_records_provenance_and_truncation():
    result = lookup_location(QUERY, "address", county({"features": [{"attributes": RECORD}],
                                                       "exceededTransferLimit": True}))
    assert result["status"] == "matches"
    assert result["records"] == [{"id": "SSAP132736", "address": "414 GRANT ST",
                                  "municipality": "CITY OF PITTSBURGH", "parcelId": "0002J00002000000"}]
    assert result["truncated"] is True
    assert result["sourceUrl"] == location.LOCATION_SOURCE
    assert datetime.fromisoformat(result["checkedAt"].replace("Z", "+00:00"))


def test_empty_results_are_no_match_not_unavailable():
    result = lookup_location(QUERY, "address", county({"features": []}))
    assert result["status"] == "no_match" and result["records"] == []


@pytest.mark.parametrize("client", [
    county({}, status=503), county({"error": {"code": 500}}), county({}), county(None),
    county({"features": [{"attributes": {}}]}),
    county(raises=httpx.ConnectError("network")), county(raises=httpx.ReadTimeout("timeout")),
], ids=["http", "arcgis-error", "no-features", "null", "schema", "network", "timeout"])
def test_failures_are_explicitly_unavailable(client):
    assert lookup_location(QUERY, "address", client)["status"] == "unavailable"


def test_uses_fixed_endpoint_bounded_results_and_no_geometry():
    seen = []
    lookup_location(QUERY, "address", county({"features": []}, seen=seen))
    target = seen[0].url
    assert target.host == "gisdata.alleghenycounty.us"
    assert target.params["returnGeometry"] == "false"
    assert target.params["resultRecordCount"] == "20"


@pytest.mark.django_db
def test_endpoint_validates_input_and_disables_caching(anon, monkeypatch):
    calls = []
    monkeypatch.setattr("apps.permits.views.intake.lookup_location",
                        lambda q, k: calls.append((q, k)) or {"status": "no_match", "records": []})
    assert anon.post("/intake/location", {"query": "ab", "kind": "address"}, guide=False).status_code == 400
    assert anon.post("/intake/location", {"query": "--- ", "kind": "address"}, guide=False).status_code == 400
    assert anon.post("/intake/location", {"query": QUERY, "kind": "street"}, guide=False).status_code == 400
    ok = anon.post("/intake/location", {"query": QUERY, "kind": "address"}, guide=False)
    assert ok.status_code == 200 and ok["Cache-Control"] == "no-store"
    assert calls == [(QUERY, "address")]


@pytest.mark.skipif(os.environ.get("TEST_LIVE_GIS") != "1", reason="live county service; set TEST_LIVE_GIS=1")
def test_live_building_parcel_and_nonexistent_address():
    address = lookup_location(QUERY, "address")
    assert address["status"] == "matches"
    assert any(r["address"] == RECORD["FULL_ADDRESS"] for r in address["records"])
    parcel = lookup_location(RECORD["PARCELID"], "parcel")
    assert parcel["status"] == "matches"
    assert all(r["parcelId"] == RECORD["PARCELID"] for r in parcel["records"])
    assert lookup_location("99999999 NONEXISTENT EXAMPLE WAY", "address")["status"] == "no_match"
