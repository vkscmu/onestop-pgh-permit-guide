"""
Shared fixtures for the permit API tests.

Only the model boundary is mocked (the OpenAI client); every view, schema and
database rule runs for real. Identities are real Django users signed in with
``force_login``, and documents use the local storage backend in a temporary
folder, so no cloud bucket, City service or AI credit is touched.
"""

from __future__ import annotations

import json
import threading
from concurrent.futures import ThreadPoolExecutor
from types import SimpleNamespace
from unittest.mock import MagicMock

import pytest
from django.contrib.auth import get_user_model
from django.db import connection
from django.test import Client

from apps.permits.services import ai
from apps.permits.views.base import intake_limiter

GUIDE = {"HTTP_X_REQUESTED_WITH": "permit-guide"}


def reply(content: str | dict | None) -> SimpleNamespace:
    """A chat-completions response carrying ``content``."""
    text = json.dumps(content) if isinstance(content, dict) else content
    return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content=text))])


@pytest.fixture
def create(monkeypatch):
    """The mocked ``chat.completions.create``; inspect ``create.call_args_list``."""
    mock = MagicMock(name="create")
    fake = SimpleNamespace(chat=SimpleNamespace(completions=SimpleNamespace(create=mock)))
    fake.with_options = lambda **_: fake
    monkeypatch.setattr(ai, "client", lambda: fake)
    return mock


def messages(create, call: int = 0) -> list[dict]:
    return create.call_args_list[call].kwargs["messages"]


@pytest.fixture(autouse=True)
def ai_help_open(settings):
    """Most intake tests exercise the guides as a guest; test_ai_gate.py turns the gate on."""
    settings.AI_HELP_REQUIRES_LOGIN = False


@pytest.fixture(autouse=True)
def fresh_limiter():
    intake_limiter.active, intake_limiter.window_count = 0, 0


@pytest.fixture(autouse=True)
def local_documents(settings, tmp_path):
    settings.DOCUMENT_STORAGE = "local"
    settings.DOCUMENT_STORAGE_DIR = str(tmp_path / "documents")


class Api:
    """A test client that talks JSON and can send the permit-guide write marker."""

    def __init__(self, user=None, **client_options):
        self.client = Client(**client_options)
        self.user = user
        if user is not None:
            self.client.force_login(user)

    def call(self, method: str, path: str, body=None, guide: bool = True, **extra):
        headers = dict(GUIDE) if guide else {}
        headers.update(extra)
        data = json.dumps(body) if body is not None and not isinstance(body, str | bytes) else body
        kwargs = {"content_type": "application/json"} if data is not None else {}
        return getattr(self.client, method)(f"/api{path}", data=data, **kwargs, **headers)

    def get(self, path, **extra):
        return self.call("get", path, guide=False, **extra)

    def post(self, path, body=None, **extra):
        return self.call("post", path, body, **extra)

    def put(self, path, body=None, **extra):
        return self.call("put", path, body, **extra)

    def patch(self, path, body=None, **extra):
        return self.call("patch", path, body, **extra)

    def delete(self, path, **extra):
        return self.call("delete", path, **extra)


def race(*calls):
    """
    Run calls at the same moment, each on its own thread and database
    connection, and return their results in order. Needs
    ``django_db(transaction=True)`` so the threads see committed fixtures.
    """
    barrier = threading.Barrier(len(calls))

    def run(call):
        try:
            barrier.wait()
            return call()
        finally:
            connection.close()

    with ThreadPoolExecutor(len(calls)) as pool:
        return [f.result() for f in [pool.submit(run, c) for c in calls]]


@pytest.fixture
def make_user(db):
    counter = iter(range(1000))

    def make(label: str = "resident"):
        return get_user_model().objects.create_user(
            email=f"{label}-{next(counter)}@example.test", password="fictional-password-123",
        )

    return make


@pytest.fixture
def owner(make_user):
    return make_user("owner")


@pytest.fixture
def other(make_user):
    return make_user("other")


@pytest.fixture
def anon():
    return Api()


@pytest.fixture
def as_owner(owner):
    return Api(owner)


@pytest.fixture
def as_other(other):
    return Api(other)
