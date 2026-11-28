"""Private supporting files: reserve, upload directly to storage, validate, download, remove."""

from __future__ import annotations

from datetime import timedelta
from urllib.parse import quote

from django.db import transaction
from django.db.models import Q
from django.http import HttpResponse, JsonResponse, StreamingHttpResponse
from django.utils import timezone
from django.views import View
from django.views.decorators.csrf import csrf_exempt
from django.utils.decorators import method_decorator

from apps.permits.models import PermitDocument, PermitDraft
from apps.permits.schemas import RequestDocumentUploadBody, UpdateDocumentMetadataBody, parse, valid_uuid
from apps.permits.services.documents import (
    MAX_BYTES, InvalidDocument, finalize_file, public_document, remove_object, valid_file_name,
)
from apps.permits.services.storage import LocalStorage, ObjectNotFound, get_storage
from apps.permits.views.base import PermitView, error, log
from apps.permits.views.drafts import owned_project
from apps.permits.workflows import valid_document_type

UPLOAD_WINDOW = timedelta(minutes=15)
MAX_FILES = 10
STORAGE_UNAVAILABLE = "Document storage is unavailable. Please retry; your form and chat are unchanged."


class DocumentAreaView(PermitView):
    cache_control = "private, no-store"
    forbidden_message = "Please make changes from the permit guide."

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        self.owner_id = self.user_id(request)

    def guard(self, request):
        if not self.owner_id:
            return error(401, "Log in to manage supporting documents.")
        if not self.from_guide(request):
            return error(403, self.forbidden_message)
        return None

    def unexpected(self, exc):
        # Never return SDK errors, signed URLs or storage keys to clients or logs.
        log.error("Document operation failed (%s)", type(exc).__name__)
        return error(503, STORAGE_UNAVAILABLE)


class DocumentListView(DocumentAreaView):
    def get(self, request):
        if denied := self.guard(request):
            return denied
        draft_id = request.query_params.get("draftId")
        if draft_id is not None and not valid_uuid(draft_id):
            return error(400, "Invalid project ID.")
        draft = owned_project(self.owner_id, draft_id)
        if not draft:
            return error(404, "Project not found.")
        rows = PermitDocument.objects.filter(
            owner_id=self.owner_id, draft=draft, state=PermitDocument.State.READY,
        ).order_by("-created_at")
        return JsonResponse([public_document(d) for d in rows], safe=False)

    def post(self, request):
        if denied := self.guard(request):
            return denied
        body = parse(RequestDocumentUploadBody, self.json_body(request))
        if (not body or not valid_file_name(body.name, body.contentType)
                or not valid_document_type(body.category, body.workflow or "right-of-way")
                or (body.draftId is not None and not valid_uuid(body.draftId))):
            return error(400, "Choose a PDF, JPEG, or PNG with a matching filename, up to 10 MB (not empty).")
        draft = owned_project(self.owner_id, body.draftId)
        if not draft:
            return error(404, "Project not found.")
        with transaction.atomic():
            PermitDraft.objects.select_for_update().filter(id=draft.id).first()
            recent = timezone.now() - UPLOAD_WINDOW
            count = PermitDocument.objects.filter(draft=draft).filter(
                Q(state=PermitDocument.State.READY) | Q(created_at__gt=recent)
            ).count()
            if count >= MAX_FILES:
                return error(409, "This draft has ten files or uploads in progress. Remove a file or wait "
                                  "15 minutes for an interrupted upload to expire.")
            upload_url, key = get_storage().create_upload()
            doc = PermitDocument.objects.create(
                owner_id=self.owner_id, draft=draft, name=body.name, size=body.size,
                content_type=body.contentType, category=body.category, comments=body.comments or "",
                workflow=body.workflow or "right-of-way", upload_path=key,
            )
        if upload_url.startswith("/"):
            upload_url = request.build_absolute_uri(upload_url)
        return JsonResponse({"id": str(doc.id), "uploadUrl": upload_url}, status=201)


class DocumentDetailView(DocumentAreaView):
    def patch(self, request, doc_id):
        if denied := self.guard(request):
            return denied
        body = parse(UpdateDocumentMetadataBody, self.json_body(request))
        if not valid_uuid(doc_id) or not body:
            return error(400, "Choose a document type and keep comments under 2,001 characters.")
        doc = PermitDocument.objects.filter(id=doc_id, owner_id=self.owner_id, state="ready").first()
        if not doc:
            return error(404, "Document not found.")
        if not valid_document_type(body.category, doc.workflow):
            return error(400, "Choose a document type from this application's list.")
        updated = PermitDocument.objects.filter(id=doc.id, owner_id=self.owner_id, state="ready").update(
            category=body.category, comments=body.comments,
        )
        if not updated:
            return error(404, "Document not found.")
        doc.refresh_from_db()
        return JsonResponse(public_document(doc))

    def delete(self, request, doc_id):
        if denied := self.guard(request):
            return denied
        if not valid_uuid(doc_id):
            return error(400, "Invalid document ID.")
        with transaction.atomic():
            doc = PermitDocument.objects.select_for_update().filter(id=doc_id, owner_id=self.owner_id).first()
            if not doc:
                return error(404, "Document not found.")
            remove_object(doc.object_path)
            remove_object(doc.upload_path)
            doc.delete()
        return HttpResponse(status=204)


class DocumentCompleteView(DocumentAreaView):
    def post(self, request, doc_id):
        if denied := self.guard(request):
            return denied
        if not valid_uuid(doc_id):
            return error(400, "Invalid document ID.")
        pending = PermitDocument.objects.filter(id=doc_id, owner_id=self.owner_id).first()
        if not pending:
            return error(404, "Document not found.")
        try:
            with transaction.atomic():
                # Lock the document's actual project, not an arbitrary draft for this owner.
                PermitDraft.objects.select_for_update().filter(
                    id=pending.draft_id, owner_id=self.owner_id).first()
                doc = PermitDocument.objects.select_for_update().filter(
                    id=doc_id, owner_id=self.owner_id).first()
                if not doc:
                    return error(404, "Document not found.")
                if doc.state != PermitDocument.State.READY:
                    if timezone.now() - doc.created_at > UPLOAD_WINDOW:
                        raise InvalidDocument("Upload expired. Remove it and choose the file again.")
                    object_path = finalize_file(doc)
                    try:
                        doc.object_path = object_path
                        doc.state = PermitDocument.State.READY
                        doc.save(update_fields=["object_path", "state"])
                    except Exception:
                        remove_object(object_path)
                        raise
        except InvalidDocument as exc:
            return error(422, str(exc))
        # Best-effort cleanup of staging; the retained object is independent.
        try:
            remove_object(doc.upload_path)
        except Exception:
            log.warning("Staging document cleanup deferred")
        return JsonResponse(public_document(doc))


def content_disposition(name: str) -> str:
    return "attachment; filename*=UTF-8''" + quote(name, safe="!~")


class DocumentDownloadView(DocumentAreaView):
    def get(self, request, doc_id):
        if denied := self.guard(request):
            return denied
        if not valid_uuid(doc_id):
            return error(400, "Invalid document ID.")
        doc = PermitDocument.objects.filter(id=doc_id, owner_id=self.owner_id, state="ready").first()
        if not doc or not doc.object_path:
            return error(404, "Document not found.")
        storage = get_storage()
        try:
            if storage.owner(doc.object_path) != self.owner_id:
                return error(404, "Document not found.")
            chunks = storage.open(doc.object_path)
            first = next(chunks, b"")
        except ObjectNotFound:
            return error(404, "Document not found.")

        def stream():
            yield first
            yield from chunks

        response = StreamingHttpResponse(stream(), content_type="application/octet-stream")
        response["X-Content-Type-Options"] = "nosniff"
        response["Content-Disposition"] = content_disposition(doc.name)
        response["Content-Length"] = str(doc.size)
        return response


@method_decorator(csrf_exempt, name="dispatch")
class LocalUploadView(View):
    """
    Development stand-in for a cloud signed upload URL (DOCUMENT_STORAGE=local).
    The signed, expiring token in the path is the only credential, exactly like a
    presigned URL; bytes are still validated on completion.
    """

    def put(self, request, token):
        storage = get_storage()
        key = LocalStorage.upload_key(token)
        if not isinstance(storage, LocalStorage) or not key:
            return HttpResponse(status=403)
        if int(request.META.get("CONTENT_LENGTH") or 0) > MAX_BYTES:
            return HttpResponse(status=413)

        def chunks():
            while chunk := request.read(256 * 1024):
                yield chunk

        if not storage.write_upload(key, chunks(), request.content_type or None, MAX_BYTES):
            return HttpResponse(status=413)
        return HttpResponse(status=200)
