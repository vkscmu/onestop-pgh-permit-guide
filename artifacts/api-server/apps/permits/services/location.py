"""
Allegheny County address-point lookup. A match is a county addressing record
only: it does not verify jurisdiction, ownership, permits or zoning.
"""

from __future__ import annotations

import re
from datetime import UTC, datetime

import httpx

from apps.permits.utils import iso

LOCATION_SOURCE = (
    "https://gisdata.alleghenycounty.us/arcgis/rest/services/Addressing/"
    "Addressing_AddressPoints/MapServer/0"
)
_SUFFIXES = {
    "STREET": "ST", "AVENUE": "AVE", "ROAD": "RD", "BOULEVARD": "BLVD", "DRIVE": "DR",
    "LANE": "LN", "COURT": "CT", "PLACE": "PL",
}
_SUFFIX_WORDS = re.compile(r"\b(STREET|AVENUE|ROAD|BOULEVARD|DRIVE|LANE|COURT|PLACE)\b")


def location_where(query: str, kind: str) -> str:
    """Literal SQL values only: no LIKE wildcards or quote injection."""
    text = query.strip().upper().split(",")[0].strip()
    text = re.sub(r"\s+", " ", text)
    text = _SUFFIX_WORDS.sub(lambda m: _SUFFIXES[m.group(0)], text).replace(".", "")
    literal = re.sub(r"[%_]", "", text.replace("'", "''"))
    if not re.search(r"[A-Z0-9]", literal):
        raise ValueError("Empty search")
    if kind == "parcel":
        return f"STATUS = 'ACTIVE' AND PARCELID = '{re.sub(r'[^A-Z0-9]', '', literal)}'"
    # Match an address prefix; county suffix abbreviations (ST, AVE) are recommended.
    return f"STATUS = 'ACTIVE' AND UPPER(FULL_ADDRESS) LIKE '{literal}%'"


def lookup_location(query: str, kind: str, client: httpx.Client | None = None) -> dict:
    base = {"sourceUrl": LOCATION_SOURCE, "checkedAt": iso(datetime.now(UTC)), "truncated": False}
    try:
        params = {
            "f": "json", "where": location_where(query, kind),
            "outFields": "ADDRESS_ID,FULL_ADDRESS,MUNICIPALITY,PARCELID",
            "returnGeometry": "false", "resultRecordCount": "20",
            "orderByFields": "FULL_ADDRESS,ADDRESS_ID",
        }
        response = (client or httpx).get(f"{LOCATION_SOURCE}/query", params=params, timeout=8)
        if not response.is_success:
            raise ValueError("County service HTTP error")
        data = response.json()
        if not isinstance(data, dict) or data.get("error") or not isinstance(data.get("features"), list):
            raise ValueError("County service invalid response")
        records = []
        for feature in data["features"]:
            a = feature.get("attributes") if isinstance(feature, dict) else None
            if not isinstance(a, dict) or not all(
                isinstance(a.get(k), str) for k in ("ADDRESS_ID", "FULL_ADDRESS", "MUNICIPALITY")
            ):
                raise ValueError("County service schema changed")
            parcel = a.get("PARCELID")
            parcel = "" if parcel is None else parcel
            if not isinstance(parcel, str):
                raise ValueError("County service schema changed")
            records.append({
                "id": a["ADDRESS_ID"], "address": a["FULL_ADDRESS"],
                "municipality": a["MUNICIPALITY"], "parcelId": parcel,
            })
        return {
            **base, "status": "matches" if records else "no_match", "records": records,
            "truncated": data.get("exceededTransferLimit") is True,
        }
    except Exception:
        return {**base, "status": "unavailable", "records": []}
