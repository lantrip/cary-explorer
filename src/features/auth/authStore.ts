// Sign-in state and actions. Holds names and messages only, never tokens; the library keeps those in session storage.
import { create } from 'zustand'
import type { User, UserManager } from 'oidc-client-ts'
import { authConfig, type AuthConfig } from './authConfig'
import { hasStoredUser, loadManager } from './oidcClient'
import { runCallback } from './callback'
import { apiFetch } from './api'

export type AuthStatus = 'signedOut' | 'redirecting' | 'signedIn'
interface AuthState {
  status: AuthStatus
  username: string | null
  isAdmin: boolean
  message: string | null
}

const RETURN_KEY = 'cary.signin.return'
export const MSG_UNAVAILABLE = 'Sign-in is not available right now. Please try again later.'
export const MSG_ENDED = 'Your sign-in has ended. Please sign in again.'
export const MSG_SIGNOUT_FAILED = 'You are signed out here, but the sign-in service could not be reached.'

const SIGNED_OUT: AuthState = { status: 'signedOut', username: null, isAdmin: false, message: null }
export const useAuthStore = create<AuthState>(() => SIGNED_OUT)
const set = useAuthStore.setState

const cfg = (): AuthConfig => {
  if (!authConfig) throw new Error('Sign-in is off')
  return authConfig
}
let wired: UserManager | null = null
async function manager(): Promise<UserManager> {
  const m = await loadManager(cfg())
  if (wired !== m) {
    wired = m
    // A refused refresh ends the sign-in; a network blip does not, as long as the token is still valid.
    m.events.addSilentRenewError((e) => void (isRefused(e) && ended()))
    m.events.addAccessTokenExpired(() => void renewToken())
  }
  return m
}

export const isRefused = (e: unknown) => (e as { error?: string } | null)?.error === 'invalid_grant'

async function ended(message: string | null = MSG_ENDED) {
  set({ ...SIGNED_OUT, message })
  try {
    await (await manager()).removeUser()
  } catch {
    // Nothing more to clear.
  }
}

let renewing: Promise<string | null> | null = null
/** Renews the token once, shared by all callers waiting at the same time. Returns the new token, or null. */
export function renewToken(): Promise<string | null> {
  renewing ??= doRenew().finally(() => (renewing = null))
  return renewing
}
async function doRenew(): Promise<string | null> {
  const m = await manager()
  try {
    return (await m.signinSilent())?.access_token ?? null
  } catch (e) {
    const user = await m.getUser().catch(() => null)
    // A network error never ends the sign-in (people wake laptops before the network is back); the next call tries again.
    if (isRefused(e) || !user || (user.expired && !user.refresh_token)) await ended()
    return null
  }
}

/** The token to send, or null when signed out. Loads nothing for visitors who are not signed in. */
export async function getAccessToken(): Promise<string | null> {
  if (useAuthStore.getState().status !== 'signedIn') return null
  const user = await (await manager()).getUser()
  if (user && !user.expired) return user.access_token
  const fresh = await renewToken()
  if (!fresh && useAuthStore.getState().status === 'signedIn') throw new Error('Sign-in could not be refreshed')
  return fresh
}

export function sessionEnded() {
  return ended()
}

// The name stays the profile name: taking the server's username would make it change on screen.
const profileName = (u: User) => u.profile.name ?? u.profile.preferred_username ?? u.profile.email ?? 'you'

async function adopt(user: User) {
  set({ status: 'signedIn', username: profileName(user), isAdmin: false })
  try {
    const res = await apiFetch('/api/me')
    // A 401 has already ended the sign-in; any other failure keeps the profile name.
    if (!res.ok) return
    const me = (await res.json()) as { username?: unknown; isAdmin?: unknown }
    if (useAuthStore.getState().status !== 'signedIn') return
    set({ isAdmin: me.isAdmin === true })
  } catch {
    // Keep the profile name and no admin rights.
  }
}

export async function startAuth() {
  const c = authConfig
  if (!c || typeof window === 'undefined') return
  window.addEventListener('pageshow', (e) => onPageShow(e.persisted))
  if (useAuthStore.getState().status === 'signedIn' || !hasStoredUser(window.sessionStorage, c)) return
  try {
    const m = await manager()
    let user = await m.getUser()
    if (user?.expired) {
      await renewToken()
      user = await m.getUser()
    }
    // Offline with an expired token still shows signed in; the next API call retries the renewal.
    if (user) await adopt(user)
  } catch {
    // Stay signed out; the person can sign in again.
  }
}

/** Coming back with Back from the sign-in page leaves the page frozen as "redirecting". */
export function onPageShow(persisted: boolean) {
  if (persisted && useAuthStore.getState().status === 'redirecting') set({ status: 'signedOut' })
}

export async function signIn() {
  set({ status: 'redirecting', message: null })
  try {
    const m = await manager()
    const { pathname, search, hash } = window.location
    try {
      window.sessionStorage.setItem(RETURN_KEY, pathname + search + hash)
    } catch {
      // Blocked storage: the person comes back to the welcome page.
    }
    await m.signinRedirect()
  } catch {
    set({ ...SIGNED_OUT, message: MSG_UNAVAILABLE })
  }
}

export async function signOut() {
  let idToken: string | undefined
  try {
    const m = await manager()
    idToken = (await m.getUser())?.id_token
    await m.removeUser()
    set(SIGNED_OUT)
    await m.signoutRedirect({ id_token_hint: idToken, post_logout_redirect_uri: window.location.origin + cfg().signOutPath })
  } catch {
    set({ ...SIGNED_OUT, message: MSG_SIGNOUT_FAILED })
  }
}

/** Runs on /auth/callback before React renders; the outcome lands in the store. */
export async function finishCallback(): Promise<void> {
  const r = await runCallback<User>({
    href: window.location.href,
    replace: (url) => window.history.replaceState(null, '', url),
    exchange: async (href) => (await manager()).signinRedirectCallback(href),
    takeReturn: () => {
      try {
        const v = window.sessionStorage.getItem(RETURN_KEY)
        window.sessionStorage.removeItem(RETURN_KEY)
        return v
      } catch {
        return null
      }
    },
  })
  if (r.result) void adopt(r.result)
  else set({ message: r.message })
}
