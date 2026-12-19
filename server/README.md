# Cary Explorer API

A small Django REST API. Sign-in is checked against Keycloak; see [docs/auth.md](../docs/auth.md).

## Install

Needs Python 3.13 and [uv](https://docs.astral.sh/uv/).

```bash
cd server
uv sync
```

## Run

```bash
cp .env.example .env && set -a && . ./.env && set +a
uv run python manage.py runserver 8001
```

The app's dev server forwards `/api` to port 8001.

See Endpoints below.
In production run `gunicorn config.wsgi`.

## Test

```bash
scripts/server-check.sh   # from the repo root: lint, format, checks, tests
```

## Endpoints

JSON in and out, camelCase names. Bodies over 32 KB get 413.

| Endpoint | Who | What |
|----------|-----|------|
| `GET /healthz`, `GET /readyz` | anyone | Probes. `readyz` runs `SELECT 1`. |
| `GET /api/me` | signed in | `sub`, `username`, `isAdmin` |
| `POST /api/submissions` | signed in (see `SUBMISSIONS_REQUIRE_SIGN_IN`) | New place, business or event. Answers `{id, status}` only. 5 per hour per user, or per client IP when anonymous (429). The field `company_fax` is a honeypot: when filled, a fake 201 is returned and nothing is saved. |
| `GET /api/admin/submissions` | admin | `?status=&kind=&page=`; pending first, then newest; 25 a page; includes `pendingCount`. |
| `GET`, `PATCH /api/admin/submissions/<id>` | admin | Read everything; edit content fields (not contact, status or review fields). |
| `POST /api/admin/submissions/<id>/approve`, `/reject`, `/remove` | admin | Optional `note`. |

PATCH and the three actions need the current `version`. A stale one gets 409 with the current version. Allowed moves: pending to approved or rejected, rejected to approved, approved to removed, removed to approved; anything else is 409. Nothing is public yet.

The rate limit uses the in-memory cache, so it is per worker process. The client IP is used only for that and is never stored or logged.

## Clean-up

```bash
uv run python manage.py erase_contacts --days 90
```

Blanks contact name, email and submitter id on submissions reviewed more than N days ago (never pending ones) and prints the count. Run it from a scheduled job.

## Settings

All come from environment variables. With `DJANGO_DEBUG` off, the first five are required and a missing one stops startup.

| Variable | Meaning | Debug default |
|----------|---------|---------------|
| `DJANGO_DEBUG` | `1` turns debug on; off by default | off |
| `DJANGO_SECRET_KEY` | Django secret key | dev-only key |
| `DJANGO_ALLOWED_HOSTS` | Comma-separated host names | localhost |
| `DATABASE_URL` | Database URL | sqlite `server/db.sqlite3` |
| `OIDC_ISSUER` | Exact `iss` of tokens | public realm URL |
| `OIDC_AUDIENCE` | Required `aud` value | `cary-explorer-api` |
| `OIDC_JWKS_URL` | Optional key-set URL | issuer + `/protocol/openid-connect/certs` |
| `SUBMISSIONS_REQUIRE_SIGN_IN` | `0` allows anonymous submissions (a bad token is still 401) | on |
| `TRUSTED_PROXY_COUNT` | Proxies that append to `X-Forwarded-For`; `0` ignores the header | 0 |
| `CONTACT_RETENTION_DAYS` | Default for `erase_contacts` (a proposal, not decided) | 90 |
