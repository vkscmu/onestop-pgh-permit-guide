"""
System prompts for the AI guides and voice agents.

The text lives in the .txt files beside this module so it can be reviewed and
edited as plain prose. This module only assembles the pieces. Every prompt
treats resident input as untrusted data; nothing here verifies eligibility,
approval or City records.
"""

from __future__ import annotations

import json
from functools import cache
from pathlib import Path

from apps.permits import workflows

_DIR = Path(__file__).resolve().parent

PERMIT_NEED_URL = (
    "https://www.pittsburghpa.gov/Business-Development/Permits-Licenses-and-Inspections/"
    "OneStopPGH-Permit-Center/Work-Not-Requiring-a-Permit"
)
PERMIT_NEED_START = "[BEGIN PERMIT-NEED GUIDANCE]"
PERMIT_NEED_END = "[END PERMIT-NEED GUIDANCE]"
DATE_POLICY_START = "[BEGIN COMPLETE-DATE POLICY]"
DATE_POLICY_END = "[END COMPLETE-DATE POLICY]"
EZ_TRADES = ("mechanical", "electrical")


def _text(name: str) -> str:
    return (_DIR / name).read_text(encoding="utf-8")


# Curated from the City's currently linked documents, not from search snippets.
# Publication dates come from document headings, never inferred from filenames.
DOMI_SOURCES: dict = json.loads(_text("domi_sources.json"))

permit_need_context = _text("permit_need.txt")
residential_screening_context = _text("residential_screening.txt")
interview_date_policy = _text("interview_date_policy.txt")
extraction_date_policy = _text("extraction_date_policy.txt")


def _domi_context() -> str:
    register = "\n".join(
        f"{title}: {s['date']}; {s['url']}\n{s['facts']}"
        for title, s in DOMI_SOURCES.items()
        if title != "checkedOn"
    )
    return (
        f"\nCURRENT SOURCE REGISTER, retrieved {DOMI_SOURCES['checkedOn']}. "
        "Cite source title/date and URL when giving a rule.\n"
        f"{register}\n"
        "These excerpts are not exhaustive. Unknown or conflicting rules, exact fees, project "
        "eligibility and exceptions must be explicitly flagged as unconfirmed and referred to "
        "DOMI. Do not infer a document's publication year from its URL.\n"
        "Do not use older process guidance to override these sources. Demo-required fields are "
        "NOT the full City's requirements. Homeowner status does not exempt someone who hires a "
        "contractor from providing contractor details in the official application.\n"
    )


current_domi_context = _domi_context()
permit_context = current_domi_context + permit_need_context + _text("permit_context.txt")
fence_context = permit_need_context + _text("fence_context.txt")
_ez_shared = _text("ez_shared.txt")


def ez_context(trade: str) -> str:
    if trade not in EZ_TRADES:
        raise ValueError("Unsupported EZ trade")
    return permit_need_context + _ez_shared + _text(f"ez_{trade}.txt")


@cache
def permit_triage_context() -> str:
    listing = "\n".join(
        f"- {wid}: {workflows.WORKFLOWS[wid]['title']}. {workflows.WORKFLOWS[wid]['summary']}"
        for wid in workflows.WORKFLOW_IDS
    )
    return (
        _text("permit_triage.txt")
        .replace("{{PERMIT_NEED}}", permit_need_context)
        .replace("{{DOMI_SOURCES}}", current_domi_context)
        .replace("{{RESIDENTIAL_SCREENING}}", residential_screening_context)
        .replace("{{WORKFLOW_LIST}}", listing)
    )


def triage_voice_prompt() -> str:
    return permit_triage_context() + _text("triage_voice.txt")


def _replace_block(prompt: str, start_marker: str, end_marker: str, block: str, label: str) -> str:
    start = prompt.find(start_marker)
    end = prompt.find(end_marker, start) if start >= 0 else -1
    if start >= 0 and end >= start:
        return prompt[:start].rstrip() + "\n\n" + block.strip() + prompt[end + len(end_marker):]
    if start >= 0 or end_marker in prompt:
        raise ValueError(f"Incomplete existing {label}; refusing to overwrite the prompt")
    return prompt.rstrip() + "\n\n" + block.strip()


def with_date_policy(prompt: str) -> str:
    """Insert or refresh the complete-date block in a hosted interviewer prompt."""
    return _replace_block(prompt, DATE_POLICY_START, DATE_POLICY_END, interview_date_policy,
                          "date policy")


def with_permit_need_policy(prompt: str) -> str:
    """Insert or refresh only the permit-need block, preserving everything else."""
    start = prompt.find(PERMIT_NEED_START)
    if start == -1:
        return prompt.rstrip() + "\n\n" + permit_need_context.strip()
    end = prompt.find(PERMIT_NEED_END, start)
    if end == -1:
        raise ValueError("Incomplete permit-need policy; refusing to change the interviewer")
    return prompt[:start] + permit_need_context.strip() + prompt[end + len(PERMIT_NEED_END):]
