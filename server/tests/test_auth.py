"""Token validation and the /api/me endpoint."""

import time

import jwt
import pytest
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response
from rest_framework.test import APIClient, APIRequestFactory

from accounts.permissions import IsAdminRole
from tests.conftest import make_key

client = APIClient()


def me(idp, token=None, **extra):
    headers = idp.auth(token) if token else {}
    return client.get("/api/me", **headers, **extra)


def test_valid_token(idp):
    resp = me(idp, idp.token())
    assert resp.status_code == 200
    assert resp.json() == {"sub": "user-1", "username": "tester", "isAdmin": False}


def test_missing_token_is_401_with_bearer_challenge(idp):
    resp = me(idp)
    assert resp.status_code == 401
    assert resp["WWW-Authenticate"] == "Bearer"


@pytest.mark.parametrize(
    "value", ["garbage", "Bearer", "Bearer a b", "Basic abc", "Bearer not.a.jwt"]
)
def test_garbage_header_is_401(idp, value):
    assert client.get("/api/me", HTTP_AUTHORIZATION=value).status_code == 401


def test_expired(idp):
    assert me(idp, idp.token(exp=int(time.time()) - 120)).status_code == 401


def test_expired_within_leeway(idp):
    assert me(idp, idp.token(exp=int(time.time()) - 30)).status_code == 200


def test_not_yet_valid(idp):
    assert me(idp, idp.token(nbf=int(time.time()) + 600)).status_code == 401


def test_wrong_audience(idp):
    assert me(idp, idp.token(aud="other")).status_code == 401


def test_audience_list_containing_ours(idp):
    assert me(idp, idp.token(aud=["account", "cary-explorer-api"])).status_code == 200


def test_wrong_issuer(idp):
    assert me(idp, idp.token(iss="https://evil.example/realms/x")).status_code == 401


@pytest.mark.parametrize("claim", ["exp", "iss", "aud", "sub"])
def test_required_claims(idp, claim):
    assert me(idp, idp.token(**{claim: None})).status_code == 401


def test_hs256_signed_with_public_key(idp):
    from cryptography.hazmat.primitives import serialization

    public_pem = idp.key.public_key().public_bytes(
        serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo
    )
    claims = {"sub": "x", "iss": "i", "aud": "cary-explorer-api", "exp": int(time.time()) + 99}
    # PyJWT refuses PEM keys for HS256, so build the token by hand.
    import base64
    import hashlib
    import hmac
    import json

    def b64(data):
        return base64.urlsafe_b64encode(data).rstrip(b"=")

    head = b64(json.dumps({"alg": "HS256", "typ": "JWT", "kid": "k1"}).encode())
    body = b64(json.dumps(claims).encode())
    sig = b64(hmac.new(public_pem, head + b"." + body, hashlib.sha256).digest())
    assert me(idp, (head + b"." + body + b"." + sig).decode()).status_code == 401


def test_alg_none(idp):
    token = jwt.encode(
        {"sub": "x", "aud": "cary-explorer-api", "exp": int(time.time()) + 99},
        None,
        algorithm="none",
        headers={"kid": "k1"},
    )
    assert me(idp, token).status_code == 401


def test_missing_typ_or_id_token(idp):
    assert me(idp, idp.token(typ=None)).status_code == 401
    assert me(idp, idp.token(typ="ID")).status_code == 401


def test_wrong_signing_key(idp):
    assert me(idp, idp.token(key=make_key())).status_code == 401


def test_unknown_kid_refetch_is_rate_limited(idp):
    assert me(idp, idp.token()).status_code == 200
    assert idp.fetches == 1
    for _ in range(5):
        assert me(idp, idp.token(kid="nope")).status_code == 401
    assert idp.fetches == 1  # within 30 s: no extra fetches
    idp.clock += 31
    assert me(idp, idp.token(kid="nope")).status_code == 401
    assert idp.fetches == 2


def test_rotated_key_accepted_after_refetch(idp):
    assert me(idp, idp.token()).status_code == 200
    new = make_key()
    idp.keys = {"k2": new}
    assert me(idp, idp.token(key=new, kid="k2")).status_code == 401  # too soon
    idp.clock += 31
    assert me(idp, idp.token(key=new, kid="k2")).status_code == 200


def test_keys_unreachable_is_503(idp):
    idp.offline = True
    assert me(idp, idp.token()).status_code == 503
    assert me(idp, idp.token()).status_code == 503  # rate-limited, still 503
    assert idp.fetches == 1
    idp.offline = False
    idp.clock += 31
    assert me(idp, idp.token()).status_code == 200


@pytest.mark.parametrize(
    "access", [None, "admin", ["admin"], {"roles": "admin"}, {"roles": [1, None]}]
)
def test_malformed_realm_access_means_no_roles(idp, access):
    resp = me(idp, idp.token(realm_access=access))
    assert resp.status_code == 200
    assert resp.json()["isAdmin"] is False


@api_view(["GET"])
@permission_classes([IsAdminRole])
def admin_only(request):
    return Response({"ok": True})


def call_admin(idp, roles):
    request = APIRequestFactory().get("/x", **idp.auth(idp.token(realm_access={"roles": roles})))
    return admin_only(request)


def test_admin_view_forbids_non_admin(idp):
    assert call_admin(idp, ["user"]).status_code == 403


def test_admin_view_allows_admin(idp):
    assert call_admin(idp, ["admin"]).status_code == 200
    assert me(idp, idp.token(realm_access={"roles": ["admin"]})).json()["isAdmin"] is True


def test_token_user_flags(idp):
    from accounts.authentication import TokenUser

    user = TokenUser("s", "n", ("admin",), "cary-explorer-api")
    assert user.is_authenticated and user.is_admin and user.is_service_account
    assert not TokenUser("s", "n", (), "frontend").is_service_account


def test_old_keys_are_refreshed_and_withdrawn_keys_dropped(idp):
    assert me(idp, idp.token()).status_code == 200
    new = make_key()
    idp.keys = {"k2": new}
    idp.clock += 3601
    assert me(idp, idp.token(key=new, kid="k2")).status_code == 200
    assert me(idp, idp.token()).status_code == 401  # k1 was withdrawn


def test_failed_age_refresh_keeps_old_keys(idp):
    assert me(idp, idp.token()).status_code == 200
    idp.offline = True
    idp.clock += 3601
    assert me(idp, idp.token()).status_code == 200
    assert me(idp, idp.token()).status_code == 200
    assert idp.fetches == 2  # one failed refresh, then rate-limited
