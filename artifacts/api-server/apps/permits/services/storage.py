"""
Private document storage adapters, chosen by DOCUMENT_STORAGE:

    replit  Replit App Storage (default when PRIVATE_OBJECT_DIR is set)
    local   a folder on disk (default elsewhere; for development)
    s3      any S3-compatible bucket (DOCUMENT_BUCKET, standard AWS settings)
    gcs     a Google Cloud Storage bucket (DOCUMENT_BUCKET, default credentials)

Every adapter keeps the same object keys (``/objects/uploads/<uuid>``) and the
same guarantees: browsers upload straight to a short-lived URL, validated bytes
are copied to a new key the upload URL cannot overwrite, and each finalized
object records its owner. Keys, signed URLs and SDK errors never reach clients
or logs.
"""

from __future__ import annotations

import json
import os
import uuid
from collections.abc import Iterator
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from functools import cache
from pathlib import Path

import httpx
from django.conf import settings
from django.core import signing
from django.urls import reverse

UPLOAD_TTL = timedelta(minutes=15)
ACL_METADATA_KEY = "custom:aclPolicy"
CHUNK = 256 * 1024


class ObjectNotFound(Exception):
    pass


class ObjectChanged(Exception):
    """The object was replaced while it was being validated or copied."""


@dataclass
class StoredObject:
    size: int
    content_type: str | None
    generation: str


def new_upload_key() -> str:
    return f"/objects/uploads/{uuid.uuid4()}"


def _entity(key: str) -> str:
    if not key.startswith("/objects/") or key.count("/") < 2 or ".." in key.split("/"):
        raise ObjectNotFound
    return key[len("/objects/"):]


def _acl(owner: str) -> str:
    return json.dumps({"owner": owner, "visibility": "private"}, separators=(",", ":"))


def _owner_from_acl(raw) -> str | None:
    try:
        return json.loads(raw).get("owner") if raw else None
    except (ValueError, AttributeError):
        return None


class DocumentStorage:
    def create_upload(self) -> tuple[str, str]:
        """Return (upload URL for the browser, object key)."""
        raise NotImplementedError

    def stat(self, key: str) -> StoredObject:
        raise NotImplementedError

    def read_prefix(self, key: str, generation: str, length: int) -> bytes:
        raise NotImplementedError

    def copy_private(self, key: str, generation: str, destination: str, owner: str) -> None:
        """Copy exactly this generation to a new key that must not exist yet."""
        raise NotImplementedError

    def owner(self, key: str) -> str | None:
        raise NotImplementedError

    def open(self, key: str) -> Iterator[bytes]:
        raise NotImplementedError

    def delete(self, key: str) -> None:
        """Remove the object; a missing object is not an error."""
        raise NotImplementedError


# --- Google Cloud Storage (and Replit App Storage, which is GCS-backed) -------
class GCSStorage(DocumentStorage):
    def __init__(self, root: str, client=None):
        # root is "/<bucket>/<prefix>"
        parts = root.strip("/").split("/", 1)
        if not parts[0]:
            raise ValueError("A storage bucket is required")
        self.bucket_name = parts[0]
        self.prefix = parts[1].strip("/") + "/" if len(parts) > 1 and parts[1].strip("/") else ""
        self._client = client

    @property
    def client(self):
        if self._client is None:
            from google.cloud import storage

            self._client = storage.Client()
        return self._client

    @property
    def bucket(self):
        return self.client.bucket(self.bucket_name)

    def _name(self, key: str) -> str:
        return self.prefix + _entity(key)

    def _sign_put(self, name: str) -> str:
        return self.bucket.blob(name).generate_signed_url(
            version="v4", method="PUT", expiration=UPLOAD_TTL,
        )

    def create_upload(self):
        key = new_upload_key()
        return self._sign_put(self._name(key)), key

    def _blob(self, key: str):
        from google.api_core.exceptions import NotFound

        blob = self.bucket.blob(self._name(key))
        try:
            blob.reload()
        except NotFound:
            raise ObjectNotFound from None
        return blob

    def stat(self, key):
        blob = self._blob(key)
        return StoredObject(size=int(blob.size or 0), content_type=blob.content_type,
                            generation=str(blob.generation))

    def read_prefix(self, key, generation, length):
        from google.api_core.exceptions import NotFound

        pinned = self.bucket.blob(self._name(key), generation=int(generation))
        try:
            return pinned.download_as_bytes(start=0, end=length - 1)
        except NotFound:
            raise ObjectChanged from None

    def copy_private(self, key, generation, destination, owner):
        from google.api_core.exceptions import NotFound, PreconditionFailed

        source = self.bucket.blob(self._name(key))
        try:
            copied = self.bucket.copy_blob(
                source, self.bucket, self._name(destination),
                source_generation=int(generation), if_generation_match=0,
            )
        except (NotFound, PreconditionFailed):
            raise ObjectChanged from None
        try:
            copied.metadata = {ACL_METADATA_KEY: _acl(owner)}
            copied.cache_control = "private, no-store"
            copied.patch()
        except Exception:
            self.delete(destination)
            raise

    def owner(self, key):
        return _owner_from_acl((self._blob(key).metadata or {}).get(ACL_METADATA_KEY))

    def open(self, key):
        blob = self._blob(key)
        with blob.open("rb", chunk_size=CHUNK) as handle:
            while chunk := handle.read(CHUNK):
                yield chunk

    def delete(self, key):
        from google.api_core.exceptions import NotFound

        try:
            self.bucket.blob(self._name(key)).delete()
        except (NotFound, ObjectNotFound):
            pass


REPLIT_SIDECAR = "http://127.0.0.1:1106"


class ReplitStorage(GCSStorage):
    """Replit App Storage: GCS through the workspace sidecar's short-lived credentials."""

    def __init__(self, root: str | None = None):
        super().__init__(root or os.environ.get("PRIVATE_OBJECT_DIR", ""))

    @property
    def client(self):
        if self._client is None:
            from google.auth import identity_pool
            from google.cloud import storage

            credentials = identity_pool.Credentials.from_info({
                "type": "external_account",
                "audience": "replit",
                "subject_token_type": "access_token",
                "token_url": f"{REPLIT_SIDECAR}/token",
                "credential_source": {
                    "url": f"{REPLIT_SIDECAR}/credential",
                    "format": {"type": "json", "subject_token_field_name": "access_token"},
                },
                "universe_domain": "googleapis.com",
            })
            self._client = storage.Client(project="replit-app-storage", credentials=credentials)
        return self._client

    def _sign_put(self, name):
        response = httpx.post(f"{REPLIT_SIDECAR}/object-storage/signed-object-url", json={
            "bucket_name": self.bucket_name, "object_name": name, "method": "PUT",
            "expires_at": (datetime.now(UTC) + UPLOAD_TTL).isoformat().replace("+00:00", "Z"),
        }, timeout=30)
        response.raise_for_status()
        url = response.json().get("signed_url")
        if not isinstance(url, str):
            raise RuntimeError("Storage did not return an upload URL")
        return url


# --- S3-compatible buckets ----------------------------------------------------
class S3Storage(DocumentStorage):
    def __init__(self, bucket: str, prefix: str = "", client=None):
        if not bucket:
            raise ValueError("DOCUMENT_BUCKET is required for S3 storage")
        self.bucket = bucket
        self.prefix = prefix.strip("/") + "/" if prefix.strip("/") else ""
        self._client = client

    @property
    def client(self):
        if self._client is None:
            import boto3

            from botocore.config import Config

            # Custom endpoints (Supabase Storage, MinIO, R2) want path-style addressing.
            style = {"s3": {"addressing_style": "path"}} if settings.S3_ENDPOINT_URL else {}
            self._client = boto3.client(
                "s3", endpoint_url=settings.S3_ENDPOINT_URL, region_name=settings.S3_REGION,
                config=Config(signature_version="s3v4", **style),
            )
        return self._client

    def _name(self, key):
        return self.prefix + _entity(key)

    def _missing(self, error) -> bool:
        code = getattr(error, "response", {}).get("Error", {}).get("Code")
        return code in ("404", "NoSuchKey", "NotFound")

    def create_upload(self):
        key = new_upload_key()
        url = self.client.generate_presigned_url(
            "put_object", Params={"Bucket": self.bucket, "Key": self._name(key)},
            ExpiresIn=int(UPLOAD_TTL.total_seconds()),
        )
        return url, key

    def _head(self, key):
        from botocore.exceptions import ClientError

        try:
            return self.client.head_object(Bucket=self.bucket, Key=self._name(key))
        except ClientError as error:
            if self._missing(error):
                raise ObjectNotFound from None
            raise

    def stat(self, key):
        head = self._head(key)
        return StoredObject(size=int(head["ContentLength"]), content_type=head.get("ContentType"),
                            generation=head["ETag"])

    def read_prefix(self, key, generation, length):
        from botocore.exceptions import ClientError

        try:
            body = self.client.get_object(
                Bucket=self.bucket, Key=self._name(key), Range=f"bytes=0-{length - 1}", IfMatch=generation,
            )["Body"]
        except ClientError:
            raise ObjectChanged from None
        return body.read()

    def copy_private(self, key, generation, destination, owner):
        from botocore.exceptions import ClientError

        head = self._head(key)
        try:
            self.client.copy_object(
                Bucket=self.bucket, Key=self._name(destination),
                CopySource={"Bucket": self.bucket, "Key": self._name(key)},
                CopySourceIfMatch=generation, MetadataDirective="REPLACE",
                ContentType=head.get("ContentType") or "application/octet-stream",
                CacheControl="private, no-store", Metadata={"acl-owner": owner},
            )
        except ClientError:
            raise ObjectChanged from None

    def owner(self, key):
        return self._head(key).get("Metadata", {}).get("acl-owner")

    def open(self, key):
        from botocore.exceptions import ClientError

        try:
            body = self.client.get_object(Bucket=self.bucket, Key=self._name(key))["Body"]
        except ClientError as error:
            if self._missing(error):
                raise ObjectNotFound from None
            raise
        yield from body.iter_chunks(CHUNK)

    def delete(self, key):
        try:
            self.client.delete_object(Bucket=self.bucket, Key=self._name(key))
        except ObjectNotFound:
            pass


# --- Local folder (development) ----------------------------------------------
UPLOAD_SALT = "permit-document-upload"


class LocalStorage(DocumentStorage):
    """
    Files under DOCUMENT_STORAGE_DIR with a JSON sidecar for content type,
    generation and owner. Uploads go to a signed, expiring Django URL in place
    of a cloud upload URL.
    """

    def __init__(self, root: str | Path):
        self.root = Path(root)

    def _path(self, key) -> Path:
        return self.root / _entity(key)

    def _meta_path(self, key) -> Path:
        path = self._path(key)
        return path.with_name(path.name + ".meta.json")

    def _meta(self, key) -> dict:
        try:
            return json.loads(self._meta_path(key).read_text())
        except FileNotFoundError:
            raise ObjectNotFound from None

    def create_upload(self):
        key = new_upload_key()
        token = signing.dumps({"key": key}, salt=UPLOAD_SALT)
        return reverse("permits:local-upload", args=[token]), key

    @staticmethod
    def upload_key(token: str) -> str | None:
        try:
            return signing.loads(token, salt=UPLOAD_SALT, max_age=UPLOAD_TTL)["key"]
        except (signing.BadSignature, KeyError, TypeError):
            return None

    def write_upload(self, key: str, chunks: Iterator[bytes], content_type: str | None, limit: int) -> bool:
        """Store an upload, replacing any earlier one for this key. False if over limit."""
        path = self._path(key)
        path.parent.mkdir(parents=True, exist_ok=True)
        temp = path.with_name(f".{path.name}.{uuid.uuid4().hex}")
        size = 0
        try:
            with temp.open("xb") as handle:
                for chunk in chunks:
                    size += len(chunk)
                    if size > limit:
                        return False
                    handle.write(chunk)
            generation = uuid.uuid4().hex
            os.replace(temp, path)
            self._meta_path(key).write_text(json.dumps({
                "contentType": content_type, "size": size, "generation": generation,
            }))
            return True
        finally:
            temp.unlink(missing_ok=True)

    def stat(self, key):
        meta = self._meta(key)
        if not self._path(key).exists():
            raise ObjectNotFound
        return StoredObject(size=meta["size"], content_type=meta.get("contentType"),
                            generation=meta["generation"])

    def read_prefix(self, key, generation, length):
        if self._meta(key).get("generation") != generation:
            raise ObjectChanged
        with self._path(key).open("rb") as handle:
            data = handle.read(length)
        if self._meta(key).get("generation") != generation:
            raise ObjectChanged
        return data

    def copy_private(self, key, generation, destination, owner):
        source, target = self._path(key), self._path(destination)
        if self._meta(key).get("generation") != generation:
            raise ObjectChanged
        with source.open("rb") as reader, target.open("xb") as writer:
            while chunk := reader.read(CHUNK):
                writer.write(chunk)
        if self._meta(key).get("generation") != generation:
            target.unlink(missing_ok=True)
            raise ObjectChanged
        meta = {**self._meta(key), "owner": owner, "generation": uuid.uuid4().hex}
        self._meta_path(destination).write_text(json.dumps(meta))

    def owner(self, key):
        return self._meta(key).get("owner")

    def open(self, key):
        try:
            handle = self._path(key).open("rb")
        except FileNotFoundError:
            raise ObjectNotFound from None
        with handle:
            while chunk := handle.read(CHUNK):
                yield chunk

    def delete(self, key):
        try:
            self._path(key).unlink(missing_ok=True)
            self._meta_path(key).unlink(missing_ok=True)
        except ObjectNotFound:
            pass


@cache
def get_storage() -> DocumentStorage:
    kind = settings.DOCUMENT_STORAGE
    if kind == "replit":
        return ReplitStorage()
    if kind == "local":
        return LocalStorage(settings.DOCUMENT_STORAGE_DIR)
    if kind == "s3":
        return S3Storage(settings.DOCUMENT_BUCKET, settings.DOCUMENT_PREFIX)
    if kind == "gcs":
        return GCSStorage(f"/{settings.DOCUMENT_BUCKET}/{settings.DOCUMENT_PREFIX}")
    raise ValueError(f"Unknown DOCUMENT_STORAGE: {kind}")
