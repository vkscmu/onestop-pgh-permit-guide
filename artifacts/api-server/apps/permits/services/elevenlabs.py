"""
ElevenLabs signed conversation URLs.

On Replit the workspace's ElevenLabs connection is used through Replit's
connector proxy (no key is stored here). Elsewhere, set ELEVENLABS_API_KEY.
Agent ids are not credentials; signed URLs are never logged or stored.
"""

from __future__ import annotations

import os
import subprocess
from urllib.parse import quote

import httpx

# Dedicated authenticated agents. The triage agent never sends people through
# a right-of-way application.
PERMIT_AGENT_ID = "agent_8201m8092jcee49at696t871x076"
PERMIT_TRIAGE_AGENT_ID: str | None = "agent_4701m8gbcxg5f36tjmv094m08hr8"

DEFAULT_CONNECTORS_HOST = "connectors.replit.com"
DEPLOYMENT_IDENTITY_ENDPOINT = "http://127.0.0.1:1105/getIdentityToken"


class ProviderError(Exception):
    def __init__(self, message: str, status: int | None = None):
        super().__init__(message)
        self.status = status


def _with_scheme(host: str) -> str:
    return host if host.startswith(("http://", "https://")) else f"https://{host}"


def _audience() -> str:
    return _with_scheme(os.environ.get("REPLIT_CONNECTORS_AUDIENCE") or DEFAULT_CONNECTORS_HOST)


def _cli_token() -> str:
    result = subprocess.run(
        [os.environ.get("REPLIT_CLI") or "replit", "identity", "create", "--audience", _audience()],
        capture_output=True, text=True, timeout=5, check=True,
    )
    token = result.stdout.strip()
    if not token:
        raise ProviderError("Empty identity token")
    return token


def _is_deployment() -> bool:
    if os.environ.get("REPLIT_CONRUN"):
        return False
    return any(os.environ.get(n) for n in
               ("REPLIT_DEPLOYMENT_ID", "REPLIT_DEPLOYMENT_ENVIRONMENT", "WEB_REPL_RENEWAL"))


def _replit_auth_headers() -> dict[str, str]:
    """Same identity resolution as Replit's connectors SDK."""
    if _is_deployment():
        try:
            return {"X-Replit-Token": f"depl {_cli_token()}"}
        except Exception:
            pass
        response = httpx.post(DEPLOYMENT_IDENTITY_ENDPOINT, json={"audience": _audience()}, timeout=5)
        token = response.json().get("identityToken", "").strip() if response.is_success else ""
        if not token:
            raise ProviderError("Deployment identity unavailable")
        return {"X-Replit-Token": f"depl {token}"}
    try:
        return {"Replit-Authentication": f"Bearer {_cli_token()}"}
    except Exception:
        pass
    if os.environ.get("REPL_IDENTITY"):
        return {"X-Replit-Token": f"repl {os.environ['REPL_IDENTITY']}"}
    raise ProviderError("Replit identity unavailable")


def using_replit_connector() -> bool:
    return not os.environ.get("ELEVENLABS_API_KEY") and bool(
        os.environ.get("REPLIT_CONNECTORS_HOSTNAME") or os.environ.get("REPL_IDENTITY")
    )


def api_request(method: str, path: str, body: dict | None = None, timeout: float = 15) -> httpx.Response:
    """Call the ElevenLabs API with ELEVENLABS_API_KEY or the Replit connector."""
    if os.environ.get("ELEVENLABS_API_KEY"):
        return httpx.request(
            method, f"https://api.elevenlabs.io{path}", json=body, timeout=timeout,
            headers={"xi-api-key": os.environ["ELEVENLABS_API_KEY"], "Accept": "application/json"},
        )
    if not using_replit_connector():
        raise ProviderError("ElevenLabs is not configured")
    base = _with_scheme(os.environ.get("REPLIT_CONNECTORS_HOSTNAME") or DEFAULT_CONNECTORS_HOST)

    def call():
        return httpx.request(method, f"{base}/api/v2/proxy{path}", json=body, timeout=timeout, headers={
            **_replit_auth_headers(), "Accept": "application/json", "Connector-Name": "elevenlabs",
        })

    response = call()
    # Identity tokens are short-lived; retry once with a fresh one.
    return call() if response.status_code == 401 else response


def signed_conversation_url(agent_id: str, timeout: float = 15) -> str:
    path = f"/v1/convai/conversation/get-signed-url?agent_id={quote(agent_id, safe='')}"
    try:
        response = api_request("GET", path, timeout=timeout)
    except httpx.TimeoutException as error:
        raise ProviderError("Timeout") from error
    except httpx.HTTPError:
        raise ProviderError("Connection failed") from None
    if not response.is_success:
        raise ProviderError("Session authorization failed", response.status_code)
    try:
        signed = response.json().get("signed_url")
    except ValueError:
        signed = None
    if not isinstance(signed, str) or not signed.startswith("wss://"):
        raise ProviderError("Missing signed URL")
    return signed
