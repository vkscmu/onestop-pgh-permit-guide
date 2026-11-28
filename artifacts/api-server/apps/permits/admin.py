from django.contrib import admin

from apps.permits.models import PermitDocument, PermitDraft, VoiceEvent


@admin.register(PermitDraft)
class PermitDraftAdmin(admin.ModelAdmin):
    list_display = ("name", "owner", "is_default", "revision", "updated_at")
    list_filter = ("is_default",)
    search_fields = ("name", "owner__email", "id")
    readonly_fields = ("id", "owner", "revision", "updated_at")


@admin.register(PermitDocument)
class PermitDocumentAdmin(admin.ModelAdmin):
    list_display = ("name", "owner", "draft", "workflow", "category", "state", "size", "created_at")
    list_filter = ("state", "workflow", "content_type")
    search_fields = ("name", "owner__email", "id")
    # Storage keys stay out of the admin, matching the API and logs.
    exclude = ("upload_path", "object_path")
    readonly_fields = (
        "id", "owner", "draft", "name", "size", "content_type", "workflow", "state", "created_at",
    )

    def has_add_permission(self, request):
        return False

    # Deleting here would leave the stored file behind; residents delete through the app.
    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(VoiceEvent)
class VoiceEventAdmin(admin.ModelAdmin):
    list_display = ("created_at", "kind", "outcome", "reason")
    list_filter = ("kind", "outcome", "reason")
    date_hierarchy = "created_at"

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False
