#!/usr/bin/env bash
# Server checks: lock, lint, format, migrations, deploy settings, tests.
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/../server"

uv sync --locked
uv run ruff check .
uv run ruff format --check .
DJANGO_DEBUG=1 uv run python manage.py makemigrations --check --dry-run

# Fake production-like values; `check` never connects to the database.
env DJANGO_DEBUG=0 \
  DJANGO_SECRET_KEY="check-only-$(printf 'k%.0s' {1..60})-unique-chars-abcdefghijklmnopqrstuvwxyz" \
  DJANGO_ALLOWED_HOSTS=api.example.test \
  DATABASE_URL=postgres://check:check@localhost:5432/check \
  OIDC_ISSUER=https://idp.example.test/realms/check \
  OIDC_AUDIENCE=check-api \
  uv run python manage.py check --deploy --fail-level WARNING

uv run pytest -q
