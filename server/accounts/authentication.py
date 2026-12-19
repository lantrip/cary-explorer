"""Keycloak bearer-token authentication with a rate-limited key cache."""

import json
import threading
import time
import urllib.request
from dataclasses import dataclass

import jwt
from django.conf import settings
from rest_framework.authentication import BaseAuthentication, get_authorization_header
from rest_framework.exceptions import APIException, AuthenticationFailed

REFETCH_INTERVAL = 30  # seconds between key-set fetches, across all requests
MAX_KEY_AGE = 3600  # keys older than this are refreshed, so withdrawn keys get dropped
FETCH_TIMEOUT = 3
LEEWAY = 60
MAX_JWKS_BYTES = 1_000_000


class KeysUnavailable(APIException):
    status_code = 503
    default_detail = "Authentication is temporarily unavailable."
    default_code = "auth_unavailable"


@dataclass(frozen=True)
class TokenUser:
    sub: str
    username: str
    roles: tuple[str, ...]
    azp: str
    is_authenticated = True
    is_anonymous = False

    @property
    def is_admin(self) -> bool:
        return "admin" in self.roles

    @property
    def is_service_account(self) -> bool:
        return self.azp == settings.OIDC_AUDIENCE


def _now() -> float:
    return time.monotonic()


def fetch_jwks(url: str) -> dict:
    if not url.startswith(("https://", "http://")):
        raise ValueError("unsupported JWKS URL")
    with urllib.request.urlopen(url, timeout=FETCH_TIMEOUT) as resp:  # noqa: S310
        return json.loads(resp.read(MAX_JWKS_BYTES))


class KeyCache:
    """Signing keys by kid; an unknown kid triggers a fetch at most once per interval."""

    def __init__(self, url: str):
        self.url = url
        self._keys: dict = {}
        self._last_attempt: float | None = None
        self._loaded_at: float | None = None
        self._failed = False
        self._lock = threading.Lock()

    def key_for(self, kid: str):
        with self._lock:
            key = self._keys.get(kid)
            now = _now()
            due = self._last_attempt is None or now - self._last_attempt >= REFETCH_INTERVAL
            old = self._loaded_at is None or now - self._loaded_at >= MAX_KEY_AGE
            if due and (key is None or old):
                self._refresh()
                key = self._keys.get(kid)
            if key is None and self._failed:
                raise KeysUnavailable()
        return key

    def _refresh(self) -> None:
        self._last_attempt = _now()  # also counts failures, so outages are not hammered
        try:
            keys = jwt.PyJWKSet.from_dict(fetch_jwks(self.url)).keys
        except Exception:
            self._failed = True
            return
        self._failed = False
        self._loaded_at = self._last_attempt
        self._keys = {k.key_id: k.key for k in keys if k.key_id and k.key_type == "RSA"}


_cache: KeyCache | None = None


def get_cache() -> KeyCache:
    global _cache
    if _cache is None:
        _cache = KeyCache(settings.OIDC_JWKS_URL)
    return _cache


def _roles(claims: dict) -> tuple[str, ...]:
    access = claims.get("realm_access")
    roles = access.get("roles") if isinstance(access, dict) else None
    if not isinstance(roles, list):
        return ()
    return tuple(r for r in roles if isinstance(r, str))


class KeycloakAuthentication(BaseAuthentication):
    def authenticate_header(self, request):
        return "Bearer"

    def authenticate(self, request):
        header = get_authorization_header(request).split()
        if not header:
            return None  # public endpoints; IsAuthenticated rejects the rest
        if len(header) != 2 or header[0].lower() != b"bearer":
            raise AuthenticationFailed("Invalid token.")
        try:
            token = header[1].decode("ascii")
            claims = self._verify(token)
        except (jwt.PyJWTError, UnicodeDecodeError, ValueError, KeyError):
            raise AuthenticationFailed("Invalid token.") from None
        user = TokenUser(
            sub=claims["sub"],
            username=str(claims.get("preferred_username", "")),
            roles=_roles(claims),
            azp=str(claims.get("azp", "")),
        )
        return user, None

    @staticmethod
    def _verify(token: str) -> dict:
        header = jwt.get_unverified_header(token)
        kid = header.get("kid")
        if header.get("alg") != "RS256" or not isinstance(kid, str):
            raise ValueError("bad header")
        key = get_cache().key_for(kid)
        if key is None:
            raise ValueError("unknown kid")
        claims = jwt.decode(
            token,
            key,
            algorithms=["RS256"],
            audience=settings.OIDC_AUDIENCE,
            issuer=settings.OIDC_ISSUER,
            leeway=LEEWAY,
            options={"require": ["exp", "iss", "aud", "sub"]},
        )
        if claims.get("typ") != "Bearer" or not isinstance(claims["sub"], str):
            raise ValueError("wrong token type")
        return claims
