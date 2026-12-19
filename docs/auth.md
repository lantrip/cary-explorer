# Authentication for the API server

Keycloak is already set up for a Cary Explorer API server and for the React app as its client. This page has what you need to connect both, whatever language the server is written in.

Today the site is private: the gateway asks everyone to sign in before it serves any page ([deployment.md](deployment.md#authentication-and-infrastructure)). That doesn't change. The API uses the same Keycloak realm, so people sign in once.

## Quick reference

| What | Value |
|------|-------|
| Issuer | `https://keycloak.lant.rip/realms/cary-explorer` |
| Discovery | `https://keycloak.lant.rip/realms/cary-explorer/.well-known/openid-configuration` |
| JWKS (signing keys) | `https://keycloak.lant.rip/realms/cary-explorer/protocol/openid-connect/certs` |
| Authorize | `…/protocol/openid-connect/auth` |
| Token | `…/protocol/openid-connect/token` |
| Userinfo | `…/protocol/openid-connect/userinfo` |
| End session (logout) | `…/protocol/openid-connect/logout` |
| Frontend client id | `cary-explorer-frontend` (public, no secret) |
| API client id / audience | `cary-explorer-api` |
| API host (planned) | `https://cary-api.lant.rip` |
| Signing algorithm | RS256 |
| Access token lifetime | 5 minutes |

`…` is `https://keycloak.lant.rip/realms/cary-explorer`. Read the endpoints from the discovery document rather than hard-coding them where your library allows it.

## How it fits together

```
Browser ──► cary.lant.rip ── gateway sign-in (existing, cookie) ──► static SPA
   │
   │  1. SPA signs in with cary-explorer-frontend (code + PKCE).
   │     The gateway sign-in already started a Keycloak session,
   │     so this returns at once with no second login form.
   │
   └─► cary-api.lant.rip   Authorization: Bearer <access token>
          │  2. Gateway checks the token (signature, issuer, audience, expiry)
          ▼
        API server          3. Checks the token again, then authorises by role
```

- The SPA owns its tokens. It gets them from Keycloak and sends the access token on every API call.
- The API is stateless. It has no sessions or cookies and doesn't call Keycloak per request. It verifies each token against Keycloak's public keys.
- The API is on its own host, as in our other projects. The SPA calls it cross-origin, so CORS applies (see [Deploying the server](#deploying-the-server)).

## Clients

### `cary-explorer-frontend` (the React app)

| Setting | Value |
|---------|-------|
| Type | Public (no client secret; never put one in the browser) |
| Flow | Authorization code with PKCE `S256`. PKCE is required. |
| Off | Implicit flow, password grant ("direct access grants") |
| Redirect URIs | `https://cary.lant.rip/*`, `http://localhost:5173/*` (Vite dev), `http://localhost:4173/*` (Vite preview) |
| Web origins (CORS to Keycloak) | `https://cary.lant.rip`, `http://localhost:5173`, `http://localhost:4173` |
| Post-logout redirects | Same as redirect URIs |
| Scopes | `openid profile email` (`roles`, `basic`, `acr` and `web-origins` are added automatically) |
| Refresh tokens | Yes. There's no offline access, so a session ends when Keycloak's ends. |

Don't use `/oauth2/...` paths for the SPA callback: the gateway owns `/oauth2/callback` and `/oauth2/logout` on `cary.lant.rip`. Use something like `/auth/callback`, or `/` with the code in the query string.

### `cary-explorer-api` (the server)

| Setting | Value |
|---------|-------|
| Type | Confidential, with a client secret |
| Flow | `client_credentials` only (its own service account) |
| Off | Browser login, implicit flow, password grant |
| Role in the design | Its client id is the **audience** the API requires in tokens |
| Admin API permissions | None. See [Service-account tokens](#service-account-tokens-machine-calls). |

Most APIs only need to validate tokens. That needs no secret: validation uses the public JWKS. The secret is only for the API's own calls to Keycloak.

## What a token contains

The access token the SPA receives looks like this. The values were taken from a real token, with the ids changed.

```json
{
  "iss": "https://keycloak.lant.rip/realms/cary-explorer",
  "aud": ["cary-explorer-api", "account"],
  "azp": "cary-explorer-frontend",
  "sub": "ca8bf243-f657-438c-b6e7-eeba31307325",
  "typ": "Bearer",
  "exp": 1797607821,
  "iat": 1797607521,
  "scope": "openid profile email",
  "preferred_username": "jane",
  "email": "jane@example.com",
  "name": "Jane Doe",
  "realm_access": {
    "roles": ["user", "default-roles-cary-explorer", "offline_access", "uma_authorization"]
  }
}
```

- `sub` is the user's permanent id, a UUID. Key your database rows on it. Don't use the email or username: both can change.
- `aud` is a list. Check that it **contains** `cary-explorer-api`. Don't require it to equal that value: Keycloak adds `account` as well.
- `azp` names the client that asked for the token. It's `cary-explorer-frontend` for people and `cary-explorer-api` for the service account.
- `realm_access.roles` carries the roles for authorisation:

  | Role | Who has it |
  |------|------------|
  | `user` | Every account, including the service account. It's in the realm's default roles. |
  | `admin` | Accounts an administrator has given it by hand. |

  Ignore the other entries: they're Keycloak's built-in defaults.

## Validating tokens in the API

Do this on every request, even though the gateway checks too. The gateway is a second guard, and it isn't there when you run locally.

1. Read `Authorization: Bearer <token>`. Answer `401` if it's missing or malformed.
2. Verify the RS256 signature with the key whose `kid` matches the token header, from the JWKS URL.
   - Cache the key set.
   - Re-fetch it when a token arrives with a `kid` you don't have, because Keycloak rotates keys.
   - Rate-limit those re-fetches.
   - Accept only `RS256`, never `none` or `HS*`.
3. `iss` must equal `https://keycloak.lant.rip/realms/cary-explorer` exactly. Use the public URL even when the server runs in the cluster.
4. `aud` must contain `cary-explorer-api`.
5. `exp` must be in the future, and `nbf` (if present) in the past. Allow up to 60 seconds of clock skew.
6. `typ` should be `Bearer`. This rejects ID and refresh tokens sent by mistake.
7. Authorise with `realm_access.roles`, for example require `admin` for editing routes. Answer `403` when the token is valid but lacks the role.

Answer `401` for every failure in steps 1 to 6. The SPA should take a `401` as "renew the token and retry once".

Well-maintained libraries do steps 2 to 5 for you:

| Language | Library | Notes |
|----------|---------|-------|
| Rust | `jsonwebtoken`, plus a small JWKS cache (`reqwest`), or `jwt-authorizer` for axum | Our other services use axum with `jsonwebtoken` |
| TypeScript / Node | `jose`: `createRemoteJWKSet` + `jwtVerify` | Pass `issuer`, `audience`, `algorithms: ['RS256']` |
| Go | `github.com/coreos/go-oidc/v3`: `provider.Verifier(&oidc.Config{ClientID: "cary-explorer-api"})` | `ClientID` is checked against `aud` |
| Python | `PyJWT` with `PyJWKClient` | `jwt.decode(..., algorithms=["RS256"], audience="cary-explorer-api", issuer=...)` |

Configure the server with environment variables, not constants:

| Variable | Value |
|----------|-------|
| `OIDC_ISSUER` | `https://keycloak.lant.rip/realms/cary-explorer` |
| `OIDC_AUDIENCE` | `cary-explorer-api` |
| `OIDC_JWKS_URL` | optional; otherwise read from discovery |

## The React app

Built in `src/features/auth/` (decision 55). It is off until the build sets these public values:

| Variable | Use |
|----------|-----|
| `VITE_API_URL` | Turns sign-in on. `/` for the same address (local proxy), or `https://cary-api.lant.rip` in production. |
| `VITE_SIGN_OUT_PATH` | Where Keycloak sends people after signing out. Default `/`; production should use `/oauth2/logout` to end the gateway session too. |
| `VITE_SUBMIT_NEEDS_SIGN_IN` | Whether people must sign in to send a request. Default yes; `false` turns it off. Keep it the same as the server's `SUBMISSIONS_REQUIRE_SIGN_IN`. |

To try it locally, start the server on port 8001 (see [server/README.md](../server/README.md)), then run the app on 5173, a port Keycloak allows:

```sh
VITE_API_URL=/ npm run dev -- --port 5173 --strictPort
```

Use [`oidc-client-ts`](https://github.com/authts/oidc-client-ts) with [`react-oidc-context`](https://github.com/authts/react-oidc-context). `keycloak-js` also works.

```ts
const oidcConfig = {
  authority: 'https://keycloak.lant.rip/realms/cary-explorer',
  client_id: 'cary-explorer-frontend',
  redirect_uri: `${window.location.origin}/auth/callback`,
  post_logout_redirect_uri: `${window.location.origin}/`,
  scope: 'openid profile email',
  response_type: 'code',          // PKCE is applied automatically
  automaticSilentRenew: true,     // uses the refresh token
}
```

- Put the API base URL in Vite config (`VITE_API_URL`):

  | Environment | Value |
  |-------------|-------|
  | Production | `https://cary-api.lant.rip` |
  | Local | your local API, for example `http://localhost:8080` |

  It isn't a secret, and neither is anything above.
- Attach `Authorization: Bearer ${user.access_token}` to API calls. On a `401`, renew the token (`signinSilent`) and retry once.
- After the callback, remove `code` and `state` from the URL. The app's own URL state (`src/lib/urlState.ts`) must not keep them.
- Sessions:

  | Limit | Value |
  |-------|-------|
  | Access token | 5 minutes, renewed with the refresh token |
  | Keycloak session, idle | 30 minutes |
  | Keycloak session, maximum | 10 hours |

  After either session limit, the gateway and the SPA both send the user back to sign in.
- **Sign-out** has two sessions to end:
  - Keycloak's session, through end-session (`signoutRedirect`).
  - The gateway's cookie, through `https://cary.lant.rip/oauth2/logout`.

  To end both, call `signoutRedirect({ post_logout_redirect_uri: 'https://cary.lant.rip/oauth2/logout' })`. Test this once sign-in works.
- Privacy: decision 22's notice says "no accounts or cookies". Update it when sign-in ships.

## Service-account tokens (machine calls)

Use these only if the API itself must call Keycloak, or another service must call the API without a person.

```sh
curl -s -u "cary-explorer-api:$CLIENT_SECRET" \
  -d grant_type=client_credentials \
  https://keycloak.lant.rip/realms/cary-explorer/protocol/openid-connect/token
```

- The token has `aud` containing `cary-explorer-api`, `azp` = `cary-explorer-api`, and `preferred_username` = `service-account-cary-explorer-api`. It also has the `user` role. If a route must only serve people, reject `azp == "cary-explorer-api"`.
- In the cluster, the secret is in Secret `cary-explorer-api-keycloak` in namespace `cary-explorer`. Its keys are `client-id`, `client-secret` and `issuer`. Never commit it, and never send it to the browser.
- The service account has **no** Keycloak admin API permissions. If the server needs to look users up, for example to show names, ask for the specific roles (`view-users`, `query-users`) and say why. They're granted in the infrastructure repo.

## Local development

- **Accounts.** Use your own account in the `cary-explorer` realm. There's no self-registration; an administrator creates accounts at https://admin.lant.rip.
- **Origins.** The SPA on `localhost:5173` or `:4173` can sign in against the real Keycloak, and tokens it gets there work against a local API.
- **CORS.** The simplest local setup is a Vite dev proxy (`server.proxy` for `/api`), so the browser never makes a cross-origin call. If the API answers CORS itself locally, allow only `http://localhost:5173` and `Authorization, Content-Type`. Turn that off in production, where the gateway answers CORS. Duplicate `Access-Control-Allow-Origin` headers break browsers.
- **A token for curl.** There's no password grant. Sign in through the local SPA and copy the access token: `oidc-client-ts` keeps it in session storage under `oidc.user:https://keycloak.lant.rip/realms/cary-explorer:cary-explorer-frontend`. It lasts 5 minutes.
- **Tests.** Don't call Keycloak from automated tests. Generate an RSA key pair in the test, sign tokens with the claims above, and point the validator at that key.

## Deploying the server

Deployment follows the same path as the web app ([deployment.md](deployment.md)):

1. Publish a private GHCR image.
2. Add the manifests in `lantrip/infastructure` under `apps/cary-explorer/`.
3. Flux rolls it out.

Expected shape:

| Object | Name and settings |
|--------|-------------------|
| Deployment | `cary-explorer-api` in namespace `cary-explorer` |
| Container | Non-root, read-only root filesystem. Listens on one port and serves a health endpoint, for example `/healthz`. |
| Environment | `OIDC_ISSUER`, `OIDC_AUDIENCE`. Plus `KEYCLOAK_CLIENT_SECRET` from Secret `cary-explorer-api-keycloak`, only if the server makes service-account calls. |
| Service | `cary-explorer-api`, ClusterIP, port 80 |

Gateway manifests to add **once the server exists**. They aren't created yet, so `cary-api.lant.rip` doesn't resolve to anything today. They follow the Proof API's setup.

```yaml
# apps/networking/gateway/httproute-cary-explorer-api.yaml
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: cary-explorer-api
  namespace: cary-explorer
spec:
  parentRefs:
    - name: public-gw
      namespace: envoy-gateway-system
      sectionName: https
  hostnames:
    - cary-api.lant.rip
  rules:
    - backendRefs:
        - name: cary-explorer-api
          port: 80
---
# apps/networking/gateway/securitypolicy-cary-explorer-api-jwt.yaml
apiVersion: gateway.envoyproxy.io/v1alpha1
kind: SecurityPolicy
metadata:
  name: cary-explorer-api-jwt
  namespace: cary-explorer
spec:
  targetRefs:
    - group: gateway.networking.k8s.io
      kind: HTTPRoute
      name: cary-explorer-api
  # Answers preflights (which carry no token) before the JWT check, and adds
  # CORS headers to gateway 401s so the SPA can see them and renew its token.
  cors:
    allowOrigins:
      - "https://cary.lant.rip"
      - "http://localhost:5173"
    allowMethods: [GET, POST, PUT, PATCH, DELETE, HEAD, OPTIONS]
    allowHeaders: [Authorization, Content-Type, Accept]
    maxAge: 1h
  jwt:
    providers:
      - name: cary-explorer-keycloak
        issuer: https://keycloak.lant.rip/realms/cary-explorer
        audiences:
          - cary-explorer-api
        remoteJWKS:
          uri: https://keycloak.lant.rip/realms/cary-explorer/protocol/openid-connect/certs
```

Things Proof learned the hard way:

- **The policy covers the whole HTTPRoute.** To serve a route without a token, give it its own HTTPRoute with an `Exact` path and method; the more specific route wins. Examples are a health check or anything the SPA reads before sign-in. The SPA must not get a `401` during sign-in, or it throws away its pending login state.
- **The gateway does the CORS.** Don't add CORS headers in the server as well (see [Local development](#local-development)).
- **Health probes.** Kubelet probes go straight to the pod, not through the gateway, so they don't need a token.

## Changing the Keycloak setup

Everything is in `lantrip/infastructure`, `apps/auth/keycloak/realms/`:

| File | What it holds |
|------|---------------|
| `cary-explorer-app-clients-reconcile.yaml` | Both clients, their mappers and scopes, and the `user` and `admin` roles. A Job applies them to the live realm. |
| `secret-cary-explorer-api.yaml` | The API client secret, for that Job (SOPS-encrypted) |
| `../../../cary-explorer/secret-keycloak-api.yaml` | The same secret for the API Deployment |
| `cary-explorer-realm-import.yaml` | Realm settings. Applies only when the realm is first created. |
| `cary-explorer-client-reconcile.yaml` | The gateway's own client. Don't reuse it for the API. |

To add a redirect URI or origin, a role, or admin API permissions, edit the client JSON or script in the reconcile Job. Then bump the Job name (`…-v1` → `…-v2`) so Flux runs it again. Editing the realm import changes nothing on the live realm.

To rotate the API secret:

1. Put the new value in both SOPS Secrets.
2. Bump the Job.
3. Restart the API.

## Before the server ships

- The server is built but not online yet. Its language, database and open questions are in [decision 54](decisions.md#54-small-community-server-in-django); putting it online is SAMEERSMR/cary-explorer#162.
- Check that the privacy text matches what the server stores ([decision 22](decisions.md#22-privacy-statement-and-licence-gate), decisions 55 and 56).
