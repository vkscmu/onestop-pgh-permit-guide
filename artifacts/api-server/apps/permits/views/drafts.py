"""Named projects, the right-of-way draft and per-workflow drafts (compare-and-swap saves)."""

from __future__ import annotations

from django.db import IntegrityError, transaction
from django.http import JsonResponse
from django.utils import timezone

from apps.permits import workflows
from apps.permits.models import PermitDraft
from apps.permits.schemas import ProjectName, RenameProject, SavePermitDraftBody, SaveWorkflowDraftBody, parse, valid_uuid
from apps.permits.utils import iso, js_json, js_length
from apps.permits.views.base import PermitView, error


def default_project(owner_id: str) -> PermitDraft:
    """Backward-compatible home for clients that do not name a project.
    Never resolve an unspecified project by whichever row comes back first."""
    try:
        with transaction.atomic():
            return PermitDraft.objects.get_or_create(owner_id=owner_id, is_default=True)[0]
    except IntegrityError:  # created concurrently
        return PermitDraft.objects.get(owner_id=owner_id, is_default=True)


def owned_project(owner_id: str, draft_id: str | None) -> PermitDraft | None:
    if not draft_id:
        return default_project(owner_id)
    return PermitDraft.objects.filter(id=draft_id, owner_id=owner_id).first()


def project_summary(draft: PermitDraft) -> dict:
    return {"id": str(draft.id), "name": draft.name, "isDefault": draft.is_default,
            "revision": draft.revision, "updatedAt": iso(draft.updated_at)}


def _draft_id_param(request) -> tuple[bool, str | None]:
    value = request.query_params.get("draftId")
    if value is None:
        return True, None
    return valid_uuid(value), value


class ProjectAreaView(PermitView):
    forbidden_message = "Please save from the permit guide."
    cache_control = "private, no-store"

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        self.owner_id = self.user_id(request)

    def guard(self, request):
        if not self.owner_id:
            return error(401, "Sign in to save or resume your draft.")
        if not self.from_guide(request):
            return error(403, self.forbidden_message)
        return None


class ProjectListView(ProjectAreaView):
    def get(self, request):
        if denied := self.guard(request):
            return denied
        default_project(self.owner_id)
        rows = PermitDraft.objects.filter(owner_id=self.owner_id).order_by("name", "id")
        return JsonResponse([project_summary(r) for r in rows], safe=False)

    def post(self, request):
        if denied := self.guard(request):
            return denied
        body = parse(ProjectName, self.json_body(request))
        if not body or not body.name.strip():
            return error(400, "Give this project a name between 1 and 100 characters.")
        default_project(self.owner_id)
        draft = PermitDraft.objects.create(owner_id=self.owner_id, name=body.name.strip())
        return JsonResponse(project_summary(draft), status=201)


class ProjectDetailView(ProjectAreaView):
    def patch(self, request, draft_id):
        if denied := self.guard(request):
            return denied
        body = parse(RenameProject, self.json_body(request))
        if not valid_uuid(draft_id) or not body or not body.name.strip():
            return error(400, "Give this project a name between 1 and 100 characters.")
        if not owned_project(self.owner_id, draft_id):
            return error(404, "Project not found.")
        with transaction.atomic():
            draft = PermitDraft.objects.select_for_update().filter(id=draft_id, owner_id=self.owner_id).first()
            if not draft or draft.revision != body.revision:
                return error(409, "This project changed elsewhere. Reload before renaming.")
            draft.name = body.name.strip()
            draft.revision += 1
            draft.updated_at = timezone.now()
            draft.save(update_fields=["name", "revision", "updated_at"])
        return JsonResponse(project_summary(draft))


class PermitDraftView(ProjectAreaView):
    """The right-of-way draft stored on a project."""

    def get(self, request):
        if denied := self.guard(request):
            return denied
        ok, draft_id = _draft_id_param(request)
        if not ok:
            return error(400, "Invalid project ID.")
        draft = owned_project(self.owner_id, draft_id)
        if not draft:
            return error(404, "Project not found.")
        return JsonResponse({"revision": draft.revision, "snapshot": draft.snapshot,
                             "updatedAt": iso(draft.updated_at)})

    def put(self, request):
        if denied := self.guard(request):
            return denied
        raw = self.json_body(request)
        body = parse(SavePermitDraftBody, raw)
        ok, draft_id = _draft_id_param(request)
        if not ok or not body or js_length(js_json(raw)) > 20000:
            return error(400, "This draft could not be saved. Download a copy and check the answers.")
        draft = owned_project(self.owner_id, draft_id)
        if not draft:
            return error(404, "Project not found.")
        # Compare-and-swap: another tab or device cannot silently overwrite a newer draft.
        with transaction.atomic():
            row = PermitDraft.objects.select_for_update().filter(id=draft.id, owner_id=self.owner_id).first()
            if not row or row.revision != body.revision:
                return error(409, "A newer draft was saved elsewhere. Choose which version to keep.")
            row.snapshot = body.snapshot.model_dump()
            row.revision += 1
            row.updated_at = timezone.now()
            row.save(update_fields=["snapshot", "revision", "updated_at"])
        return JsonResponse({"revision": row.revision, "updatedAt": iso(row.updated_at), "snapshot": row.snapshot})


EMPTY_WORKFLOW_DRAFT = {"revision": 0, "draft": None, "updatedAt": None}


class WorkflowDraftView(PermitView):
    forbidden_message = "Save from the permit guide."
    cache_control = "private, no-store"

    def guard(self, request):
        if not self.user_id(request):
            return error(401, "Sign in to save or resume your project.")
        if not self.from_guide(request):
            return error(403, self.forbidden_message)
        return None

    def get(self, request, workflow):
        if denied := self.guard(request):
            return denied
        draft_id = request.query_params.get("draftId")
        if workflow not in workflows.WORKFLOW_IDS or not valid_uuid(draft_id):
            return error(400, "Choose a valid workflow and project.")
        project = PermitDraft.objects.filter(id=draft_id, owner_id=self.user_id(request)).first()
        if not project:
            return error(404, "Project not found.")
        return JsonResponse((project.workflow_snapshots or {}).get(workflow) or EMPTY_WORKFLOW_DRAFT)

    def put(self, request, workflow):
        if denied := self.guard(request):
            return denied
        owner_id = self.user_id(request)
        draft_id = request.query_params.get("draftId")
        raw = self.json_body(request)
        body = parse(SaveWorkflowDraftBody, raw)
        if (workflow not in workflows.WORKFLOW_IDS or not valid_uuid(draft_id) or not body
                or js_length(js_json(raw)) > 50_000
                or not workflows.valid_workflow_draft(workflows.WORKFLOWS[workflow], body.draft.model_dump())):
            return error(400, "The answers do not match this application. Your saved draft was not changed.")
        with transaction.atomic():
            project = PermitDraft.objects.select_for_update().filter(id=draft_id, owner_id=owner_id).first()
            if not project:
                return error(404, "Project not found.")
            snapshots = dict(project.workflow_snapshots or {})
            previous = snapshots.get(workflow) or EMPTY_WORKFLOW_DRAFT
            if previous.get("revision") != body.revision:
                return error(409, "Newer answers were saved elsewhere. Reload that version before choosing what to save.")
            now = timezone.now()
            saved = {"revision": previous["revision"] + 1, "draft": body.draft.model_dump(), "updatedAt": iso(now)}
            snapshots[workflow] = saved
            project.workflow_snapshots = snapshots
            project.revision += 1
            project.updated_at = now
            project.save(update_fields=["workflow_snapshots", "revision", "updated_at"])
        return JsonResponse(saved)
