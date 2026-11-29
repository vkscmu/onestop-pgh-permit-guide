"""
Staff-only admin page API: hand out access codes, review AI usage, pause accounts.

Staff are accounts with ``is_staff`` or named in ``STAFF_USER_IDS``. Usage rows
hold counts and outcomes only, never what a resident asked or answered.
"""

from __future__ import annotations

from datetime import timedelta

from django.conf import settings
from django.contrib.auth import get_user_model
from django.db.models import Count, Max, Q, Sum
from django.db.models.functions import TruncDate
from django.http import JsonResponse
from django.utils import timezone

from apps.permits.models import AiUsage
from apps.permits.views.base import PermitView, error
from apps.users import services as user_services
from apps.users.models import AccessCode

User = get_user_model()
MAX_CODES_PER_REQUEST = 50


def is_staff_account(user) -> bool:
    if not user or not user.is_authenticated or not user.is_active:
        return False
    ids = [i.strip() for i in (settings.STAFF_USER_IDS or "").split(",") if i.strip()]
    return bool(user.is_staff or str(user.pk) in ids)


class StaffView(PermitView):
    cache_control = "private, no-store"
    forbidden_message = "Open the permit guide to use the admin page."

    def guard(self, request, write: bool = False):
        if not request.user.is_authenticated:
            return error(401, "Sign in with an admin account.")
        if not is_staff_account(request.user):
            # The caller's own account id lets an administrator add it to STAFF_USER_IDS.
            return error(403, "This account is not an administrator.", accountId=str(request.user.pk))
        if write and not self.from_guide(request):
            return error(403, self.forbidden_message)
        return None


def _code(c: AccessCode) -> dict:
    status = ("revoked" if not c.is_active else "expired" if c.is_expired
              else "used up" if c.is_exhausted else "active")
    return {
        "id": c.pk, "code": c.code, "label": c.label, "maxUses": c.max_uses, "uses": c.uses,
        "expiresAt": c.expires_at.isoformat() if c.expires_at else None, "isActive": c.is_active,
        "status": status, "createdAt": c.created_at.isoformat(),
        "redemptions": [{"email": r.user.email, "redeemedAt": r.redeemed_at.isoformat()}
                        for r in c.redemptions.all()],
    }


def _codes():
    return AccessCode.objects.prefetch_related("redemptions__user")


class AccessCodeListView(StaffView):
    def get(self, request):
        if denied := self.guard(request):
            return denied
        return JsonResponse({"codes": [_code(c) for c in _codes()]})

    def post(self, request):
        if denied := self.guard(request, write=True):
            return denied
        body = self.json_body(request)
        if not isinstance(body, dict):
            return error(400, "Send the code details as JSON.")
        label = str(body.get("label") or "").strip()[:200]
        max_uses, days, count = body.get("maxUses", 1), body.get("expiresInDays"), body.get("count", 1)
        if (isinstance(max_uses, bool) or not isinstance(max_uses, int) or not 0 <= max_uses <= 10_000
                or isinstance(count, bool) or not isinstance(count, int) or not 1 <= count <= MAX_CODES_PER_REQUEST
                or (days is not None and (isinstance(days, bool) or not isinstance(days, int) or not 1 <= days <= 365))):
            return error(400, "Use 0-10000 uses (0 is unlimited), 1-50 codes and an expiry of 1-365 days.")
        expires = timezone.now() + timedelta(days=days) if days else None
        created = [AccessCode.objects.create(
            code=AccessCode.generate_code(), label=label, max_uses=max_uses, expires_at=expires,
            created_by=request.user) for _ in range(count)]
        return JsonResponse({"codes": [_code(c) for c in created]}, status=201)


class AccessCodeDetailView(StaffView):
    def patch(self, request, code_id):
        if denied := self.guard(request, write=True):
            return denied
        body = self.json_body(request)
        if not isinstance(body, dict) or not isinstance(body.get("isActive"), bool):
            return error(400, "Send isActive as true or false.")
        updated = AccessCode.objects.filter(pk=code_id).update(is_active=body["isActive"])
        if not updated:
            return error(404, "That code no longer exists.")
        return JsonResponse({"code": _code(_codes().get(pk=code_id))})


class UsageView(StaffView):
    def get(self, request):
        if denied := self.guard(request):
            return denied
        try:
            days = min(90, max(1, int(request.GET.get("days", 14))))
        except ValueError:
            days = 14
        since = timezone.now() - timedelta(days=days)
        rows = AiUsage.objects.filter(created_at__gte=since)
        sums = {"calls": Count("id"), "errors": Count("id", filter=Q(ok=False)),
                "promptTokens": Sum("prompt_tokens"), "completionTokens": Sum("completion_tokens")}

        def clean(row: dict) -> dict:
            return {k: (v or 0) if k in sums else v for k, v in row.items()}

        by_day = [clean(r) | {"date": r["date"].isoformat()} for r in
                  rows.annotate(date=TruncDate("created_at")).values("date").annotate(**sums).order_by("date")]
        by_user = [clean(r) | {"lastUsed": r["lastUsed"].isoformat()} for r in
                   rows.values("user_id", email=_email()).annotate(lastUsed=Max("created_at"), **sums)
                   .order_by("-calls")[:100]]
        by_kind = [clean(r) for r in rows.values("kind").annotate(**sums).order_by("-calls")]
        recent = [{"at": r.created_at.isoformat(), "kind": r.kind, "workflow": r.workflow,
                   "errorType": r.error_type, "email": r.user.email if r.user else None}
                  for r in rows.filter(ok=False).select_related("user")[:25]]
        totals = clean(rows.aggregate(**sums))
        return JsonResponse({"days": days, "totals": totals, "byDay": by_day, "byUser": by_user,
                             "byKind": by_kind, "recentErrors": recent})


def _email():
    from django.db.models import F
    return F("user__email")


def _user(u, calls: int) -> dict:
    return {"id": str(u.pk), "email": u.email, "isActive": u.is_active, "isStaff": is_staff_account(u),
            "joinedAt": u.date_joined.isoformat(), "lastLogin": u.last_login.isoformat() if u.last_login else None,
            "callsLast7Days": calls}


class UserListView(StaffView):
    def get(self, request):
        if denied := self.guard(request):
            return denied
        week = timezone.now() - timedelta(days=7)
        users = User.objects.annotate(calls=Count("ai_usage", filter=Q(ai_usage__created_at__gte=week))
                                      ).order_by("-date_joined")[:500]
        return JsonResponse({"users": [_user(u, u.calls) for u in users]})


class UserActiveView(StaffView):
    """POST pauses (``active`` false) or restores an account. Pausing ends its sessions."""

    def post(self, request, user_id, active: bool):
        if denied := self.guard(request, write=True):
            return denied
        target = User.objects.filter(pk=user_id).first()
        if not target:
            return error(404, "That account no longer exists.")
        if active is False and (str(target.pk) == str(request.user.pk) or is_staff_account(target)):
            return error(400, "Admin accounts cannot be paused here.")
        if active is False:
            user_services.ban_user(target)
        else:
            target.is_active = True
            target.save(update_fields=["is_active"])
        return JsonResponse({"user": _user(target, 0)})
