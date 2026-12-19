"""Probes and production settings."""

import os
import subprocess
import sys
from pathlib import Path

import pytest
from django.db.backends.base.base import BaseDatabaseWrapper
from django.db.utils import OperationalError

SERVER_DIR = Path(__file__).resolve().parent.parent


def test_healthz_needs_no_token_and_ignores_host(client):
    # No django_db mark, so any database access here would raise.
    resp = client.get("/healthz", HTTP_HOST="10.1.2.3:8000")
    assert resp.status_code == 200
    assert resp.json() == {"status": "ok"}


def test_other_paths_still_check_host(client):
    assert client.get("/api/me", HTTP_HOST="evil.example").status_code == 400


@pytest.mark.django_db
def test_readyz_ok(client):
    assert client.get("/readyz").status_code == 200


def test_readyz_db_down(client, monkeypatch):
    def boom(self, *args):
        raise OperationalError("secret details")

    monkeypatch.setattr(BaseDatabaseWrapper, "cursor", boom)
    resp = client.get("/readyz")
    assert resp.status_code == 503
    assert "secret" not in resp.content.decode()


PROD_ENV = {
    "DJANGO_SECRET_KEY": "x" * 60,
    "DJANGO_ALLOWED_HOSTS": "api.example.test",
    "DATABASE_URL": "postgres://u:p@localhost/db",
    "OIDC_ISSUER": "https://idp.example.test/realms/r",
    "OIDC_AUDIENCE": "api",
}


def load_settings(env):
    base = {"PATH": os.environ["PATH"], **env}
    return subprocess.run(
        [sys.executable, "-c", "import config.settings"],
        cwd=SERVER_DIR,
        env=base,
        capture_output=True,
        text=True,
    )


def test_production_settings_load_when_complete():
    assert load_settings(PROD_ENV).returncode == 0


@pytest.mark.parametrize("missing", sorted(PROD_ENV))
def test_production_refuses_to_start_without(missing):
    env = {k: v for k, v in PROD_ENV.items() if k != missing}
    result = load_settings(env)
    assert result.returncode != 0
    assert missing in result.stderr
