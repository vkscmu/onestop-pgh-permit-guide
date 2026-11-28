"""
Shared request handling for the permit guide API.

Errors are always ``{"error": "<resident-facing message>"}``. Sign-in uses
the session cookie; DRF enforces CSRF for signed-in requests, and the
Express-era ``X-Requested-With: permit-guide`` header is still required on
private writes as a second same-origin signal.
"""

from __future__ import annotations

import json
import logging
import threading
import time

from django.http import JsonResponse
from rest_framework.authentication import SessionAuthentication
from rest_framework.exceptions import APIException, AuthenticationFailed, NotAuthenticated, PermissionDenied
from rest_framework.permissions import AllowAny
from rest_framework.views import APIView

log = logging.getLogger("apps.permits")

DEFAULT_BODY_LIMIT = 100 * 1024  # express.json() default
_NOT_JSON = object()


class BodyTooLarge(Exception):
    pass


def error(status: int, message: str, **extra) -> JsonResponse:
    return JsonResponse({"error": message, **extra}, status=status)


def no_store(response, private: bool = False):
    response["Cache-Control"] = "private, no-store" if private else "no-store"
    return response


class PermitView(APIView):
    authentication_classes = [SessionAuthentication]
    permission_classes = [AllowAny]
    # Shown when a signed-in write fails CSRF, matching the area's 403 wording.
    forbidden_message = "Please make changes from the permit guide."
    body_limit = DEFAULT_BODY_LIMIT
    cache_control: str | None = None

    def handle_exception(self, exc):
        if isinstance(exc, PermissionDenied | NotAuthenticated | AuthenticationFailed):
            return error(403, self.forbidden_message)
        if isinstance(exc, BodyTooLarge):
            return error(413, "This request is too large.")
        if isinstance(exc, APIException):
            return error(exc.status_code, str(exc.detail))
        return self.unexpected(exc)

    def unexpected(self, exc):
        # Exception text can include SQL, URLs or provider details; log only the type.
        log.error("Request failed (%s)", type(exc).__name__)
        return error(500, "Something went wrong. Please retry.")

    def finalize_response(self, request, response, *args, **kwargs):
        response = super().finalize_response(request, response, *args, **kwargs)
        if self.cache_control and "Cache-Control" not in response:
            response["Cache-Control"] = self.cache_control
        return response

    def json_body(self, request):
        """The parsed JSON body, or None when absent, not JSON or malformed."""
        raw_request = request._request
        length = int(raw_request.META.get("CONTENT_LENGTH") or 0)
        if length > self.body_limit:
            raise BodyTooLarge
        if raw_request.content_type != "application/json":
            return None
        body = raw_request.body
        if len(body) > self.body_limit:
            raise BodyTooLarge
        try:
            return json.loads(body) if body else None
        except ValueError:
            return None

    @staticmethod
    def user_id(request) -> str | None:
        user = request.user
        return str(user.pk) if user and user.is_authenticated else None

    @staticmethod
    def from_guide(request) -> bool:
        return request.method in ("GET", "HEAD") or request.headers.get("X-Requested-With") == "permit-guide"


class IntakeLimiter:
    """
    Bounded per-process concurrency and request window protect the public
    demo's AI budget: 8 requests at once, 90 per minute.
    """

    def __init__(self, concurrent: int = 8, per_minute: int = 90):
        self.concurrent, self.per_minute = concurrent, per_minute
        self.lock = threading.Lock()
        self.active = 0
        self.window_start = time.monotonic()
        self.window_count = 0

    def acquire(self) -> bool:
        with self.lock:
            now = time.monotonic()
            if now - self.window_start > 60:
                self.window_start, self.window_count = now, 0
            if self.active >= self.concurrent or self.window_count >= self.per_minute:
                return False
            self.window_count += 1
            self.active += 1
            return True

    def release(self) -> None:
        with self.lock:
            self.active -= 1


intake_limiter = IntakeLimiter()


class IntakeView(PermitView):
    """Public guidance endpoints. No sign-in; each request counts toward the limiter."""

    forbidden_message = "Please retry from the permit guide."

    def dispatch(self, request, *args, **kwargs):
        if not intake_limiter.acquire():
            response = error(429, "The guide is busy. Please wait a moment and try again.")
            return response
        try:
            return super().dispatch(request, *args, **kwargs)
        finally:
            intake_limiter.release()
