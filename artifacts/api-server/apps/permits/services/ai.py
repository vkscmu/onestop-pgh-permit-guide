"""
OpenAI access. On Replit the built-in AI integration (a proxy with its own key)
is used; anywhere else, set OPENAI_API_KEY. No code change is needed to switch.
"""

from __future__ import annotations

import contextlib
import contextvars
import json
import logging
import os
from functools import cache

from django.conf import settings


log = logging.getLogger("apps.permits")

# Who a model call is for. Views set it with usage_scope(); complete() reads it
# so every call is logged without threading arguments through the services.
_actor: contextvars.ContextVar[tuple[str | None, str, str] | None] = contextvars.ContextVar("ai_actor", default=None)


@contextlib.contextmanager
def usage_scope(user_id: str | None, kind: str, workflow: str = ""):
    token = _actor.set((user_id, kind, workflow))
    try:
        yield
    finally:
        _actor.reset(token)


def _record(response, error_type: str = "") -> None:
    """Log one call. Never raises: logging must not break resident help."""
    actor = _actor.get()
    if actor is None:
        return
    try:
        from apps.permits.models import AiUsage

        usage = getattr(response, "usage", None)
        AiUsage.objects.create(
            user_id=actor[0], kind=actor[1], workflow=actor[2], model=settings.OPENAI_MODEL,
            prompt_tokens=int(getattr(usage, "prompt_tokens", 0) or 0),
            completion_tokens=int(getattr(usage, "completion_tokens", 0) or 0),
            ok=not error_type, error_type=error_type[:80],
        )
    except Exception:
        log.warning("AI usage could not be recorded")


class AIUnavailable(Exception):
    """The model could not produce a usable answer. Never shown verbatim."""


@cache
def client():
    from openai import OpenAI

    base_url = os.environ.get("AI_INTEGRATIONS_OPENAI_BASE_URL")
    key = os.environ.get("AI_INTEGRATIONS_OPENAI_API_KEY")
    if base_url and key:
        return OpenAI(api_key=key, base_url=base_url)
    if os.environ.get("OPENAI_API_KEY"):
        return OpenAI(api_key=os.environ["OPENAI_API_KEY"], base_url=os.environ.get("OPENAI_BASE_URL"))
    raise AIUnavailable("No OpenAI configuration")


def complete(
    messages: list[dict],
    *,
    max_tokens: int,
    timeout: float = 45,
    retries: int = 1,
    json_mode: bool = False,
) -> str:
    """Return the assistant text, or raise AIUnavailable for any failure."""
    try:
        extra = {"response_format": {"type": "json_object"}} if json_mode else {}
        response = client().with_options(timeout=timeout, max_retries=retries).chat.completions.create(
            model=settings.OPENAI_MODEL,
            max_completion_tokens=max_tokens,
            messages=messages,
            **extra,
        )
    except AIUnavailable:
        raise
    except Exception as error:  # SDK errors may include request details; keep them out.
        _record(None, type(error).__name__)
        raise AIUnavailable(type(error).__name__) from None
    content = response.choices[0].message.content if response.choices else None
    if not content:
        _record(response, "EmptyResponse")
        raise AIUnavailable("Empty response")
    _record(response)
    return content


def complete_json(messages: list[dict], **options) -> dict:
    text = complete(messages, json_mode=True, **options)
    try:
        data = json.loads(text)
    except ValueError:
        raise AIUnavailable("Invalid JSON") from None
    if not isinstance(data, dict):
        raise AIUnavailable("Invalid JSON")
    return data
