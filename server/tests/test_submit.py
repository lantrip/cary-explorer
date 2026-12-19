"""Public submit endpoint: validation, sign-in, rate limit, honeypot, body size."""

import io
import json
from datetime import UTC, datetime, timedelta

import pytest

from submissions.models import Submission

pytestmark = pytest.mark.django_db

URL = "/api/submissions"
GOOD = {
    "kind": "place",
    "title": "Old Mill Pond",
    "description": "A quiet pond.",
    "contactEmail": "someone@example.test",
    "address": "1 Main St",
}
YEAR = datetime.now(UTC).year + 1  # always future, always within 2 years
FUTURE = (datetime.now(UTC) + timedelta(days=30)).strftime("%Y-%m-%dT%H:%M:%S")


def post(client, body, idp=None, token=True, **extra):
    if idp and token:
        extra = {**idp.auth(idp.token()), **extra}
    data = body if isinstance(body, (str, bytes)) else json.dumps(body)
    return client.post(URL, data, content_type="application/json", **extra)


def test_valid_submission_returns_only_id_and_status(client, idp):
    resp = post(client, GOOD, idp)
    assert resp.status_code == 201
    assert set(resp.json()) == {"id", "status"}
    assert resp.json()["status"] == "pending"
    sub = Submission.objects.get()
    assert sub.submitter_sub == "user-1"
    assert sub.contact_email == "someone@example.test"


EVENT = {**GOOD, "kind": "event", "startsAt": FUTURE}
BAD = [
    ({"kind": "shop"}, "kind"),
    ({"title": ""}, "title"),
    ({"title": "x" * 121}, "title"),
    ({"title": "bad\x00char"}, "title"),
    ({"description": "tab\there"}, "description"),
    ({"description": "x" * 1001}, "description"),
    ({"contactEmail": "nope"}, "contactEmail"),
    ({"website": "http://example.test"}, "website"),
    ({"website": "https://user:pw@example.test"}, "website"),
    ({"website": "javascript:alert(1)"}, "website"),
    ({"address": "", "lat": 35.8}, "lon"),
    ({"address": ""}, "address"),
    ({"address": "", "lat": 35.8, "lon": -70.0}, "lon"),
    ({"address": "", "lat": 40.0, "lon": -78.8}, "lat"),
    ({"address": "", "lat": "nan", "lon": -78.8}, "lat"),
    ({"startsAt": FUTURE}, "startsAt"),  # non-event with event field
    ({"organiser": "Club"}, "organiser"),
    ({"status": "approved"}, "status"),
    ({"version": 5}, "version"),
    ({"reviewedBy": "me"}, "reviewedBy"),
    ({"kind": "event"}, "startsAt"),
    ({**EVENT, "startsAt": "2000-01-01T10:00:00Z"}, "startsAt"),
    ({**EVENT, "endsAt": "2000-01-01T10:00:00Z"}, "endsAt"),
    ({**EVENT, "endsAt": "2000-01-01T10:00:00Z", "startsAt": f"{YEAR}-01-01T10:00:00Z"}, "endsAt"),
    ({**EVENT, "startsAt": "garbage"}, "startsAt"),
]


@pytest.mark.parametrize(("change", "field"), BAD)
def test_validation_rejects(client, idp, change, field):
    resp = post(client, {**GOOD, **change}, idp)
    assert resp.status_code == 400
    assert field in resp.json()
    assert Submission.objects.count() == 0


def test_missing_required_fields(client, idp):
    resp = post(client, {}, idp)
    assert {"kind", "title", "description", "contactEmail"} <= set(resp.json())


def test_body_must_be_an_object(client, idp):
    assert post(client, [1], idp).status_code == 400
    assert post(client, "{not json", idp).status_code == 400


def test_text_is_trimmed_and_lat_lon_accepted(client, idp):
    body = {**GOOD, "title": "  Pond  ", "address": "", "lat": 35.8, "lon": -78.8}
    assert post(client, body, idp).status_code == 201
    sub = Submission.objects.get()
    assert (sub.title, sub.lat, sub.lon) == ("Pond", 35.8, -78.8)


def test_description_keeps_newlines(client, idp):
    assert post(client, {**GOOD, "description": "a\r\nb"}, idp).status_code == 201
    assert Submission.objects.get().description == "a\nb"


@pytest.mark.parametrize(
    ("given", "utc"),
    [
        (f"{YEAR}-07-01T18:00:00", f"{YEAR}-07-01T22:00:00"),  # summer: UTC-4
        (f"{YEAR}-01-15T18:00:00", f"{YEAR}-01-15T23:00:00"),  # winter: UTC-5
        (f"{YEAR}-07-01T18:00:00+02:00", f"{YEAR}-07-01T16:00:00"),  # offset respected
    ],
)
def test_datetimes_with_and_without_offset(client, idp, given, utc):
    assert post(client, {**EVENT, "startsAt": given}, idp).status_code == 201
    got = Submission.objects.get().starts_at.astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%S")
    assert got == utc


def test_event_with_end(client, idp):
    body = {**EVENT, "endsAt": f"{YEAR}-01-01T12:00:00Z", "startsAt": f"{YEAR}-01-01T10:00:00Z"}
    assert post(client, body, idp).status_code == 201


def test_sign_in_required_by_default(client, idp):
    resp = post(client, GOOD)
    assert resp.status_code == 401
    assert resp["WWW-Authenticate"] == "Bearer"


def test_anonymous_allowed_when_setting_off(client, idp, settings):
    settings.SUBMISSIONS_REQUIRE_SIGN_IN = False
    assert post(client, GOOD).status_code == 201
    assert Submission.objects.get().submitter_sub == ""
    assert post(client, GOOD, HTTP_AUTHORIZATION="Bearer junk").status_code == 401


def test_rate_limit_per_user_counts_failures(client, idp):
    for _ in range(5):
        assert post(client, {}, idp).status_code == 400
    assert post(client, GOOD, idp).status_code == 429
    other = idp.token(sub="user-2")
    assert post(client, GOOD, HTTP_AUTHORIZATION=f"Bearer {other}").status_code == 201


def test_rate_limit_per_ip_ignores_forged_forwarded_for(client, idp, settings):
    settings.SUBMISSIONS_REQUIRE_SIGN_IN = False
    for i in range(5):
        r = post(client, GOOD, REMOTE_ADDR="9.9.9.9", HTTP_X_FORWARDED_FOR=f"1.1.1.{i}")
        assert r.status_code == 201
    assert (
        post(client, GOOD, REMOTE_ADDR="9.9.9.9", HTTP_X_FORWARDED_FOR="2.2.2.2").status_code == 429
    )
    assert post(client, GOOD, REMOTE_ADDR="8.8.8.8").status_code == 201


def test_rate_limit_uses_last_trusted_proxy_hop(client, idp, settings):
    from rest_framework.settings import api_settings

    settings.SUBMISSIONS_REQUIRE_SIGN_IN = False
    settings.REST_FRAMEWORK = {**settings.REST_FRAMEWORK, "NUM_PROXIES": 1}
    api_settings.reload()
    try:
        for i in range(5):  # a client-forged first hop changes nothing
            assert post(client, GOOD, HTTP_X_FORWARDED_FOR=f"6.6.6.{i}, 7.7.7.7").status_code == 201
        assert post(client, GOOD, HTTP_X_FORWARDED_FOR="5.5.5.5, 7.7.7.7").status_code == 429
    finally:
        settings.REST_FRAMEWORK = {**settings.REST_FRAMEWORK, "NUM_PROXIES": 0}
        api_settings.reload()


def test_honeypot_saves_nothing(client, idp):
    resp = post(client, {**GOOD, "company_fax": "spam"}, idp)
    assert resp.status_code == 201
    assert set(resp.json()) == {"id", "status"}
    assert Submission.objects.count() == 0


def test_oversized_body_with_content_length(client, idp):
    resp = post(client, {**GOOD, "description": "x" * 40000}, idp)
    assert resp.status_code == 413
    assert Submission.objects.count() == 0


def test_oversized_body_without_content_length(client, idp):
    body = json.dumps({**GOOD, "description": "x" * 40000})
    resp = post(client, body, idp, CONTENT_LENGTH="", **{"wsgi.input_terminated": True})
    assert resp.status_code == 413


class Unreadable:
    def read(self, *args):
        raise AssertionError("must not read a stream that is not terminated")

    readline = read


def test_unterminated_stream_without_content_length_is_not_read(client, idp):
    extra = {"CONTENT_LENGTH": "", "wsgi.input": Unreadable()}
    assert post(client, GOOD, idp, **extra).status_code == 400  # body seen as empty


def test_terminated_small_body_without_content_length_parses(client, idp):
    extra = {"CONTENT_LENGTH": "", "wsgi.input_terminated": True}
    extra["wsgi.input"] = io.BytesIO(json.dumps(GOOD).encode())
    assert post(client, GOOD, idp, **extra).status_code == 201


def test_non_ascii_digit_content_length_is_not_a_crash(client, idp):
    assert post(client, GOOD, idp, CONTENT_LENGTH="\u00b2").status_code == 400


HUGE = 10**400
NEAR = (datetime.now(UTC) + timedelta(days=700)).strftime("%Y-%m-%dT%H:%M:%SZ")
FAR = (datetime.now(UTC) + timedelta(days=800)).strftime("%Y-%m-%dT%H:%M:%SZ")


@pytest.mark.parametrize(
    ("change", "status"),
    [
        ({"lat": HUGE, "lon": -78.8, "address": ""}, 400),
        ({"lat": 35.8, "lon": -HUGE, "address": ""}, 400),
        ({"lat": 35.8, "lon": -78.8}, 201),
        ({"kind": "event", "startsAt": NEAR}, 201),
        ({"kind": "event", "startsAt": FAR}, 400),
        ({"kind": "event", "startsAt": NEAR, "endsAt": FAR}, 400),
        ({"kind": "event", "startsAt": "9999-12-31T23:59:59Z"}, 400),
        ({"kind": "event", "startsAt": "9999-12-31T23:59:59-23:00"}, 400),
        ({"kind": "event", "startsAt": "0001-01-01T00:00:00+14:00"}, 400),
        ({"kind": "event", "startsAt": "0001-01-01T00:00:00"}, 400),
        ({"kind": "event", "startsAt": NEAR, "endsAt": "0001-01-01T00:00:00Z"}, 400),
        ({"title": "Pond\u202eevil"}, 400),
        ({"title": "Pond\u2066x"}, 400),
        ({"description": "ok\nline"}, 201),
        ({"website": "https://example.test/\u202e"}, 400),
        ({"contactName": "Ann\u202a"}, 400),
    ],
)
def test_extreme_numbers_dates_and_text(client, idp, change, status):
    assert post(client, {**GOOD, **change}, idp).status_code == status


@pytest.mark.parametrize(
    "field", ["title", "description", "reason", "category", "address", "contactName", "website"]
)
def test_lone_surrogate_in_any_text_field_is_400(client, idp, field):
    body = json.dumps({**GOOD, field: "PLACEHOLDER"}).replace("PLACEHOLDER", "\\ud800")
    assert post(client, body, idp).status_code == 400
