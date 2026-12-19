// Build-time sign-in settings. Everything here is public; sign-in exists only when VITE_API_URL is a usable address.
import { isSameOriginPath } from './paths'

export interface AuthConfig {
  /** API address without a trailing slash; '' means the same origin. */
  apiBase: string
  authority: string
  clientId: string
  signOutPath: string
}

type Env = Record<string, string | undefined>

/** An absolute https address, or http only for a local machine. Returns it without a trailing slash, or null. */
export function parseBaseUrl(raw: string | undefined): string | null {
  let u: URL
  try {
    u = new URL((raw ?? '').trim())
  } catch {
    return null
  }
  const local = u.hostname === 'localhost' || u.hostname === '127.0.0.1'
  if (u.protocol !== 'https:' && !(u.protocol === 'http:' && local)) return null
  if (u.username || u.password || u.search || u.hash) return null
  return u.origin + u.pathname.replace(/\/+$/, '')
}

export function readAuthConfig(env: Env): AuthConfig | null {
  const raw = (env.VITE_API_URL ?? '').trim()
  const apiBase = raw === '/' ? '' : parseBaseUrl(raw)
  if (apiBase === null) return null
  const authority = parseBaseUrl(env.VITE_OIDC_AUTHORITY?.trim() || 'https://keycloak.lant.rip/realms/cary-explorer')
  if (authority === null) return null
  const out = env.VITE_SIGN_OUT_PATH?.trim()
  return {
    apiBase,
    authority,
    clientId: env.VITE_OIDC_CLIENT_ID?.trim() || 'cary-explorer-frontend',
    signOutPath: out && isSameOriginPath(out) ? out : '/',
  }
}

export const authConfig = readAuthConfig(import.meta.env)
