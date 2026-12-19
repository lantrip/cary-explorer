// The one way the app calls its own API: only /api/ paths, a short timeout, and the token goes nowhere else.
import { authConfig } from './authConfig'
import { getAccessToken, renewToken, sessionEnded } from './authStore'

const TIMEOUT_MS = 15_000

/** Joins an /api/ path to the API address, or returns null for anything else. */
export function apiUrl(base: string, path: string): string | null {
  if (!path.startsWith('/api/') || path.includes('\\') || path.split('/').includes('..')) return null
  return base + path
}

export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const url = authConfig ? apiUrl(authConfig.apiBase, path) : null
  if (url === null) throw new Error('Not an API path')
  const send = (token: string | null) => {
    const headers = new Headers(init.headers)
    if (token) headers.set('Authorization', `Bearer ${token}`)
    const timeout = AbortSignal.timeout(TIMEOUT_MS)
    return fetch(url, { ...init, headers, redirect: 'error', signal: init.signal ? AbortSignal.any([init.signal, timeout]) : timeout })
  }
  const token = await getAccessToken()
  const res = await send(token)
  if (res.status !== 401 || !token) return res
  const fresh = await renewToken()
  if (!fresh) return res
  const retry = await send(fresh)
  if (retry.status === 401) await sessionEnded()
  return retry
}
