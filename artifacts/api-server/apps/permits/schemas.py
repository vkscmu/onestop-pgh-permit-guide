"""
Request and response shapes from lib/api-spec/openapi.yaml.

Validation is strict on types (a number is never accepted as text) and
ignores unknown keys, matching the generated Zod schemas the Express API used.
"""

from __future__ import annotations

import re
import uuid
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StrictBool, StrictInt, StrictStr, ValidationError

from apps.permits.workflows import DOCUMENT_WORKFLOWS, WORKFLOW_IDS

__all__ = ["ValidationError", "parse"]


class Model(BaseModel):
    model_config = ConfigDict(extra="ignore", strict=True)


def Str(max_length: int | None = None, min_length: int | None = None):  # noqa: N802
    return Annotated[StrictStr, Field(max_length=max_length, min_length=min_length)]


Role = Literal["user", "assistant"]
WorkflowId = Literal[WORKFLOW_IDS]  # type: ignore[valid-type]
DocumentWorkflow = Literal[DOCUMENT_WORKFLOWS]  # type: ignore[valid-type]
PermitField = Literal[
    "permitType", "description", "applicantRole", "address", "specificLocation", "startDate",
    "endDate", "trafficImpact", "streetTree", "contractor", "contactName", "email", "phone",
]
Simulator = Literal[
    "building", "row", "mechanical", "electrical", "occupancy-only", "pre-application",
    "demolition-entire", "demolition-interior", "standard-electrical", "standard-mechanical",
]
_UUID = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$", re.I)


def valid_uuid(value) -> bool:
    if not isinstance(value, str) or not _UUID.match(value):
        return False
    try:
        uuid.UUID(value)
    except ValueError:
        return False
    return True


def parse(model: type[BaseModel], data):
    """Return a validated model, or None when the payload does not match."""
    if not isinstance(data, dict):
        return None
    try:
        return model.model_validate(data)
    except ValidationError:
        return None


# --- Help and field checks --------------------------------------------------
class Turn(Model):
    role: Role
    content: Str(4000)


class AskGuideBody(Model):
    message: Str(2000, 1)
    context: dict[StrictStr, Str(4000)]
    history: Annotated[list[Turn], Field(max_length=12)] | None = None


class CheckFieldBody(Model):
    field: PermitField
    value: Str(4000)
    context: dict[StrictStr, Str(4000)]


class LookupLocationBody(Model):
    query: Str(300, 3)
    kind: Literal["address", "parcel"]


class WorkflowHistoryTurn(Model):
    role: Role
    content: Str(3000)


class CoApplicant(Model):
    name: Str(200)
    email: Str(254)


class WorkflowDraft(Model):
    answers: dict[StrictStr, Str(4000) | Annotated[list[Str(200)], Field(max_length=30)]]
    coApplicants: Annotated[list[CoApplicant], Field(max_length=20)]  # noqa: N815
    step: Annotated[StrictInt, Field(ge=0, le=5)]


class AskWorkflowGuideBody(Model):
    message: Str(2000, 1)
    draft: WorkflowDraft
    field: Str(200) | None = None
    history: Annotated[list[WorkflowHistoryTurn], Field(max_length=12)] | None = None


class PermitNeedTurn(Model):
    role: Role
    content: Str(3000, 1)


class AssessPermitNeedBody(Model):
    turns: Annotated[list[PermitNeedTurn], Field(min_length=1, max_length=30)]


class Recommendation(Model):
    simulator: Simulator
    reason: Str(600, 1)


class PermitNeedAdvice(Model):
    answer: Str(2400, 1)
    outcome: Literal["needs_details", "may_be_exempt", "review_needed", "confirm_with_city"]
    recommendations: Annotated[list[Recommendation], Field(max_length=10)]
    projectSummary: Str(1200)  # noqa: N815


class VoiceTurn(Model):
    role: Role
    content: Str(4000)


class ExtractVoiceFieldsBody(Model):
    turns: Annotated[list[VoiceTurn], Field(min_length=1, max_length=200)]
    context: dict[StrictStr, Str(4000)]


class FieldChange(Model):
    field: PermitField
    value: Str(1500)


class VoiceExtraction(Model):
    transcript: StrictStr
    answer: StrictStr
    audio: StrictStr | None = None
    changes: Annotated[list[FieldChange], Field(max_length=14)]


class FieldCheckResult(Model):
    status: Literal["valid", "warning", "invalid"]
    message: StrictStr
    suggestion: StrictStr | None = None


# --- Projects and drafts ----------------------------------------------------
class ProjectName(Model):
    name: Annotated[StrictStr, Field(min_length=1, max_length=100, pattern=r"\S")]


class RenameProject(ProjectName):
    revision: Annotated[StrictInt, Field(ge=0, le=2147483646)]


class LocationRecord(Model):
    id: StrictStr
    address: StrictStr
    municipality: StrictStr
    parcelId: StrictStr  # noqa: N815


class SavedLocation(Model):
    record: LocationRecord
    checkedAt: Str(40)  # noqa: N815
    value: Str(300)


class RowSnapshot(Model):
    draft: dict[StrictStr, Str(1500)]
    stepId: Literal["contact", "project", "location", "schedule", "review"]  # noqa: N815
    ack: StrictBool
    doneAt: Str(40) | None  # noqa: N815
    location: SavedLocation | None


class SavePermitDraftBody(Model):
    revision: Annotated[StrictInt, Field(ge=0, le=2147483646)]
    snapshot: RowSnapshot


class SaveWorkflowDraftBody(Model):
    revision: Annotated[StrictInt, Field(ge=0)]
    draft: WorkflowDraft


# --- Documents --------------------------------------------------------------
class RequestDocumentUploadBody(Model):
    draftId: StrictStr | None = None  # noqa: N815
    name: Str(200, 1)
    size: Annotated[StrictInt, Field(ge=1, le=10 * 1024 * 1024)]
    contentType: Literal["application/pdf", "image/jpeg", "image/png"]  # noqa: N815
    category: Str(200)
    comments: Str(2000) | None = None
    workflow: DocumentWorkflow | None = None


class UpdateDocumentMetadataBody(Model):
    category: Str(200, 1)
    comments: Str(2000)
