"""
Explicit maintenance for the hosted ElevenLabs agents. Never run at startup
or on publish.

    python manage.py sync_voice_agents dates        # complete-date policy on the permit interviewer
    python manage.py sync_voice_agents permit-need  # permit-need guidance on the permit interviewer
    python manage.py sync_voice_agents triage       # screening prompt on the triage agent
    python manage.py sync_voice_agents create-triage
    python manage.py sync_voice_agents dates --check  # read-only; fails if the hosted text differs

Each update reads the agent, changes only its prompt text, then reads it again
and fails if any other conversation or privacy/platform setting changed.
"""

from __future__ import annotations

import copy
from urllib.parse import quote

from django.core.management.base import BaseCommand, CommandError

from apps.permits import prompts
from apps.permits.services import elevenlabs

JOBS = {
    "dates": (elevenlabs.PERMIT_AGENT_ID, prompts.with_date_policy,
              "Ask for and confirm complete start and end dates"),
    "permit-need": (elevenlabs.PERMIT_AGENT_ID, prompts.with_permit_need_policy,
                    "Screen for possible permit exemptions using official PLI guidance"),
    "triage": (elevenlabs.PERMIT_TRIAGE_AGENT_ID, lambda _current: prompts.triage_voice_prompt(),
               "Update source-grounded permit screening and simulator guidance"),
}


def agent_path(agent_id: str) -> str:
    return f"/v1/convai/agents/{quote(agent_id, safe='')}"


def call(method: str, path: str, body: dict | None = None) -> dict:
    response = elevenlabs.api_request(method, path, body, timeout=30)
    if not response.is_success:
        raise CommandError(f"ElevenLabs {method} {path} failed ({response.status_code})")
    return response.json()


def with_prompt(config: dict, prompt: str) -> dict:
    updated = copy.deepcopy(config)
    updated["agent"]["prompt"]["prompt"] = prompt
    return updated


class Command(BaseCommand):
    help = "Update hosted voice agent prompts, verifying that no other setting changes."

    def add_arguments(self, parser):
        parser.add_argument("job", choices=[*JOBS, "create-triage"])
        parser.add_argument("--check", action="store_true",
                            help="Only read the agent; exit non-zero if its prompt is not current.")

    def handle(self, *args, job: str, check: bool = False, **options):
        if job == "create-triage":
            return self.create_triage()
        agent_id, transform, description = JOBS[job]
        if not agent_id:
            raise CommandError("That agent is not configured.")
        path = agent_path(agent_id)
        before = call("GET", path)
        current = before["conversation_config"]["agent"]["prompt"]["prompt"]
        try:
            prompt = transform(current)
        except ValueError as exc:
            raise CommandError(str(exc)) from exc
        if prompt == current:
            self.stdout.write("The agent already has the current text; nothing changed.")
            return
        if check:
            raise CommandError("The hosted agent text differs from the code. Sync it explicitly, then rerun.")
        config = with_prompt(before["conversation_config"], prompt)
        call("PATCH", path, {"conversation_config": config, "version_description": description})
        after = call("GET", path)
        if after["conversation_config"] != config:
            raise CommandError("Unexpected change to conversation settings. Review the agent in ElevenLabs.")
        if after.get("platform_settings") != before.get("platform_settings"):
            raise CommandError("Unexpected change to privacy or platform settings. Review the agent in ElevenLabs.")
        self.stdout.write(self.style.SUCCESS("Updated the prompt; other settings verified unchanged."))

    def create_triage(self):
        if elevenlabs.PERMIT_TRIAGE_AGENT_ID:
            raise CommandError("A triage agent is already configured; use `sync_voice_agents triage`.")
        source = call("GET", agent_path(elevenlabs.PERMIT_AGENT_ID))
        config = copy.deepcopy(source["conversation_config"])
        agent = config["agent"]
        agent["first_message"] = ("Hi, I can help you check what permit or review your project might need. "
                                  "What work are you planning to do?")
        agent["dynamic_variables"] = {
            "dynamic_variable_placeholders": {"triage_context": "No previous project conversation."}}
        agent["prompt"].update({
            "prompt": prompts.triage_voice_prompt(), "tools": [], "tool_ids": [], "mcp_server_ids": [],
            "native_mcp_server_ids": [], "knowledge_base": [],
            "rag": {**(agent["prompt"].get("rag") or {}), "enabled": False},
        })
        created = call("POST", "/v1/convai/agents/create", {
            "name": "OneStopPGH - Do I need a permit", "conversation_config": config,
            "platform_settings": source.get("platform_settings"), "tags": ["onestoppgh", "permit-screening"],
        })
        verified = call("GET", agent_path(created["agent_id"]))
        if verified["conversation_config"] != config:
            raise CommandError("Unexpected screening conversation settings.")
        if verified.get("platform_settings") != source.get("platform_settings"):
            raise CommandError("Voice privacy/limits did not match the existing pilot.")
        self.stdout.write(self.style.SUCCESS(
            f"Created {created['agent_id']}. Set PERMIT_TRIAGE_AGENT_ID in services/elevenlabs.py."))
