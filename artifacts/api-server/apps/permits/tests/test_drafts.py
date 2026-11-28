"""Signed-in projects and the right-of-way draft: privacy, revisions and races."""

from __future__ import annotations

import pytest

from apps.permits.models import PermitDocument, PermitDraft
from apps.permits.tests.conftest import race

SNAPSHOT = {"draft": {"contactName": "Fictional Draft Resident", "email": "", "phone": ""},
            "stepId": "project", "ack": False, "doneAt": None, "location": None}


def save(api, revision, snapshot=SNAPSHOT, draft_id=None):
    query = f"?draftId={draft_id}" if draft_id else ""
    return api.put(f"/permit-draft{query}", {"revision": revision, "snapshot": snapshot})


def named(name):
    return {"draft": {"contactName": name}, "stepId": "contact", "ack": False, "doneAt": None, "location": None}


@pytest.mark.django_db
class TestPermitDraft:
    def test_saves_partial_drafts_privately_and_persists_clearing(self, anon, as_owner, as_other):
        assert anon.get("/permit-draft").status_code == 401
        assert as_owner.call("put", "/permit-draft", {"revision": 0, "snapshot": SNAPSHOT},
                             guide=False).status_code == 403
        empty = as_owner.get("/permit-draft")
        assert empty.json() == {"revision": 0, "snapshot": None, "updatedAt": None}
        assert empty["Cache-Control"] == "private, no-store"
        saved = save(as_owner, 0)
        assert saved.status_code == 200 and saved.json()["revision"] == 1
        assert as_owner.get("/permit-draft").json()["snapshot"] == SNAPSHOT
        assert as_other.get("/permit-draft").json()["snapshot"] is None
        assert save(as_other, 1).status_code == 409
        invalid = save(as_owner, 1, {**SNAPSHOT, "draft": {"phone": 123}})
        assert invalid.status_code == 400
        cleared = {**SNAPSHOT, "draft": {"contactName": "", "email": "", "phone": ""}}
        assert save(as_owner, 1, cleared).status_code == 200
        assert as_owner.get("/permit-draft").json()["snapshot"]["draft"]["contactName"] == ""

    def test_oversized_draft_is_refused(self, as_owner):
        big = {**SNAPSHOT, "draft": {"description": "x" * 20_001}}
        assert save(as_owner, 0, big).status_code == 400


@pytest.mark.django_db(transaction=True)
def test_simultaneous_saves_at_one_revision(as_owner):
    assert save(as_owner, 0).status_code == 200
    results = race(lambda: save(as_owner, 1), lambda: save(as_owner, 1))
    assert sorted(r.status_code for r in results) == [200, 409]


@pytest.mark.django_db(transaction=True)
def test_simultaneous_first_visits_create_one_default_project(owner, as_owner):
    results = race(*[lambda: as_owner.get("/permit-drafts") for _ in range(4)])
    assert [r.status_code for r in results] == [200] * 4
    assert PermitDraft.objects.filter(owner=owner, is_default=True).count() == 1


@pytest.mark.django_db
def test_named_projects_keep_answers_revisions_and_files_separate(owner, anon, as_owner, as_other):
    assert anon.get("/permit-drafts").status_code == 401
    assert as_owner.call("post", "/permit-drafts", {"name": "x"}, guide=False).status_code == 403
    original = as_owner.get("/permit-drafts").json()[0]
    assert original["name"] == "My first project" and original["isDefault"] is True
    first = as_owner.post("/permit-drafts", {"name": "  Sidewalk project  "})
    assert first.status_code == 201 and first.json()["name"] == "Sidewalk project"
    first = first.json()
    second = as_owner.post("/permit-drafts", {"name": "Driveway project"})
    assert second.status_code == 201
    second = second.json()
    assert as_owner.post("/permit-drafts", {"name": "   "}).status_code == 400
    assert as_owner.post("/permit-drafts", {"name": "x" * 101}).status_code == 400
    names = [p["name"] for p in as_owner.get("/permit-drafts").json()]
    assert names == sorted(names)

    assert save(as_owner, 0, named("Fictional A"), first["id"]).status_code == 200
    assert save(as_owner, 0, named("Fictional B"), second["id"]).status_code == 200
    assert as_owner.get(f"/permit-draft?draftId={first['id']}").json()["snapshot"]["draft"]["contactName"] == "Fictional A"
    assert as_owner.get(f"/permit-draft?draftId={second['id']}").json()["snapshot"]["draft"]["contactName"] == "Fictional B"
    assert as_owner.get("/permit-draft").json()["snapshot"] is None
    assert as_other.get(f"/permit-draft?draftId={first['id']}").status_code == 404
    assert save(as_other, 1, named("Foreign"), first["id"]).status_code == 404
    assert as_owner.get("/permit-draft?draftId=invalid").status_code == 400

    def rename(api, revision):
        return api.patch(f"/permit-drafts/{first['id']}", {"name": "Renamed sidewalk", "revision": revision})

    assert rename(as_other, 1).status_code == 404
    assert rename(as_owner, 0).status_code == 409
    renamed = rename(as_owner, 1).json()
    assert renamed["id"] == first["id"] and renamed["name"] == "Renamed sidewalk" and renamed["revision"] == 2
    # A rename increments the same revision; a stale form must not overwrite it.
    assert save(as_owner, 1, named("stale"), first["id"]).status_code == 409

    for project_id, label in [(original["id"], "legacy"), (first["id"], "A"), (second["id"], "B")]:
        PermitDocument.objects.create(owner=owner, draft_id=project_id, name=f"{label}.pdf", size=20,
                                      content_type="application/pdf", category="Site plan", state="ready",
                                      upload_path="isolated-fixture")
    listed = lambda query="": [d["name"] for d in as_owner.get(f"/documents{query}").json()]  # noqa: E731
    assert listed(f"?draftId={first['id']}") == ["A.pdf"]
    assert listed(f"?draftId={second['id']}") == ["B.pdf"]
    assert listed() == ["legacy.pdf"]
    assert as_other.get(f"/documents?draftId={first['id']}").status_code == 404

    doc = PermitDocument.objects.get(draft_id=first["id"])
    assert as_other.patch(f"/documents/{doc.id}", {"category": "Site plan", "comments": ""}).status_code == 404
    assert as_other.delete(f"/documents/{doc.id}").status_code == 404
    assert as_other.post(f"/documents/{doc.id}/complete").status_code == 404
    assert as_other.get(f"/documents/{doc.id}/download").status_code == 404
    assert as_other.post("/documents", {"draftId": first["id"], "name": "foreign.pdf", "size": 10,
                                        "contentType": "application/pdf", "category": "Site plan"}).status_code == 404
    assert all(p["id"] != first["id"] for p in as_other.get("/permit-drafts").json())
