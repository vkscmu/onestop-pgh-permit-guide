"""Supporting-file validation and finalization, independent of the storage backend."""

from __future__ import annotations

import re
import uuid

from apps.permits.models import PermitDocument
from apps.permits.services.storage import ObjectChanged, ObjectNotFound, get_storage
from apps.permits.utils import iso

MAX_BYTES = 10 * 1024 * 1024
_UNSAFE_NAME = re.compile(r"[\\/\x00-\x1f\x7f]")
_EXTENSIONS = {
    "application/pdf": re.compile(r"\.pdf$", re.I),
    "image/png": re.compile(r"\.png$", re.I),
    "image/jpeg": re.compile(r"\.jpe?g$", re.I),
}
PNG_SIGNATURE = bytes([137, 80, 78, 71, 13, 10, 26, 10])


class InvalidDocument(Exception):
    """A resident-facing reason the upload cannot be accepted."""


def valid_file_name(name: str, content_type: str) -> bool:
    if not name.strip() or _UNSAFE_NAME.search(name):
        return False
    pattern = _EXTENSIONS.get(content_type)
    return bool(pattern and pattern.search(name))


def matches_signature(data: bytes, content_type: str) -> bool:
    if content_type == "application/pdf":
        return data[:5] == b"%PDF-"
    if content_type == "image/png":
        return data[:8] == PNG_SIGNATURE
    return content_type == "image/jpeg" and data[:3] == b"\xff\xd8\xff"


def finalize_file(doc: PermitDocument) -> str:
    """
    Copy the validated generation to a new private key. A still-valid upload URL
    must never be able to replace bytes that have already passed validation.
    """
    storage = get_storage()
    try:
        source = storage.stat(doc.upload_path)
    except ObjectNotFound:
        raise InvalidDocument("Upload not found. Choose the file again to retry.") from None
    if source.size != doc.size or source.size > MAX_BYTES or source.content_type != doc.content_type:
        raise InvalidDocument(
            "Uploaded size or file type did not match. Choose a PDF, JPEG, or PNG up to 10 MB."
        )
    try:
        head = storage.read_prefix(doc.upload_path, source.generation, 16)
    except ObjectChanged:
        raise InvalidDocument("Upload not found. Choose the file again to retry.") from None
    if not matches_signature(head, doc.content_type):
        raise InvalidDocument(
            "File contents do not match the selected type. Use a valid PDF, JPEG, or PNG."
        )
    destination = f"{doc.upload_path}-ready-{uuid.uuid4()}"
    try:
        storage.copy_private(doc.upload_path, source.generation, destination, str(doc.owner_id))
    except ObjectChanged:
        storage.delete(destination)
        raise InvalidDocument("Upload not found. Choose the file again to retry.") from None
    except Exception:
        storage.delete(destination)
        raise
    return destination


def remove_object(key: str | None) -> None:
    if key:
        get_storage().delete(key)


def public_document(doc: PermitDocument) -> dict:
    return {
        "id": str(doc.id), "draftId": str(doc.draft_id), "name": doc.name, "size": doc.size,
        "contentType": doc.content_type, "category": doc.category, "comments": doc.comments,
        "workflow": doc.workflow, "createdAt": iso(doc.created_at),
    }
