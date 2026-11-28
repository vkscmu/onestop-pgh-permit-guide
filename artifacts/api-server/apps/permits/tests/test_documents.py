"""
Private supporting files, end to end against the local storage backend:
reserve, upload to the signed URL, validate bytes, download and remove.
"""

from __future__ import annotations

from urllib.parse import urlparse

import pytest

from apps.permits.models import PermitDocument, PermitDraft
from apps.permits.schemas import RequestDocumentUploadBody, parse
from apps.permits.services.documents import MAX_BYTES, matches_signature, valid_file_name
from apps.permits.tests.conftest import race

PDF = b"%PDF-1.7\n% fictional test file\n"
SITE = "Scaled Site Plan (required) / Scaled Site Plan (required)"
VALID = {"name": "site.pdf", "size": MAX_BYTES, "contentType": "application/pdf", "category": "Site plan"}


class TestFileRules:
    def test_upload_metadata_bounds(self):
        assert parse(RequestDocumentUploadBody, VALID)
        for size in [0, -1, MAX_BYTES + 1, 1.2]:
            assert parse(RequestDocumentUploadBody, {**VALID, "size": size}) is None
        assert parse(RequestDocumentUploadBody, {**VALID, "contentType": "text/html"}) is None
        assert parse(RequestDocumentUploadBody, {**VALID, "comments": "x" * 2001}) is None
        assert parse(RequestDocumentUploadBody, {**VALID, "category": "x" * 201}) is None

    def test_filenames_cannot_masquerade_or_inject(self):
        assert valid_file_name("site.PDF", "application/pdf")
        assert valid_file_name("photo.jpeg", "image/jpeg")
        for name in ["site.html", "../site.pdf", "dir\\site.pdf", "site\r\n.pdf", ""]:
            assert not valid_file_name(name, "application/pdf")
        assert not valid_file_name("photo.png", "image/jpeg")

    def test_signatures_not_browser_mime(self):
        assert matches_signature(b"%PDF-1.7", "application/pdf")
        assert matches_signature(bytes([137, 80, 78, 71, 13, 10, 26, 10]), "image/png")
        assert matches_signature(bytes([255, 216, 255, 224]), "image/jpeg")
        for kind in ["application/pdf", "image/png", "image/jpeg"]:
            assert not matches_signature(b"<script>", kind)
            assert not matches_signature(b"", kind)


def reserve(api, body=None, **overrides):
    return api.post("/documents", {**(body or {"name": "plan.pdf", "size": len(PDF),
                                              "contentType": "application/pdf", "category": "Site plan"}),
                                   **overrides})


def upload(api, url, data, content_type="application/pdf"):
    return api.client.put(urlparse(url).path, data=data, content_type=content_type)


@pytest.mark.django_db
class TestDocumentLifecycle:
    def test_reserve_upload_complete_download_delete(self, anon, as_owner, as_other):
        assert anon.get("/documents").status_code == 401
        assert as_owner.call("post", "/documents", {}, guide=False).status_code == 403
        reserved = reserve(as_owner)
        assert reserved.status_code == 201
        assert reserved["Cache-Control"] == "private, no-store"
        doc_id, url = reserved.json()["id"], reserved.json()["uploadUrl"]
        doc = PermitDocument.objects.get(id=doc_id)
        assert doc.upload_path not in url, "storage keys must never reach the browser"
        # Not listed until validated.
        assert as_owner.get("/documents").json() == []
        assert upload(as_owner, url, PDF).status_code == 200
        done = as_owner.post(f"/documents/{doc_id}/complete")
        assert done.status_code == 200, done.content
        body = done.json()
        assert body["id"] == doc_id and body["name"] == "plan.pdf"
        assert not any("path" in key.lower() for key in body)
        # Completing again is idempotent.
        assert as_owner.post(f"/documents/{doc_id}/complete").status_code == 200
        assert [d["id"] for d in as_owner.get("/documents").json()] == [doc_id]
        # The upload URL can no longer change validated bytes.
        upload(as_owner, url, b"%PDF-replaced")
        download = as_owner.get(f"/documents/{doc_id}/download")
        assert download.status_code == 200
        assert b"".join(download.streaming_content) == PDF
        assert download["Content-Type"] == "application/octet-stream"
        assert download["X-Content-Type-Options"] == "nosniff"
        assert download["Content-Disposition"] == "attachment; filename*=UTF-8''plan.pdf"
        assert as_other.get(f"/documents/{doc_id}/download").status_code == 404
        assert as_owner.delete(f"/documents/{doc_id}").status_code == 204
        assert as_owner.get(f"/documents/{doc_id}/download").status_code == 404
        assert not PermitDocument.objects.filter(id=doc_id).exists()

    def test_rejects_mismatched_bytes_and_missing_uploads(self, as_owner):
        reserved = reserve(as_owner).json()
        missing = as_owner.post(f"/documents/{reserved['id']}/complete")
        assert missing.status_code == 422 and "not found" in missing.json()["error"]
        fake = b"<html>" + b"x" * (len(PDF) - 6)
        upload(as_owner, reserved["uploadUrl"], fake)
        wrong = as_owner.post(f"/documents/{reserved['id']}/complete")
        assert wrong.status_code == 422 and "do not match" in wrong.json()["error"]
        upload(as_owner, reserved["uploadUrl"], PDF + b"extra")
        size = as_owner.post(f"/documents/{reserved['id']}/complete")
        assert size.status_code == 422 and "size" in size.json()["error"]

    def test_tampered_upload_token_is_refused(self, as_owner):
        assert as_owner.client.put("/api/documents/uploads/forged", data=PDF,
                                   content_type="application/pdf").status_code == 403

    def test_ten_file_limit_per_project(self, as_owner):
        for _ in range(10):
            assert reserve(as_owner).status_code == 201
        limited = reserve(as_owner)
        assert limited.status_code == 409 and "ten files" in limited.json()["error"]

    def test_filename_is_encoded_in_the_download_header(self, owner, as_owner):
        reserved = reserve(as_owner, name="plan (final) é.pdf").json()
        upload(as_owner, reserved["uploadUrl"], PDF)
        assert as_owner.post(f"/documents/{reserved['id']}/complete").status_code == 200
        header = as_owner.get(f"/documents/{reserved['id']}/download")["Content-Disposition"]
        assert header == "attachment; filename*=UTF-8''plan%20%28final%29%20%C3%A9.pdf"


@pytest.mark.django_db
def test_fence_metadata_is_private_validated_and_owner_scoped(owner, anon, as_owner, as_other):
    project = PermitDraft.objects.create(owner=owner, is_default=True)
    doc = PermitDocument.objects.create(
        draft=project, owner=owner, name="fictional-metadata-test.pdf", size=100,
        content_type="application/pdf", category=SITE, comments="Original comment",
        workflow="fence", state="ready", upload_path="metadata-test-only",
    )
    url = f"/documents/{doc.id}"
    payload = {"category": "Construction Drawings / Site", "comments": "Fictional updated comment"}
    assert anon.patch(url, payload).status_code == 401
    assert as_owner.call("patch", url, payload, guide=False).status_code == 403
    assert as_other.patch(url, payload).status_code == 404
    assert as_owner.patch(url, {**payload, "category": ""}).status_code == 400
    assert as_owner.patch(url, {**payload, "category": "Other"}).status_code == 400
    assert as_owner.patch(url, {**payload, "comments": "x" * 2001}).status_code == 400
    updated = as_owner.patch(url, payload)
    assert updated.status_code == 200
    assert "no-store" in updated["Cache-Control"]
    assert updated.json() | payload == updated.json()
    assert updated.json()["workflow"] == "fence" and updated.json()["id"] == str(doc.id)
    listed = next(d for d in as_owner.get("/documents").json() if d["id"] == str(doc.id))
    assert listed["category"] == payload["category"] and listed["comments"] == payload["comments"]
    assert as_other.get("/documents").json() == []
    doc.refresh_from_db()
    assert doc.comments == payload["comments"]
    # A fence file needs a hierarchical type before an upload URL is issued.
    assert reserve(as_owner, {"name": "fictional.pdf", "size": 100, "contentType": "application/pdf",
                              "category": "", "workflow": "fence"}).status_code == 400


@pytest.mark.django_db(transaction=True)
def test_concurrent_completions_release_their_connections(as_owner):
    """Missing ids exercise the locked completion path without storage or AI."""
    import uuid

    from django.db import connection

    results = race(*[lambda: as_owner.post(f"/documents/{uuid.uuid4()}/complete") for _ in range(6)])
    assert [r.status_code for r in results] == [404] * 6
    with connection.cursor() as cursor:
        cursor.execute("SELECT 1")
        assert cursor.fetchone() == (1,)


@pytest.mark.django_db(transaction=True)
def test_concurrent_reservations_respect_the_file_limit(owner, as_owner):
    for _ in range(8):
        assert reserve(as_owner).status_code == 201
    results = race(*[lambda: reserve(as_owner) for _ in range(4)])
    assert sorted(r.status_code for r in results) == [201, 201, 409, 409]
    assert PermitDocument.objects.filter(owner=owner).count() == 10
