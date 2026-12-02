"""
Single, environment-driven settings module.

There is deliberately no base/dev/prod split. Everything is read from the
environment, and every external service degrades to a zero-dependency local
default when its URL is unset:

    DATABASE_URL unset -> SQLite file
    REDIS_URL    unset -> in-memory channel layer + eager Celery

DEBUG has no default: it must come from `.env` (copy `.env.example`) or the
environment, so a deploy that forgets to configure anything fails at startup
instead of silently running in debug mode. The one exception is `pytest`,
which defaults to DEBUG=True so the test suite runs on a bare clone. See
docs/CONFIGURATION.md for the full variable reference.
"""

import sys
from pathlib import Path

import environ
from django.core.exceptions import ImproperlyConfigured

BASE_DIR = Path(__file__).resolve().parent.parent

env = environ.Env()
environ.Env.read_env(BASE_DIR / ".env")


def _read_repo_env(path: Path) -> None:
    """Load the monorepo's root .env (local development; Replit has none).

    Real environment variables and this app's own .env win. Blank entries such
    as `OPENAI_API_KEY=` mean "use the default", so they are skipped rather
    than set to an empty string.
    """
    if not path.is_file():
        return
    import os

    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.removeprefix("export ").partition("=")
        key, value = key.strip(), value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in "'\"":
            value = value[1:-1]
        if key and value:
            os.environ.setdefault(key, value)


_read_repo_env(BASE_DIR.parent.parent / ".env")

# --------------------------------------------------------------------------
# Project identity
#
# The Python package stays `config` forever. Everything user-visible is driven
# by these, so cloning this template means editing .env, not renaming modules.
# --------------------------------------------------------------------------
PROJECT_NAME = env("PROJECT_NAME", default="OneStopPGH Permit Guide")
PROJECT_SLUG = env("PROJECT_SLUG", default="permitguide")
PROJECT_DESCRIPTION = env(
    "PROJECT_DESCRIPTION", default="Practice permit guide API. Not an official City system."
)

# --------------------------------------------------------------------------
# Core
# --------------------------------------------------------------------------
try:
    DEBUG = env.bool("DEBUG", default=True if "pytest" in sys.modules else env.NOTSET)
except ImproperlyConfigured:
    raise ImproperlyConfigured(
        "DEBUG must be set explicitly -- there is no default. Copy "
        ".env.example to .env (DEBUG=True there), or set DEBUG=False plus "
        "SECRET_KEY, ALLOWED_HOSTS, FRONTEND_URL and COOKIE_DOMAIN in "
        "production. See docs/CONFIGURATION.md."
    ) from None
# On Replit the existing SESSION_SECRET secret doubles as the signing key.
SECRET_KEY = env("SECRET_KEY", default="") or env("SESSION_SECRET", default="") or (
    "dev-insecure-key-change-me" if DEBUG else ""
)
if not DEBUG and not SECRET_KEY:
    raise ImproperlyConfigured(
        "SECRET_KEY must be set when DEBUG is off. Generate one with:\n"
        '  python -c "import secrets; print(secrets.token_urlsafe(64))"'
    )
ALLOWED_HOSTS = env.list("ALLOWED_HOSTS", default=["localhost", "127.0.0.1", "[::1]"])

# On Replit the frontend and this API share one origin (path-based routing), so
# the Replit domains are both this API's hosts and the trusted frontend origin.
# Nothing here is Replit-specific when those variables are absent.
REPLIT_HOSTS = [
    h.strip()
    for h in (env("REPLIT_DOMAINS", default="").split(",") + [env("REPLIT_DEV_DOMAIN", default="")])
    if h.strip()
]
ALLOWED_HOSTS += [h for h in REPLIT_HOSTS if h not in ALLOWED_HOSTS]

# `pnpm dev` runs Django on 127.0.0.1 behind the Next.js /api forwarding, which
# sends the browser's host as X-Forwarded-Host. Trusting it makes absolute URLs
# (Google's OAuth redirect_uri, allauth links) use http://localhost:3000, where
# the session cookie lives. Only the local runner turns this on; leave it off
# wherever clients can reach Django directly.
USE_X_FORWARDED_HOST = env.bool("USE_X_FORWARDED_HOST", default=False)

ROOT_URLCONF = "config.urls"
# Move the admin off the default path in production by setting ADMIN_URL.
# Every route lives under /api/ so one path prefix serves the whole backend.
ADMIN_URL = env("ADMIN_URL", default="api/admin/")
WSGI_APPLICATION = "config.wsgi.application"
ASGI_APPLICATION = "config.asgi.application"
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"
AUTH_USER_MODEL = "users.User"

INSTALLED_APPS = [
    "daphne",
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    # Third party
    "rest_framework",
    "corsheaders",
    "drf_spectacular",
    "channels",
    "django_celery_beat",
    "allauth",
    "allauth.account",
    "allauth.socialaccount",
    "allauth.socialaccount.providers.google",
    "allauth.usersessions",
    "allauth.headless",
    # Local
    "apps.core",
    "apps.users",
    "apps.realtime",
    "apps.permits",
]

MIDDLEWARE = [
    "corsheaders.middleware.CorsMiddleware",
    "django.middleware.security.SecurityMiddleware",
    "whitenoise.middleware.WhiteNoiseMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
    "allauth.account.middleware.AccountMiddleware",
    "allauth.usersessions.middleware.UserSessionsMiddleware",
]

# "No sign-in" demo branch: every visitor without a session is signed in as one
# shared demo account, so nobody needs an account or an access code. This branch
# turns it on by default. Outside DEBUG the demo account is NOT staff, so the
# admin pages stay closed. Set LOCAL_DEMO_MODE=False to turn it off.
LOCAL_DEMO_MODE = env.bool("LOCAL_DEMO_MODE", default="pytest" not in sys.modules)
if LOCAL_DEMO_MODE:
    MIDDLEWARE.append("apps.users.demo.LocalDemoLoginMiddleware")

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [BASE_DIR / "templates"],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

# --------------------------------------------------------------------------
# Database: SQLite unless DATABASE_URL points somewhere else.
# --------------------------------------------------------------------------
DATABASES = {
    "default": env.db_url(
        "DATABASE_URL",
        default=f"sqlite:///{BASE_DIR / 'db.sqlite3'}",
    )
}
if not DATABASES["default"]["ENGINE"].endswith("sqlite3"):
    DATABASES["default"]["CONN_MAX_AGE"] = env.int("DB_CONN_MAX_AGE", default=60)
    # Supabase's transaction pooler (port 6543) cannot hold server-side cursors or
    # long-lived connections: set DB_TRANSACTION_POOLER=True with it. The session
    # pooler / direct connection (port 5432) does not need this.
    if env.bool("DB_TRANSACTION_POOLER", default=False):
        DATABASES["default"]["DISABLE_SERVER_SIDE_CURSORS"] = True
        DATABASES["default"]["CONN_MAX_AGE"] = 0

# --------------------------------------------------------------------------
# Redis-backed services. All optional in development.
# --------------------------------------------------------------------------
REDIS_URL = env("REDIS_URL", default="")

if REDIS_URL:
    CACHES = {
        "default": {
            "BACKEND": "django.core.cache.backends.redis.RedisCache",
            "LOCATION": REDIS_URL,
        }
    }
    CHANNEL_LAYERS = {
        "default": {
            "BACKEND": "channels_redis.core.RedisChannelLayer",
            "CONFIG": {"hosts": [REDIS_URL]},
        }
    }
else:
    CACHES = {"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}}
    CHANNEL_LAYERS = {"default": {"BACKEND": "channels.layers.InMemoryChannelLayer"}}

# Sessions live in the cache when Redis is available (revocation checks stay off
# Postgres); otherwise in the database so they survive a dev-server restart.
SESSION_ENGINE = (
    "django.contrib.sessions.backends.cache" if REDIS_URL else "django.contrib.sessions.backends.db"
)

# --------------------------------------------------------------------------
# Celery. Without a broker, tasks run inline so nothing silently no-ops.
# --------------------------------------------------------------------------
CELERY_BROKER_URL = env("CELERY_BROKER_URL", default=REDIS_URL)
CELERY_RESULT_BACKEND = env("CELERY_RESULT_BACKEND", default=REDIS_URL)
CELERY_TASK_ALWAYS_EAGER = env.bool("CELERY_TASK_ALWAYS_EAGER", default=not CELERY_BROKER_URL)
CELERY_TASK_EAGER_PROPAGATES = True
CELERY_TASK_SERIALIZER = "json"
CELERY_RESULT_SERIALIZER = "json"
CELERY_ACCEPT_CONTENT = ["json"]
CELERY_TIMEZONE = env("TIME_ZONE", default="UTC")
CELERY_BEAT_SCHEDULER = "django_celery_beat.schedulers:DatabaseScheduler"

# --------------------------------------------------------------------------
# Frontend origin + cookie scope
#
# The Next.js app and this API are expected to share a parent domain
# (app.example.com / api.example.com). Same-site means a Lax session
# cookie is sent on API calls; cross-origin means we still need CORS.
# --------------------------------------------------------------------------
FRONTEND_URL = env(
    "FRONTEND_URL", default=f"https://{REPLIT_HOSTS[0]}" if REPLIT_HOSTS else "http://localhost:3000"
)
CORS_ALLOWED_ORIGINS = env.list("CORS_ALLOWED_ORIGINS", default=[FRONTEND_URL])
CORS_ALLOW_CREDENTIALS = True
CSRF_TRUSTED_ORIGINS = env.list(
    "CSRF_TRUSTED_ORIGINS",
    default=[FRONTEND_URL] + [f"https://{h}" for h in REPLIT_HOSTS if f"https://{h}" != FRONTEND_URL],
)

# Which Origins may open a WebSocket. This is the *frontend's* origin, which is
# not the same as ALLOWED_HOSTS (this API's own hostnames) -- see config/asgi.py.
WEBSOCKET_ALLOWED_ORIGINS = env.list(
    "WEBSOCKET_ALLOWED_ORIGINS",
    default=CORS_ALLOWED_ORIGINS + ALLOWED_HOSTS,
)

SESSION_COOKIE_NAME = env("SESSION_COOKIE_NAME", default=f"{PROJECT_SLUG}_sessionid")
SESSION_COOKIE_DOMAIN = env("COOKIE_DOMAIN", default=None) or None
CSRF_COOKIE_DOMAIN = SESSION_COOKIE_DOMAIN
SESSION_COOKIE_SAMESITE = env("COOKIE_SAMESITE", default="Lax")
CSRF_COOKIE_SAMESITE = SESSION_COOKIE_SAMESITE
# Replit serves dev and production over HTTPS, so cookies can always be Secure there.
SESSION_COOKIE_SECURE = env.bool("COOKIE_SECURE", default=not DEBUG or bool(REPLIT_HOSTS))
CSRF_COOKIE_SECURE = SESSION_COOKIE_SECURE
SESSION_COOKIE_HTTPONLY = True
CSRF_COOKIE_HTTPONLY = False  # the frontend must read it to send X-CSRFToken
SESSION_COOKIE_AGE = env.int("SESSION_COOKIE_AGE", default=60 * 60 * 24 * 14)

# --------------------------------------------------------------------------
# Feature flags. Read these through apps.core.flags, never directly.
# --------------------------------------------------------------------------
SIGNUP_ENABLED = env.bool("SIGNUP_ENABLED", default=True)
SIGNUP_REQUIRES_ACCESS_CODE = env.bool("SIGNUP_REQUIRES_ACCESS_CODE", default=False)
# Typed AI help (guides, AI field checks, permit-need screening) costs tokens, so
# it needs a signed-in account. Forms, local checks and county lookup stay open.
AI_HELP_REQUIRES_LOGIN = env.bool("AI_HELP_REQUIRES_LOGIN", default=True)

# When True, the API says "that email exists, and it uses Google". Friendlier,
# but it confirms account existence to anonymous callers. When False, allauth's
# enumeration-resistant path is used instead: signup appears to succeed and an
# "account already exists" email is sent. That path needs working email.
AUTH_DISCLOSE_ACCOUNT_EXISTENCE = env.bool("AUTH_DISCLOSE_ACCOUNT_EXISTENCE", default=True)

# --------------------------------------------------------------------------
# Authentication (django-allauth, headless)
# --------------------------------------------------------------------------
AUTHENTICATION_BACKENDS = [
    "django.contrib.auth.backends.ModelBackend",
    "allauth.account.auth_backends.AuthenticationBackend",
]

ACCOUNT_ADAPTER = "apps.users.adapters.AccountAdapter"
SOCIALACCOUNT_ADAPTER = "apps.users.adapters.SocialAccountAdapter"
# allauth mixes this in as a base of its signup form, so the access_code field
# reaches the headless endpoint and the generated OpenAPI spec.
ACCOUNT_SIGNUP_FORM_CLASS = "apps.users.forms.SignupExtraFieldsForm"

ACCOUNT_LOGIN_METHODS = {"email"}
ACCOUNT_SIGNUP_FIELDS = ["email*", "password1*", "password2*"]
ACCOUNT_USER_MODEL_USERNAME_FIELD = None
ACCOUNT_UNIQUE_EMAIL = True
ACCOUNT_PREVENT_ENUMERATION = not AUTH_DISCLOSE_ACCOUNT_EXISTENCE

# none | optional | mandatory. Ships as "none" so a fresh clone needs no SMTP.
# Google logins are pre-verified regardless of this setting.
ACCOUNT_EMAIL_VERIFICATION = env("ACCOUNT_EMAIL_VERIFICATION", default="none")
ACCOUNT_EMAIL_SUBJECT_PREFIX = f"[{PROJECT_NAME}] "
ACCOUNT_RATE_LIMITS = {"login_failed": "5/5m/ip,5/5m/key"}

# One email address = one authentication method. A Google login for an address
# that already has a password account is rejected rather than auto-linked;
# see apps/users/adapters.py and docs/AUTHENTICATION.md.
SOCIALACCOUNT_EMAIL_AUTHENTICATION = False
SOCIALACCOUNT_AUTO_SIGNUP = True
SOCIALACCOUNT_EMAIL_REQUIRED = True
SOCIALACCOUNT_QUERY_EMAIL = True
SOCIALACCOUNT_STORE_TOKENS = False
SOCIALACCOUNT_PROVIDERS = {
    "google": {
        "SCOPE": ["profile", "email"],
        "AUTH_PARAMS": {"access_type": "online"},
        # Trust Google's email_verified claim, so Google signups skip verification.
        "VERIFIED_EMAIL": True,
    }
}
# Google sign-in is offered only when both credentials are set; otherwise the
# headless config lists no providers and the guide shows email sign-in alone.
_GOOGLE_CLIENT_ID = env("GOOGLE_CLIENT_ID", default="")
_GOOGLE_CLIENT_SECRET = env("GOOGLE_CLIENT_SECRET", default="")
if _GOOGLE_CLIENT_ID and _GOOGLE_CLIENT_SECRET:
    SOCIALACCOUNT_PROVIDERS["google"]["APP"] = {
        "client_id": _GOOGLE_CLIENT_ID, "secret": _GOOGLE_CLIENT_SECRET, "key": "",
    }

HEADLESS_ONLY = True
HEADLESS_CLIENTS = ("browser",)
HEADLESS_SERVE_SPECIFICATION = True
HEADLESS_FRONTEND_URLS = {
    # The Next.js app's auth pages. Verification and reset links have no page
    # yet (email flows are off); /auth/login keeps the key in the URL for later.
    "account_confirm_email": f"{FRONTEND_URL}/auth/login?verify={{key}}",
    "account_reset_password": f"{FRONTEND_URL}/auth/login",
    "account_reset_password_from_key": f"{FRONTEND_URL}/auth/login?reset={{key}}",
    "account_signup": f"{FRONTEND_URL}/auth/signup",
    "socialaccount_login_error": f"{FRONTEND_URL}/auth/callback",
}

USERSESSIONS_TRACK_ACTIVITY = True

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {
        "NAME": "django.contrib.auth.password_validation.MinimumLengthValidator",
        "OPTIONS": {"min_length": env.int("PASSWORD_MIN_LENGTH", default=10)},
    },
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

# --------------------------------------------------------------------------
# Email. Console backend in development: verification and reset links are
# printed to the terminal, so no mail server is needed to exercise the flows.
# --------------------------------------------------------------------------
EMAIL_BACKEND = env(
    "EMAIL_BACKEND",
    default="django.core.mail.backends.console.EmailBackend",
)
EMAIL_HOST = env("EMAIL_HOST", default="")
EMAIL_PORT = env.int("EMAIL_PORT", default=587)
EMAIL_HOST_USER = env("EMAIL_HOST_USER", default="")
EMAIL_HOST_PASSWORD = env("EMAIL_HOST_PASSWORD", default="")
EMAIL_USE_TLS = env.bool("EMAIL_USE_TLS", default=True)
DEFAULT_FROM_EMAIL = env("DEFAULT_FROM_EMAIL", default="noreply@localhost")
SERVER_EMAIL = DEFAULT_FROM_EMAIL

# --------------------------------------------------------------------------
# DRF + OpenAPI. The schema is the contract for the separate frontend repo.
# --------------------------------------------------------------------------
REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "rest_framework.authentication.SessionAuthentication",
    ],
    "DEFAULT_PERMISSION_CLASSES": [
        "rest_framework.permissions.IsAuthenticated",
    ],
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
    "DEFAULT_RENDERER_CLASSES": ["rest_framework.renderers.JSONRenderer"],
}
if DEBUG:
    REST_FRAMEWORK["DEFAULT_RENDERER_CLASSES"].append(
        "rest_framework.renderers.BrowsableAPIRenderer"
    )

SPECTACULAR_SETTINGS = {
    "TITLE": f"{PROJECT_NAME} API",
    "DESCRIPTION": PROJECT_DESCRIPTION,
    "VERSION": "0.1.0",
    "SERVE_INCLUDE_SCHEMA": False,
    "COMPONENT_SPLIT_REQUEST": True,
}

# --------------------------------------------------------------------------
# Static files, i18n, logging
# --------------------------------------------------------------------------
STATIC_URL = "api/static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
STORAGES = {
    "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
    "staticfiles": {"BACKEND": "whitenoise.storage.CompressedManifestStaticFilesStorage"},
}
MEDIA_URL = "media/"
MEDIA_ROOT = BASE_DIR / "media"

LANGUAGE_CODE = "en-us"
TIME_ZONE = env("TIME_ZONE", default="UTC")
USE_I18N = True
USE_TZ = True

LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "formatters": {"simple": {"format": "{levelname} {name} {message}", "style": "{"}},
    "handlers": {
        "console": {"class": "logging.StreamHandler", "formatter": "simple"},
    },
    "root": {"handlers": ["console"], "level": env("LOG_LEVEL", default="INFO")},
    "loggers": {
        "django.db.backends": {"level": "WARNING"},
        # httpx logs every request URL at INFO, which would include signed
        # storage URLs and object names. Keep those out of the logs.
        "httpx": {"level": "WARNING"},
        "httpcore": {"level": "WARNING"},
    },
}

# --------------------------------------------------------------------------
# Permit guide services. Each picks a Replit service or a plain key/local
# default from the environment; see docs/PERMIT-SERVICES.md.
# --------------------------------------------------------------------------
# replit (App Storage), local (a folder), s3 (any S3-compatible bucket), gcs.
DOCUMENT_STORAGE = env(
    "DOCUMENT_STORAGE", default="replit" if env("PRIVATE_OBJECT_DIR", default="") else "local"
)
DOCUMENT_STORAGE_DIR = env("DOCUMENT_STORAGE_DIR", default=str(BASE_DIR / "private-documents"))
DOCUMENT_BUCKET = env("DOCUMENT_BUCKET", default="")
DOCUMENT_PREFIX = env("DOCUMENT_PREFIX", default="permit-documents")
S3_ENDPOINT_URL = env("S3_ENDPOINT_URL", default="") or None
S3_REGION = env("S3_REGION", default="") or None
# Comma-separated account ids allowed to see the anonymous voice capacity view.
VOICE_OPERATOR_IDS = env("VOICE_OPERATOR_IDS", default="")
# Account ids (comma-separated) allowed into the in-app admin page, in addition
# to staff accounts. Lets the first admin be named without a shell on production.
STAFF_USER_IDS = env("STAFF_USER_IDS", default="")
# Model provider for typed help and answer review (see apps/permits/services/ai.py).
# AI_PROVIDER: openai | anthropic | gemini | openrouter | custom. Blank AI_MODEL uses the
# provider's default. OPENAI_MODEL still works when the provider is openai.
AI_PROVIDER = env("AI_PROVIDER", default="openai")
AI_MODEL = env("AI_MODEL", default="")
OPENAI_MODEL = env("OPENAI_MODEL", default="")

# --------------------------------------------------------------------------
# Production hardening, applied whenever DEBUG is off.
# --------------------------------------------------------------------------
if not DEBUG:
    # TLS ends at the hosting proxy; health checks reach the app over plain HTTP.
    SECURE_SSL_REDIRECT = env.bool("SECURE_SSL_REDIRECT", default=not REPLIT_HOSTS)
    SECURE_HSTS_SECONDS = env.int("SECURE_HSTS_SECONDS", default=60 * 60 * 24 * 365)
    SECURE_HSTS_INCLUDE_SUBDOMAINS = True
    SECURE_HSTS_PRELOAD = True
    SECURE_CONTENT_TYPE_NOSNIFF = True
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
    X_FRAME_OPTIONS = "DENY"
