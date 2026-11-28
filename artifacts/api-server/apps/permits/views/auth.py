"""Who is signed in. Sign-in itself is allauth's headless API under /api/_allauth/."""

from __future__ import annotations

from django.http import JsonResponse
from django.middleware.csrf import get_token

from apps.permits.views.base import PermitView


class AuthUserView(PermitView):
    cache_control = "private, no-store"

    def get(self, request):
        # Sets the csrftoken cookie that the guide echoes in X-CSRFToken on writes.
        get_token(request._request)
        user = request.user
        if not user or not user.is_authenticated:
            return JsonResponse({"user": None})
        return JsonResponse({"user": {
            "id": str(user.pk), "email": user.email or None,
            "firstName": user.first_name or None, "lastName": user.last_name or None,
            "profileImageUrl": None,
        }})


class HealthzView(PermitView):
    def get(self, request):
        return JsonResponse({"status": "ok"})
