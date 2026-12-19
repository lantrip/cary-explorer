// Loads oidc-client-ts on demand, so visitors who never sign in never download it.
import type { UserManager } from 'oidc-client-ts'
import { CALLBACK_PATH } from './paths'
import type { AuthConfig } from './authConfig'

export const userKey = (c: AuthConfig) => `oidc.user:${c.authority}:${c.clientId}`

/** True when this tab already holds a sign-in for this authority and client. */
export function hasStoredUser(storage: Pick<Storage, 'getItem'> | undefined, c: AuthConfig): boolean {
  try {
    return !!storage && storage.getItem(userKey(c)) !== null
  } catch {
    return false
  }
}

let pending: Promise<UserManager> | null = null

export function loadManager(c: AuthConfig): Promise<UserManager> {
  pending ??= import('oidc-client-ts').then(({ UserManager, WebStorageStateStore }) => {
    // Both stores in session storage: the sign-in and its pending state end with the tab.
    const store = () => new WebStorageStateStore({ store: window.sessionStorage })
    return new UserManager({
      authority: c.authority,
      client_id: c.clientId,
      redirect_uri: window.location.origin + CALLBACK_PATH,
      response_type: 'code',
      scope: 'openid profile email',
      automaticSilentRenew: true,
      monitorSession: false,
      userStore: store(),
      stateStore: store(),
    })
  })
  // A failed download must be retryable.
  pending.catch(() => (pending = null))
  return pending
}
