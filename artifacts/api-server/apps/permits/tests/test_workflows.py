"""Practice workflow drafts, workflow-aware typed help and the generated definitions."""

from __future__ import annotations

import copy
import json

import pytest

from apps.permits import workflows
from apps.permits.models import PermitDraft
from apps.permits.tests.conftest import messages, race, reply
from apps.permits.workflows import WORKFLOW_IDS, WORKFLOWS, valid_document_type, valid_workflow_draft


def empty_draft():
    return {"step": 0, "answers": {}, "coApplicants": []}


def draft():
    return {**empty_draft(), "answers": {"description": "Fictional test work"}}


def project(owner):
    return PermitDraft.objects.create(owner=owner, name="Synthetic project", snapshot={"untouched": True})


def put(api, project_id, workflow="occupancy-only", revision=0, value=None):
    return api.put(f"/workflow-drafts/{workflow}?draftId={project_id}",
                   {"revision": revision, "draft": value or draft()})


class TestDefinitions:
    """Server-side validation of the definitions generated from lib/permit-workflows."""

    @pytest.mark.parametrize("workflow_id", WORKFLOW_IDS)
    def test_empty_drafts_are_valid_and_policy_is_grounded(self, workflow_id):
        w = WORKFLOWS[workflow_id]
        assert w["id"] == workflow_id
        assert valid_workflow_draft(w, empty_draft())
        policy = workflows.workflow_help_policy(workflow_id)
        assert w["limitation"] in policy and "untrusted data" in policy

    def test_rejects_cross_workflow_fields_choices_negatives_and_excess_steps(self):
        w = WORKFLOWS["standard-mechanical"]
        for answers in [{"spid": "123"}, {"workType": "pretend permit"}, {"value": "-1"},
                        {"scopes": ["Roof Mounted Solar PV Array"]}]:
            assert not valid_workflow_draft(w, {**empty_draft(), "answers": answers})
        assert not valid_workflow_draft(w, {**empty_draft(), "step": 5})
        assert not valid_workflow_draft(w, {**empty_draft(), "step": True})
        assert not valid_workflow_draft(w, {**empty_draft(), "coApplicants": [{"name": "x"}] * 21})

    def test_numbers_follow_form_entry_parsing(self):
        w = WORKFLOWS["standard-mechanical"]
        for value, ok in [("12.5", True), ("", True), ("1e3", True), ("-1", False), ("abc", False),
                          ("Infinity", False)]:
            assert valid_workflow_draft(w, {**empty_draft(), "answers": {"value": value}}) is ok, value

    @pytest.mark.parametrize("workflow_id", WORKFLOW_IDS)
    def test_validates_only_that_workflows_document_categories(self, workflow_id):
        for parent, children in WORKFLOWS[workflow_id]["documentTypes"].items():
            for child in children:
                assert valid_document_type(f"{parent} / {child}", workflow_id)
        assert not valid_document_type("Traffic plan", workflow_id)
        assert not valid_document_type("Other", workflow_id)

    def test_fence_and_right_of_way_document_types(self):
        for group, children in workflows.FENCE_DOCUMENT_GROUPS.items():
            for child in children:
                assert valid_document_type(f"{group} / {child}", "fence")
        site = "Scaled Site Plan (required) / Scaled Site Plan (required)"
        assert not valid_document_type("Scaled Site Plan", "fence")
        assert not valid_document_type("", "fence")
        assert not valid_document_type("Site plan", "fence")
        assert not valid_document_type(site, "right-of-way")
        assert valid_document_type("Site plan", "right-of-way")
        assert not valid_document_type("Invented", "right-of-way")
        assert not valid_document_type("Site plan", "invented-workflow")

    def test_public_inventories_contain_no_captured_identities(self):
        text = json.dumps(workflows._INVENTORIES)
        for marker in ["Vincent", "5000 FORBES", "BDA-2026", "DP-2026", "Dec 2, 2026", "0053"]:
            assert marker not in text


@pytest.mark.django_db
class TestAccountWorkflowDrafts:
    def test_requires_sign_in_write_marker_valid_project_and_workflow(self, owner, anon, as_owner, as_other):
        p = project(owner)
        assert anon.get(f"/workflow-drafts/occupancy-only?draftId={p.id}").status_code == 401
        no_marker = as_owner.call("put", f"/workflow-drafts/occupancy-only?draftId={p.id}",
                                  {"revision": 0, "draft": draft()}, guide=False)
        assert no_marker.status_code == 403
        assert put(as_owner, p.id, "invented").status_code == 400
        assert as_owner.get("/workflow-drafts/occupancy-only?draftId=not-a-uuid").status_code == 400
        assert put(as_other, p.id).status_code == 404
        assert as_other.get(f"/workflow-drafts/occupancy-only?draftId={p.id}").status_code == 404

    def test_saves_independent_workflows_without_modifying_old_answers(self, owner, as_owner):
        p = project(owner)
        assert put(as_owner, p.id).json()["revision"] == 1
        assert put(as_owner, p.id, "standard-electrical").json()["revision"] == 1
        result = as_owner.get(f"/workflow-drafts/occupancy-only?draftId={p.id}")
        assert "no-store" in result["Cache-Control"]
        assert result.json()["draft"] == draft()
        p.refresh_from_db()
        assert p.snapshot == {"untouched": True}
        assert len(p.workflow_snapshots) == 2

    def test_rejects_cross_workflow_input_before_writing(self, owner, as_owner):
        p = project(owner)
        bad = {**draft(), "answers": {"spid": "123"}}
        assert put(as_owner, p.id, "standard-mechanical", value=bad).status_code == 400
        p.refresh_from_db()
        assert p.workflow_snapshots == {} and p.revision == 0

    def test_empty_workflow_for_another_project(self, owner, as_owner):
        p, other = project(owner), project(owner)
        assert put(as_owner, p.id).status_code == 200
        r = as_owner.get(f"/workflow-drafts/occupancy-only?draftId={other.id}")
        assert r.json() == {"revision": 0, "draft": None, "updatedAt": None}
        assert put(as_owner, p.id, revision=0).status_code == 409
        assert put(as_owner, p.id, revision=1, value=empty_draft()).status_code == 200


@pytest.mark.django_db(transaction=True)
class TestConcurrentWorkflowSaves:
    def test_only_one_simultaneous_write_at_the_same_revision(self, owner, as_owner):
        p = project(owner)
        results = race(lambda: put(as_owner, p.id), lambda: put(as_owner, p.id))
        assert sorted(r.status_code for r in results) == [200, 409]

    def test_different_workflows_saved_concurrently_are_both_kept(self, owner, as_owner):
        p = project(owner)
        results = race(lambda: put(as_owner, p.id), lambda: put(as_owner, p.id, "standard-mechanical"))
        assert [r.status_code for r in results] == [200, 200]
        p.refresh_from_db()
        assert set(p.workflow_snapshots) == {"occupancy-only", "standard-mechanical"}


@pytest.mark.django_db
class TestWorkflowTypedHelp:
    @pytest.mark.parametrize("workflow_id", WORKFLOW_IDS)
    def test_uses_only_the_selected_reference(self, anon, create, workflow_id):
        create.return_value = reply("Practice guidance only.")
        r = anon.post(f"/intake/workflows/{workflow_id}/help",
                      {"message": "Explain this field", "draft": empty_draft(), "field": "Structure Type"},
                      guide=False)
        assert r.status_code == 200
        assert r["Cache-Control"] == "no-store"
        sent = messages(create)
        assert WORKFLOWS[workflow_id]["limitation"] in sent[0]["content"]
        assert json.loads(sent[1]["content"])["untrustedResidentData"]["field"] == "Structure Type"

    def test_returns_explicit_retryable_failure(self, anon, create):
        create.side_effect = RuntimeError("Synthetic provider outage")
        r = anon.post("/intake/workflows/occupancy-only/help", {"message": "Help", "draft": empty_draft()},
                      guide=False)
        assert r.status_code == 503
        assert "unchanged" in r.json()["error"]

    def test_rejects_unsupported_identifiers_and_foreign_fields(self, anon, create):
        bad = copy.deepcopy(draft())
        bad["answers"] = {"spid": "123"}
        assert anon.post("/intake/workflows/standard-mechanical/help", {"message": "Help", "draft": bad},
                         guide=False).status_code == 400
        assert anon.post("/intake/workflows/invented/help", {"message": "Help", "draft": empty_draft()},
                         guide=False).status_code == 400
        create.assert_not_called()
