from django.urls import path

from apps.permits.views import auth, documents, drafts, intake, staff, voice

app_name = "permits"

urlpatterns = [
    path("healthz", auth.HealthzView.as_view(), name="healthz"),
    path("auth/user", auth.AuthUserView.as_view(), name="auth-user"),
    # Projects and drafts
    path("permit-drafts", drafts.ProjectListView.as_view(), name="projects"),
    path("permit-drafts/<str:draft_id>", drafts.ProjectDetailView.as_view(), name="project"),
    path("permit-draft", drafts.PermitDraftView.as_view(), name="permit-draft"),
    path("workflow-drafts/<str:workflow>", drafts.WorkflowDraftView.as_view(), name="workflow-draft"),
    # Supporting documents
    path("documents", documents.DocumentListView.as_view(), name="documents"),
    path("documents/uploads/<str:token>", documents.LocalUploadView.as_view(), name="local-upload"),
    path("documents/<str:doc_id>", documents.DocumentDetailView.as_view(), name="document"),
    path("documents/<str:doc_id>/complete", documents.DocumentCompleteView.as_view(), name="document-complete"),
    path("documents/<str:doc_id>/download", documents.DocumentDownloadView.as_view(), name="document-download"),
    # Public guidance
    path("intake/location", intake.LocationView.as_view(), name="location"),
    path("intake/check", intake.CheckFieldView.as_view(), name="check"),
    path("intake/help", intake.HelpView.as_view(), name="help"),
    path("intake/fence/help", intake.FenceGuideView.as_view(), name="fence-help"),
    path("intake/ez/<str:trade>/help", intake.EzGuideView.as_view(), name="ez-help"),
    path("intake/workflows/<str:workflow>/help", intake.WorkflowGuideView.as_view(), name="workflow-help"),
    path("intake/permit-need", intake.PermitNeedView.as_view(), name="permit-need"),
    # Signed-in voice pilot
    path("intake/voice/session", voice.PermitVoiceSessionView.as_view(), name="voice-session"),
    path("intake/voice/triage-session", voice.TriageVoiceSessionView.as_view(), name="voice-triage-session"),
    path("intake/voice/extract", voice.VoiceExtractView.as_view(), name="voice-extract"),
    # Staff admin page
    path("staff/access-codes", staff.AccessCodeListView.as_view(), name="staff-codes"),
    path("staff/access-codes/<int:code_id>", staff.AccessCodeDetailView.as_view(), name="staff-code"),
    path("staff/usage", staff.UsageView.as_view(), name="staff-usage"),
    path("staff/users", staff.UserListView.as_view(), name="staff-users"),
    path("staff/users/<str:user_id>/pause", staff.UserActiveView.as_view(), {"active": False}, name="staff-user-pause"),
    path("staff/users/<str:user_id>/restore", staff.UserActiveView.as_view(), {"active": True}, name="staff-user-restore"),
    path("operator/voice-capacity", voice.VoiceCapacityView.as_view(), name="voice-capacity"),
]
