from django.conf import settings
from django.contrib import admin
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularRedocView

admin.site.site_header = f"{settings.PROJECT_NAME} admin"
admin.site.site_title = settings.PROJECT_NAME
admin.site.index_title = "Administration"

# Every route is under /api/ so the whole backend shares one path prefix with
# the frontend (Replit path routing, or one reverse-proxy rule elsewhere).
urlpatterns = [
    path(settings.ADMIN_URL, admin.site.urls),
    # allauth headless JSON API: /api/_allauth/browser/v1/...
    path("api/_allauth/", include("allauth.headless.urls")),
    # Under HEADLESS_ONLY this contributes only the OAuth provider routes.
    # Google's redirect URI is /api/accounts/google/login/callback/ and must be
    # registered verbatim in the Google Cloud console.
    path("api/accounts/", include("allauth.urls")),
    path("api/", include("apps.core.urls")),
    path("api/", include("apps.users.urls")),
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path("api/docs/", SpectacularRedocView.as_view(url_name="schema"), name="docs"),
    path("api/", include("apps.permits.urls")),
]
