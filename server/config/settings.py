"""Settings, read from environment variables."""

import os
from pathlib import Path

import dj_database_url
from django.core.exceptions import ImproperlyConfigured

BASE_DIR = Path(__file__).resolve().parent.parent


def env_bool(name: str, default: bool) -> bool:
    value = os.environ.get(name, "").strip().lower()
    return default if not value else value in ("1", "true", "yes")


DEBUG = env_bool("DJANGO_DEBUG", False)

DEV_ISSUER = "https://keycloak.lant.rip/realms/cary-explorer"
DEV_AUDIENCE = "cary-explorer-api"


def setting(name: str, dev_default: str | None) -> str:
    """Read a variable; outside debug a missing one stops startup."""
    value = os.environ.get(name, "").strip()
    if value:
        return value
    if DEBUG and dev_default is not None:
        return dev_default
    raise ImproperlyConfigured(f"Environment variable {name} is required when DJANGO_DEBUG is off.")


SECRET_KEY = setting("DJANGO_SECRET_KEY", "dev-only-insecure-key")
ALLOWED_HOSTS = [
    h.strip()
    for h in setting("DJANGO_ALLOWED_HOSTS", "localhost,127.0.0.1,[::1]").split(",")
    if h.strip()
]
DATABASES = {
    "default": dj_database_url.parse(
        setting("DATABASE_URL", f"sqlite:///{BASE_DIR / 'db.sqlite3'}"),
        conn_max_age=60,
        conn_health_checks=True,
    )
}

OIDC_ISSUER = setting("OIDC_ISSUER", DEV_ISSUER).rstrip("/")
OIDC_AUDIENCE = setting("OIDC_AUDIENCE", DEV_AUDIENCE)
OIDC_JWKS_URL = os.environ.get("OIDC_JWKS_URL", "").strip() or (
    OIDC_ISSUER + "/protocol/openid-connect/certs"
)

INSTALLED_APPS = ["rest_framework", "accounts", "submissions"]
MIDDLEWARE = [
    "config.health.HealthMiddleware",  # first: before host validation
    "config.limits.BodySizeLimitMiddleware",
    "django.middleware.security.SecurityMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]
MAX_BODY_BYTES = 32 * 1024
DATA_UPLOAD_MAX_MEMORY_SIZE = MAX_BODY_BYTES

SUBMISSIONS_REQUIRE_SIGN_IN = env_bool("SUBMISSIONS_REQUIRE_SIGN_IN", True)  # team undecided
CONTACT_RETENTION_DAYS = int(os.environ.get("CONTACT_RETENTION_DAYS") or 90)  # a proposal
# Proxies in front of us that append to X-Forwarded-For; 0 trusts only the socket address.
TRUSTED_PROXY_COUNT = int(os.environ.get("TRUSTED_PROXY_COUNT") or 0)

# In-memory cache: rate limits are per worker process.
CACHES = {"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}}

ROOT_URLCONF = "config.urls"
WSGI_APPLICATION = "config.wsgi.application"
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

TIME_ZONE = "America/New_York"
USE_TZ = True

REST_FRAMEWORK = {
    "DEFAULT_RENDERER_CLASSES": ["rest_framework.renderers.JSONRenderer"],
    "DEFAULT_PARSER_CLASSES": ["rest_framework.parsers.JSONParser"],
    "DEFAULT_AUTHENTICATION_CLASSES": ["accounts.authentication.KeycloakAuthentication"],
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.IsAuthenticated"],
    "NUM_PROXIES": TRUSTED_PROXY_COUNT,
    "DEFAULT_THROTTLE_RATES": {"submit": "5/hour"},
    "UNAUTHENTICATED_USER": None,  # no django.contrib.auth here
}

if not DEBUG:
    # TLS ends at the gateway; the probes arrive over plain http and are exempt.
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
    SECURE_SSL_REDIRECT = True
    SECURE_REDIRECT_EXEMPT = [r"^healthz$", r"^readyz$"]
    SECURE_HSTS_SECONDS = 31536000
    SECURE_HSTS_INCLUDE_SUBDOMAINS = True
    SESSION_COOKIE_SECURE = True
    CSRF_COOKIE_SECURE = True
    # W021: preloading is a decision for the whole domain, not this API.
    # W003: bearer tokens in a header, no cookies, so CSRF does not apply.
    SILENCED_SYSTEM_CHECKS = ["security.W021", "security.W003"]
