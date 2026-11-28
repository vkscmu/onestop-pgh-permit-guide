from __future__ import annotations

import json
from datetime import UTC, datetime


def iso(value: datetime | None) -> str | None:
    """Date.prototype.toISOString(): UTC with milliseconds, as the frontend expects."""
    if value is None:
        return None
    value = value.astimezone(UTC)
    return value.strftime("%Y-%m-%dT%H:%M:%S.") + f"{value.microsecond // 1000:03d}Z"


def js_json(value) -> str:
    """JSON.stringify equivalent (compact, unescaped Unicode)."""
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"))


def js_length(text: str) -> int:
    """String.prototype.length: UTF-16 code units."""
    return len(text.encode("utf-16-le")) // 2
