"""
Round trip through the configured document storage (DOCUMENT_STORAGE):

    DEBUG=True python manage.py storage_smoke

Uploads a tiny fictional PDF through a signed URL, then checks stat, prefix
read, the validated private copy and its owner, download, a refused second
copy over an existing key, and deletion of both objects. Object keys and
signed URLs are never printed. Local storage has no signed URL, so its upload
is written directly.
"""

from __future__ import annotations

import uuid

import httpx
from django.core.management.base import BaseCommand, CommandError

from apps.permits.services.storage import LocalStorage, ObjectNotFound, get_storage

BODY = b"%PDF-1.4\n% fictional storage smoke file\n%%EOF\n"
OWNER = "storage-smoke-fictional-owner"


class Command(BaseCommand):
    help = "Verify upload, private copy, ownership, download and cleanup against the configured storage."

    def handle(self, *args, **options):
        storage = get_storage()
        url, key = storage.create_upload()
        final = f"{key}-ready-{uuid.uuid4()}"  # the naming used for accepted documents
        step = "upload"
        try:
            if isinstance(storage, LocalStorage):
                assert storage.write_upload(key, iter([BODY]), "application/pdf", 1024), "local upload refused"
            else:
                response = httpx.put(url, content=BODY, headers={"Content-Type": "application/pdf"}, timeout=30)
                if response.status_code >= 300:
                    raise CommandError(f"Signed upload failed with HTTP {response.status_code}")
            self.stdout.write("PASS signed upload")

            step = "stat"
            info = storage.stat(key)
            assert info.size == len(BODY), "size mismatch"
            step = "read prefix"
            assert storage.read_prefix(key, info.generation, 5) == b"%PDF-", "prefix mismatch"
            self.stdout.write("PASS stat and prefix read")

            step = "private copy"
            storage.copy_private(key, info.generation, final, OWNER)
            assert storage.owner(final) == OWNER, "owner not recorded on the copy"
            self.stdout.write("PASS private copy records its owner")

            step = "copy over existing"
            try:
                storage.copy_private(key, info.generation, final, "someone-else")
            except Exception:
                pass
            else:
                raise AssertionError("a second copy replaced an accepted file")
            assert storage.owner(final) == OWNER, "owner changed by a second copy"
            self.stdout.write("PASS accepted file cannot be replaced")

            step = "download"
            assert b"".join(storage.open(final)) == BODY, "download mismatch"
            self.stdout.write("PASS download returns the accepted bytes")
        except AssertionError as exc:
            raise CommandError(f"FAIL {step}: {exc}") from None
        except CommandError:
            raise
        except Exception as exc:
            raise CommandError(f"FAIL {step}: {type(exc).__name__}") from None
        finally:
            for target in (key, final):
                try:
                    storage.delete(target)
                except Exception:
                    self.stderr.write(f"Cleanup of the {'staging' if target == key else 'accepted'} object failed")
        for target in (key, final):
            try:
                storage.stat(target)
            except ObjectNotFound:
                continue
            raise CommandError("FAIL cleanup: an object still exists")
        self.stdout.write("PASS both objects deleted")
