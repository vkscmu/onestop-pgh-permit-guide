"""
Permit guide data. Practice drafts only: nothing here is an official City
application, submission or approval.
"""

from __future__ import annotations

import uuid

from django.conf import settings
from django.db import models
from django.db.models import Q

DEFAULT_PROJECT_NAME = "My first project"

WORKFLOW_CHOICES = [
    ("right-of-way", "Right-of-way"),
    ("fence", "EZ Building"),
    ("occupancy-only", "Occupancy only"),
    ("pre-application", "Pre-application"),
    ("demolition-entire", "Demolition - entire structure"),
    ("demolition-interior", "Demolition - interior"),
    ("standard-electrical", "Standard electrical"),
    ("standard-mechanical", "Standard mechanical"),
]


class PermitDraft(models.Model):
    """A named project. Stable ids keep supporting files attached when renamed."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="permit_drafts"
    )
    name = models.CharField(max_length=100, default=DEFAULT_PROJECT_NAME)
    # Backward-compatible home for clients that do not name a project.
    is_default = models.BooleanField(default=False)
    # Right-of-way answers. Other simulators keep independent revisions in
    # workflow_snapshots so they never overwrite one another.
    snapshot = models.JSONField(null=True, blank=True)
    workflow_snapshots = models.JSONField(default=dict, blank=True)
    revision = models.IntegerField(default=0)
    updated_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        verbose_name = "project"
        constraints = [
            models.UniqueConstraint(
                fields=["owner"], condition=Q(is_default=True), name="permit_draft_one_default"
            )
        ]
        indexes = [models.Index(fields=["owner"], name="permit_draft_owner")]

    def __str__(self) -> str:
        return self.name


class PermitDocument(models.Model):
    """A private supporting file. Pending until its bytes pass validation."""

    class State(models.TextChoices):
        PENDING = "pending"
        READY = "ready"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    draft = models.ForeignKey(PermitDraft, on_delete=models.PROTECT, related_name="documents")
    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="permit_documents"
    )
    name = models.TextField()
    size = models.IntegerField()
    content_type = models.TextField()
    category = models.TextField(default="", blank=True)
    comments = models.TextField(default="", blank=True)
    workflow = models.TextField(default="right-of-way", choices=WORKFLOW_CHOICES)
    state = models.TextField(default=State.PENDING, choices=State.choices)
    # Storage keys, never shown to residents or written to logs.
    upload_path = models.TextField()
    object_path = models.TextField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "supporting document"
        indexes = [models.Index(fields=["owner"], name="permit_document_owner")]

    def __str__(self) -> str:
        return self.name


class VoiceUsage(models.Model):
    """A voice reservation. No audio, transcript, signed URL or credential is stored."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    resident = models.TextField()
    kind = models.TextField()
    created_at = models.DateTimeField()
    lease_until = models.DateTimeField()

    class Meta:
        indexes = [models.Index(fields=["created_at"], name="voice_usage_created")]


class VoiceEvent(models.Model):
    """Anonymous operator signal: a local limit or provider failure. Kept 7 days."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    kind = models.TextField()
    outcome = models.TextField()
    reason = models.TextField()
    created_at = models.DateTimeField()

    class Meta:
        indexes = [models.Index(fields=["created_at"], name="voice_event_created")]

    def __str__(self) -> str:
        return f"{self.kind} {self.outcome}: {self.reason}"


class AiUsage(models.Model):
    """
    One model call made on a resident's behalf. Counts and outcome only: no
    question, answer, draft content or provider error text is stored.
    """

    user = models.ForeignKey("users.User", null=True, on_delete=models.SET_NULL, related_name="ai_usage")
    kind = models.CharField(max_length=40)  # help, field-check, ez-guide, workflow-guide, permit-need, voice-review...
    workflow = models.CharField(max_length=60, blank=True)
    model = models.CharField(max_length=80, blank=True)
    prompt_tokens = models.PositiveIntegerField(default=0)
    completion_tokens = models.PositiveIntegerField(default=0)
    ok = models.BooleanField(default=True)
    error_type = models.CharField(max_length=80, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ("-created_at",)
        indexes = [models.Index(fields=["user", "created_at"], name="ai_usage_user_created")]

    def __str__(self) -> str:
        return f"{self.kind} {'ok' if self.ok else 'error'}"
