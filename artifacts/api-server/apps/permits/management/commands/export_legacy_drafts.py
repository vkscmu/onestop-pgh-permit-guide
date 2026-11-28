"""
One-time reference export of drafts saved by the retired Express API.

    python manage.py export_legacy_drafts [--out DIR]

Reads the old ``permit_drafts`` and ``permit_documents`` tables if they still
exist and writes a JSON file to a gitignored folder. Nothing is imported:
pilot accounts are not carried over, because matching people by an unverified
email address could hand one person's drafts to someone else. Document
storage keys are left out; only file metadata is listed.
"""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path

from django.conf import settings
from django.core.management.base import BaseCommand
from django.db import connection

DEFAULT_OUT = Path(settings.BASE_DIR) / "legacy-exports"


def rows(cursor, sql: str) -> list[dict]:
    cursor.execute(sql)
    names = [c.name for c in cursor.description]
    return [dict(zip(names, r)) for r in cursor.fetchall()]


class Command(BaseCommand):
    help = "Save the retired Express drafts to a local JSON file for reference."

    def add_arguments(self, parser):
        parser.add_argument("--out", type=Path, default=DEFAULT_OUT)

    def handle(self, *args, out: Path, **options):
        tables = set(connection.introspection.table_names())
        if "permit_drafts" not in tables:
            self.stdout.write("No legacy permit_drafts table; nothing to export.")
            return
        with connection.cursor() as cursor:
            drafts = rows(cursor, """
                SELECT id, owner_id, name, is_default, revision, updated_at, snapshot, workflow_snapshots
                FROM permit_drafts ORDER BY owner_id, name, id""")
            documents = rows(cursor, """
                SELECT id, draft_id, name, size, content_type, category, comments, workflow, state, created_at
                FROM permit_documents ORDER BY draft_id, created_at""") if "permit_documents" in tables else []
        by_draft: dict[str, list[dict]] = {}
        for doc in documents:
            by_draft.setdefault(str(doc.pop("draft_id")), []).append(doc)
        for draft in drafts:
            draft["documents"] = by_draft.get(str(draft["id"]), [])
        out.mkdir(parents=True, exist_ok=True)
        stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
        target = out / f"legacy-drafts-{stamp}.json"
        target.write_text(json.dumps({
            "note": "Reference export from the retired Express API. Not imported; do not commit.",
            "exportedAt": stamp, "drafts": drafts,
        }, indent=1, default=str) + "\n", "utf-8")
        self.stdout.write(self.style.SUCCESS(f"Wrote {len(drafts)} drafts to {target}"))
