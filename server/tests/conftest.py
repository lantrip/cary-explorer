"""Fixtures: a throwaway RSA key, a stubbed key fetch and a token signer."""

import time

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa
from django.conf import settings
from django.core.cache import cache

from accounts import authentication


def make_key():
    return rsa.generate_private_key(public_exponent=65537, key_size=2048)


def jwk_of(private_key, kid):
    jwk = jwt.algorithms.RSAAlgorithm.to_jwk(private_key.public_key(), as_dict=True)
    return {**jwk, "kid": kid, "alg": "RS256", "use": "sig"}


class Idp:
    """Stands in for Keycloak: holds keys, counts fetches, can be taken offline."""

    def __init__(self):
        self.key = make_key()
        self.keys = {"k1": self.key}
        self.fetches = 0
        self.offline = False
        self.clock = 1000.0

    def fetch(self, url):
        self.fetches += 1
        if self.offline:
            raise OSError("down")
        return {"keys": [jwk_of(k, kid) for kid, k in self.keys.items()]}

    def token(self, key=None, kid="k1", headers=None, **overrides):
        now = int(time.time())
        claims = {
            "sub": "user-1",
            "preferred_username": "tester",
            "iss": settings.OIDC_ISSUER,
            "aud": settings.OIDC_AUDIENCE,
            "typ": "Bearer",
            "azp": "cary-explorer-frontend",
            "iat": now,
            "exp": now + 300,
            "realm_access": {"roles": ["user"]},
        }
        claims.update(overrides)
        claims = {k: v for k, v in claims.items() if v is not None}
        return jwt.encode(
            claims, key or self.key, algorithm="RS256", headers={"kid": kid, **(headers or {})}
        )

    def auth(self, token):
        return {"HTTP_AUTHORIZATION": f"Bearer {token}"}


@pytest.fixture(autouse=True)
def idp(monkeypatch):
    stub = Idp()
    monkeypatch.setattr(authentication, "_cache", None)
    monkeypatch.setattr(authentication, "fetch_jwks", stub.fetch)
    monkeypatch.setattr(authentication, "_now", lambda: stub.clock)
    return stub


@pytest.fixture(autouse=True)
def _clear_throttle_cache():
    cache.clear()
