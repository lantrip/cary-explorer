"""Admin review endpoints and the contact clean-up command."""

import io
import uuid
from datetime import timedelta

import pytest
from django.core.management import CommandError, call_command
from django.utils import timezone

from submissions.models import Submission

pytestmark = pytest.mark.django_db

BASE = "/api/admin/submissions"
S = Submission.Status


def make(**kw):
    values = {
        "kind": "place",
        "title": "Pond",
        "description": "Nice",
        "address": "1 Main St",
        "contact_email": "a@example.test",
        "contact_name": "Ann",
        "submitter_sub": "user-1",
    }
    return Submission.objects.create(**{**values, **kw})


def admin(idp, name="rev"):
    return idp.auth(
        idp.token(sub=f"admin-{name}", preferred_username=name, realm_access={"roles": ["admin"]})
    )


def call(client, method, url, body=None, **extra):
    return getattr(client, method)(url, body, content_type="application/json", **extra)


ROUTES = [
    ("get", BASE, None),
    ("get", f"{BASE}/{uuid.uuid4()}", None),
    ("patch", f"{BASE}/{uuid.uuid4()}", {"version": 1}),
    ("post", f"{BASE}/{uuid.uuid4()}/approve", {"version": 1}),
    ("post", f"{BASE}/{uuid.uuid4()}/reject", {"version": 1}),
    ("post", f"{BASE}/{uuid.uuid4()}/remove", {"version": 1}),
]


@pytest.mark.parametrize(("method", "url", "body"), ROUTES)
def test_anonymous_and_non_admin_are_refused(client, idp, method, url, body):
    assert call(client, method, url, body).status_code == 401
    assert call(client, method, url, body, **idp.auth(idp.token())).status_code == 403


ALLOWED = {
    ("approve", S.PENDING),
    ("approve", S.REJECTED),
    ("approve", S.REMOVED),
    ("reject", S.PENDING),
    ("remove", S.APPROVED),
}
MOVES = [(a, s) for a in ("approve", "reject", "remove") for s in S.values]


@pytest.mark.parametrize(("action", "start"), MOVES)
def test_every_status_move(client, idp, action, start):
    sub = make(status=start)
    resp = call(
        client, "post", f"{BASE}/{sub.id}/{action}", {"version": 1, "note": " ok "}, **admin(idp)
    )
    sub.refresh_from_db()
    if (action, start) in ALLOWED:
        assert resp.status_code == 200
        assert resp.json()["version"] == 2 == sub.version
        assert (
            sub.status == {"approve": "approved", "reject": "rejected", "remove": "removed"}[action]
        )
        assert (sub.reviewed_by, sub.reviewed_by_name, sub.review_note) == (
            "admin-rev",
            "rev",
            "ok",
        )
        assert sub.reviewed_at is not None
    else:
        assert resp.status_code == 409
        assert (sub.status, sub.version) == (start, 1)


def test_stale_version_conflicts_with_current_version(client, idp):
    sub = make()
    assert (
        call(client, "post", f"{BASE}/{sub.id}/approve", {"version": 1}, **admin(idp)).status_code
        == 200
    )
    resp = call(client, "post", f"{BASE}/{sub.id}/reject", {"version": 1}, **admin(idp, "other"))
    assert resp.status_code == 409
    assert resp.json()["version"] == 2
    sub.refresh_from_db()
    assert sub.status == "approved"


@pytest.mark.parametrize(
    "body", [{}, {"version": 0}, {"version": "x"}, {"version": 1, "status": "x"}]
)
def test_action_body_validation(client, idp, body):
    sub = make()
    assert call(client, "post", f"{BASE}/{sub.id}/approve", body, **admin(idp)).status_code == 400


def test_unknown_action_and_id(client, idp):
    sub = make()
    assert (
        call(client, "post", f"{BASE}/{sub.id}/explode", {"version": 1}, **admin(idp)).status_code
        == 404
    )
    assert call(client, "get", f"{BASE}/{uuid.uuid4()}", **admin(idp)).status_code == 404


def test_detail_has_all_fields(client, idp):
    sub = make()
    data = call(client, "get", f"{BASE}/{sub.id}", **admin(idp)).json()
    assert data["contactEmail"] == "a@example.test"
    assert {"reviewedByName", "contactErasedAt", "startsAt", "submitterSub", "version"} <= set(data)


def test_patch_edits_content_and_bumps_version(client, idp):
    sub = make()
    resp = call(
        client,
        "patch",
        f"{BASE}/{sub.id}",
        {"version": 1, "title": "New", "category": "park"},
        **admin(idp),
    )
    assert resp.status_code == 200
    sub.refresh_from_db()
    assert (sub.title, sub.category, sub.version, sub.status) == ("New", "park", 2, "pending")
    assert (
        call(
            client, "patch", f"{BASE}/{sub.id}", {"version": 1, "title": "Old"}, **admin(idp)
        ).status_code
        == 409
    )


@pytest.mark.parametrize(
    "body",
    [
        {"contactEmail": "x@example.test"},
        {"status": "approved"},
        {"reviewNote": "x"},
        {"reviewedBy": "x"},
        {"title": ""},
        {"website": "http://x.test"},
        {"lat": 36.0},
        {},
    ],
)
def test_patch_refuses_other_fields_and_bad_values(client, idp, body):
    sub = make()
    resp = call(client, "patch", f"{BASE}/{sub.id}", {"version": 1, **body}, **admin(idp))
    if body == {}:
        assert resp.status_code == 200  # nothing to change is fine
    else:
        assert resp.status_code == 400
        sub.refresh_from_db()
        assert sub.version == 1


def test_patch_allows_past_event(client, idp):
    sub = make(kind="event", starts_at=timezone.now() - timedelta(days=5))
    resp = call(client, "patch", f"{BASE}/{sub.id}", {"version": 1, "title": "Fixed"}, **admin(idp))
    assert resp.status_code == 200


def test_list_pending_first_then_newest_with_paging_and_filters(client, idp):
    old_pending = make(title="old pending")
    approved = make(title="approved", status=S.APPROVED)
    new_pending = make(title="new pending", kind="business")
    Submission.objects.filter(pk=old_pending.pk).update(
        created_at=timezone.now() - timedelta(days=2)
    )
    data = call(client, "get", BASE, **admin(idp)).json()
    assert [r["title"] for r in data["results"]] == ["new pending", "old pending", "approved"]
    assert data["pendingCount"] == 2 and data["count"] == 3 and data["pageSize"] == 25
    assert "contactEmail" not in data["results"][0]
    only = call(client, "get", f"{BASE}?status=approved&kind=place", **admin(idp)).json()
    assert [r["id"] for r in only["results"]] == [str(approved.id)]
    assert only["pendingCount"] == 2
    assert new_pending.kind == "business"


def test_list_paging(client, idp):
    Submission.objects.bulk_create(
        [Submission(kind="place", title=str(i), description="d", address="a") for i in range(30)]
    )
    first = call(client, "get", BASE, **admin(idp)).json()
    second = call(client, "get", f"{BASE}?page=2", **admin(idp)).json()
    assert (len(first["results"]), len(second["results"])) == (25, 5)


@pytest.mark.parametrize(
    "query",
    [
        "status=bogus",
        "kind=bogus",
        "page=0",
        "page=x",
        "page=-1",
        "page=%C2%B2",
        "page=10001",
        "page=" + "9" * 400,
    ],
)
def test_list_invalid_filters(client, idp, query):
    assert call(client, "get", f"{BASE}?{query}", **admin(idp)).status_code == 400


def erase(*args):
    out = io.StringIO()
    call_command("erase_contacts", *args, stdout=out)
    return out.getvalue().strip()


def test_erase_contacts(settings):
    now = timezone.now()
    old = make(status=S.APPROVED, reviewed_at=now - timedelta(days=100))
    recent = make(status=S.REJECTED, reviewed_at=now - timedelta(days=10))
    pending = make()
    assert erase() == "1"
    for obj, erased in ((old, True), (recent, False), (pending, False)):
        obj.refresh_from_db()
        assert (obj.contact_email == "") is erased
        assert (obj.contact_erased_at is not None) is erased
    assert (old.contact_name, old.submitter_sub) == ("", "")
    assert old.title == "Pond"
    assert erase() == "0"  # already erased
    assert erase("--days", "5") == "1"
    settings.CONTACT_RETENTION_DAYS = 90


@pytest.mark.parametrize("days", ["0", "-3"])
def test_erase_contacts_needs_positive_days(days):
    with pytest.raises(CommandError):
        erase("--days", days)


@pytest.mark.parametrize(
    ("body", "status"),
    [
        ({"startsAt": "9999-12-31T23:59:59Z"}, 400),
        ({"startsAt": "0001-01-01T00:00:00+14:00"}, 400),
        ({"endsAt": "9999-12-31T23:59:59-23:00"}, 400),
        ({"startsAt": "2001-01-01T10:00:00Z"}, 200),  # past is fine for admins
        ({"lat": 10**400, "lon": -78.8}, 400),
        ({"title": "a\u202eb"}, 400),
        ({"description": "a\ud800b"}, 400),
    ],
)
def test_patch_extremes(client, idp, body, status):
    sub = make(kind="event", starts_at=timezone.now())
    resp = call(client, "patch", f"{BASE}/{sub.id}", {"version": 1, **body}, **admin(idp))
    assert resp.status_code == status


def test_long_reviewer_name_is_truncated(client, idp):
    sub = make()
    headers = idp.auth(idp.token(preferred_username="n" * 500, realm_access={"roles": ["admin"]}))
    assert (
        call(client, "post", f"{BASE}/{sub.id}/approve", {"version": 1}, **headers).status_code
        == 200
    )
    sub.refresh_from_db()
    assert len(sub.reviewed_by_name) == 255
