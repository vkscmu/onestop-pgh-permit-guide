"""
Model access, provider-agnostic.

Every provider is reached through the OpenAI-compatible chat API that OpenAI,
Anthropic (Claude), Google (Gemini), OpenRouter and most local servers offer, so
one client serves them all. Choose with AI_PROVIDER (see PROVIDERS below):

  openai (default) | anthropic | gemini | openrouter | custom

Each has its own key variable (OPENAI_API_KEY, ANTHROPIC_API_KEY, GEMINI_API_KEY,
OPENROUTER_API_KEY, AI_API_KEY) and a default model; AI_MODEL overrides the
model and AI_BASE_URL overrides the endpoint. On Replit the built-in OpenAI
integration is used automatically when AI_PROVIDER is openai and no key is set.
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
            user_id=actor[0], kind=actor[1], workflow=actor[2], model=model_name()[:80],
            prompt_tokens=int(getattr(usage, "prompt_tokens", 0) or 0),
            completion_tokens=int(getattr(usage, "completion_tokens", 0) or 0),
            ok=not error_type, error_type=error_type[:80],
        )
    except Exception:
        log.warning("AI usage could not be recorded")


class AIUnavailable(Exception):
    """The model could not produce a usable answer. Never shown verbatim."""


# provider -> (key variables tried in order, default base URL, default model)
PROVIDERS: dict[str, tuple[tuple[str, ...], str | None, str]] = {
    "openai": (("OPENAI_API_KEY",), None, "gpt-5-mini"),
    "anthropic": (("ANTHROPIC_API_KEY",), "https://api.anthropic.com/v1/", "claude-sonnet-4-5"),
    "gemini": (("GEMINI_API_KEY", "GOOGLE_API_KEY"),
               "https://generativelanguage.googleapis.com/v1beta/openai/", "gemini-2.5-flash"),
    "openrouter": (("OPENROUTER_API_KEY",), "https://openrouter.ai/api/v1", "openai/gpt-5-mini"),
    "custom": (("AI_API_KEY",), None, ""),
}


def provider() -> str:
    name = (getattr(settings, "AI_PROVIDER", "openai") or "openai").strip().lower()
    if name not in PROVIDERS:
        raise AIUnavailable(f"Unknown AI_PROVIDER {name!r}")
    return name


def model_name() -> str:
    """The model in use: AI_MODEL, else OPENAI_MODEL (legacy), else the provider default."""
    explicit = getattr(settings, "AI_MODEL", "") or ""
    if explicit:
        return explicit
    name = (getattr(settings, "AI_PROVIDER", "openai") or "openai").strip().lower()
    if name == "openai" and getattr(settings, "OPENAI_MODEL", ""):
        return settings.OPENAI_MODEL
    return PROVIDERS.get(name, PROVIDERS["openai"])[2]


@cache
def client():
    from openai import OpenAI

    name = provider()
    keys, default_url, _ = PROVIDERS[name]
    base_url = os.environ.get("AI_BASE_URL") or default_url
    if name == "openai":
        proxy_url = os.environ.get("AI_INTEGRATIONS_OPENAI_BASE_URL")
        proxy_key = os.environ.get("AI_INTEGRATIONS_OPENAI_API_KEY")
        if proxy_url and proxy_key and not os.environ.get("OPENAI_API_KEY"):
            return OpenAI(api_key=proxy_key, base_url=proxy_url)
        base_url = os.environ.get("AI_BASE_URL") or os.environ.get("OPENAI_BASE_URL") or None
    key = next((os.environ[k] for k in keys if os.environ.get(k)), "")
    if not key and name == "custom" and base_url:
        key = "not-needed"  # local servers often need no key
    if not key or (name == "custom" and not base_url):
        raise AIUnavailable(f"No configuration for AI_PROVIDER={name}")
    return OpenAI(api_key=key, base_url=base_url)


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
        # OpenAI's newer models require max_completion_tokens; other providers' compatibility
        # layers document max_tokens.
        limit = {"max_completion_tokens": max_tokens} if provider() == "openai" else {"max_tokens": max_tokens}
        response = client().with_options(timeout=timeout, max_retries=retries).chat.completions.create(
            model=model_name(),
            messages=messages,
            **limit,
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


def _strip_fences(text: str) -> str:
    """Some providers ignore json_mode and wrap the object in a Markdown code fence."""
    text = text.strip()
    if text.startswith("```"):
        text = text.split("\n", 1)[1] if "\n" in text else ""
        text = text.rsplit("```", 1)[0]
    return text.strip()


def complete_json(messages: list[dict], **options) -> dict:
    text = complete(messages, json_mode=True, **options)
    try:
        data = json.loads(_strip_fences(text))
    except ValueError:
        raise AIUnavailable("Invalid JSON") from None
    if not isinstance(data, dict):
        raise AIUnavailable("Invalid JSON")
    return data
