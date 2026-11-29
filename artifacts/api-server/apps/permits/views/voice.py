"""Signed-in voice pilot: ElevenLabs sessions, answer review and operator capacity."""

from __future__ import annotations

from django.conf import settings
from django.http import JsonResponse

from apps.permits.schemas import ExtractVoiceFieldsBody, parse
from apps.permits.services import ai, elevenlabs
from apps.permits.services.voice_budget import (
    VoiceLimitError, provider_failure_reason, record_provider_failure, release_voice_request, reserve_voice,
)
from apps.permits.services.voice_capacity import voice_capacity
from apps.permits.services.voice_extraction import extract_permit_fields
from apps.permits.views.base import PermitView, error, log

SESSION_FAILURE = (
    "Voice could not connect. Wait at least a minute before retrying; an issued connection may reserve "
    "your slot for up to 26 minutes. Typed help is available and your form is unchanged."
)
EXTRACT_FAILURE = (
    "Answer review is unavailable. Try again in a minute. Your conversation is still here; the form and "
    "typed help remain available."
)


def unavailable(exc: BaseException, message: str) -> JsonResponse:
    if isinstance(exc, VoiceLimitError):
        response = error(429, str(exc))
        response["Retry-After"] = str(exc.retry_after)
    else:
        response = error(503, message)
        response["Retry-After"] = "60"
    return response


def note_provider_failure(kind: str, exc: BaseException, status: int | None = None) -> None:
    """Only failures after a reservation are attributed to the provider."""
    try:
        record_provider_failure(kind, provider_failure_reason(exc, status))
    except Exception:
        log.warning("Voice provider failure could not be recorded")


class VoiceView(PermitView):
    cache_control = "no-store"
    forbidden_message = "Open the permit guide to use voice help."
    body_limit = 900 * 1024

    def guard(self, request):
        if not self.user_id(request):
            return error(401, "Log in to use pilot voice calls and answer review. The form and typed help "
                              "do not require login.")
        if (request.headers.get("Sec-Fetch-Site") == "cross-site"
                or request._request.content_type != "application/json"):
            return error(403, self.forbidden_message)
        return None


class VoiceSessionView(VoiceView):
    agent_id: str | None = None

    def post(self, request):
        if denied := self.guard(request):
            return denied
        if not self.agent_id:
            return error(503, "This voice guide is not configured. Typed permit screening is available.")
        reserved = False
        try:
            reserve_voice(self.user_id(request), "session")
            reserved = True
            return JsonResponse({"signedUrl": elevenlabs.signed_conversation_url(self.agent_id)})
        except Exception as exc:
            if reserved:
                note_provider_failure("session", exc, getattr(exc, "status", None))
            log.warning("ElevenLabs session unavailable")
            return unavailable(exc, SESSION_FAILURE)


class PermitVoiceSessionView(VoiceSessionView):
    agent_id = elevenlabs.PERMIT_AGENT_ID


class TriageVoiceSessionView(VoiceSessionView):
    agent_id = elevenlabs.PERMIT_TRIAGE_AGENT_ID


class VoiceExtractView(VoiceView):
    def post(self, request):
        if denied := self.guard(request):
            return denied
        body = parse(ExtractVoiceFieldsBody, self.json_body(request))
        if not body or len(body.context) > 20:
            return error(400, "The conversation is too long or incomplete. Start a new conversation or enter "
                              "the remaining answers directly.")
        if not any(t.role == "user" and t.content.strip() for t in body.turns):
            return error(400, "No resident answers were heard. Please speak with the helper before reviewing.")
        usage_id = None
        try:
            usage_id = reserve_voice(self.user_id(request), "extract")
            with ai.usage_scope(self.user_id(request), "voice-review"):
                result = extract_permit_fields([t.model_dump() for t in body.turns], body.context)
            return JsonResponse(result)
        except Exception as exc:
            if usage_id:
                note_provider_failure("extract", exc)
            log.warning("Conversation field extraction unavailable")
            return unavailable(exc, EXTRACT_FAILURE)
        finally:
            if usage_id:
                try:
                    release_voice_request(usage_id)
                except Exception:
                    log.warning("Voice request release unavailable; lease will expire")


def is_voice_operator(user_id: str | None, configured: str | None = None) -> bool:
    """Operators are named explicitly by account id. Unset or empty means none."""
    configured = settings.VOICE_OPERATOR_IDS if configured is None else configured
    if not user_id or not configured:
        return False
    return user_id in [i.strip() for i in configured.split(",") if i.strip()]


class VoiceCapacityView(PermitView):
    cache_control = "no-store"

    def get(self, request):
        user_id = self.user_id(request)
        if not user_id:
            return error(401, "Log in with an operator account.")
        if not is_voice_operator(user_id):
            # The caller's own account id lets an administrator add it.
            return error(403, "This account is not a pilot operator.", accountId=user_id)
        try:
            return JsonResponse(voice_capacity())
        except Exception:
            log.warning("Voice capacity summary unavailable")
            return error(503, "Capacity data is unavailable. Voice admission also fails closed while "
                              "storage is down.")
