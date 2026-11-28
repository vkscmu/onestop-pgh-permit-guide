"""
OpenAI access. On Replit the built-in AI integration (a proxy with its own key)
is used; anywhere else, set OPENAI_API_KEY. No code change is needed to switch.
"""

from __future__ import annotations

import json
import os
from functools import cache

from django.conf import settings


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
        raise AIUnavailable(type(error).__name__) from None
    content = response.choices[0].message.content if response.choices else None
    if not content:
        raise AIUnavailable("Empty response")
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
