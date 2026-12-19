// Sign-in state and API calls against a fake oidc-client-ts and a fake fetch (no network, no real Keycloak).
import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({
  loaded: 0,
  user: null as Record<string, unknown> | null,
  silent: vi.fn(),
  redirect: vi.fn(),
  signout: vi.fn(),
}))
vi.mock('oidc-client-ts', () => {
  h.loaded++
  return {
    WebStorageStateStore: class {},
    UserManager: class {
      events = { addSilentRenewError() {}, addAccessTokenExpired() {} }
      getUser = async () => h.user
      removeUser = async () => void (h.user = null)
      signinSilent = () => h.silent()
      signinRedirect = (a: unknown) => h.redirect(a)
      signoutRedirect = (a: unknown) => h.signout(a)
    },
  }
})

const store: Record<string, string> = {}
const KEY = 'oidc.user:https://keycloak.lant.rip/realms/cary-explorer:cary-explorer-frontend'
const mk = (token: string, over: Record<string, unknown> = {}) => ({ access_token: token, id_token: 'idt', expired: false, profile: { name: 'Ann' }, ...over })
const json = (status: number, body: unknown = {}) => new Response(JSON.stringify(body), { status })
let fetchMock: ReturnType<typeof vi.fn>

async function setup(signedIn = true) {
  vi.resetModules()
  h.loaded = 0
  vi.stubEnv('VITE_API_URL', '/')
  if (signedIn) store[KEY] = '{}'
  const auth = await import('../src/features/auth/authStore')
  const api = await import('../src/features/auth/api')
  return { auth, api }
}

beforeEach(() => {
  for (const k of Object.keys(store)) delete store[k]
  h.user = mk('t1')
  h.silent.mockReset()
  h.redirect.mockReset()
  h.signout.mockReset()
  fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
  vi.stubGlobal('window', {
    location: { origin: 'https://cary.test', pathname: '/map', search: '?a=1', hash: '#h', href: 'https://cary.test/map?a=1#h' },
    sessionStorage: { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => void (store[k] = v), removeItem: (k: string) => void delete store[k] },
    addEventListener() {},
  })
})

describe('startup', () => {
  it('does not load the library without a stored sign-in', async () => {
    const { auth } = await setup(false)
    await auth.startAuth()
    expect(h.loaded).toBe(0)
    expect(auth.useAuthStore.getState().status).toBe('signedOut')
  })
  it('does nothing when sign-in is off', async () => {
    vi.resetModules()
    vi.stubEnv('VITE_API_URL', '')
    store[KEY] = '{}'
    const auth = await import('../src/features/auth/authStore')
    await auth.startAuth()
    expect(h.loaded).toBe(0)
  })
  it('keeps the profile name and takes only the admin flag from /api/me', async () => {
    fetchMock.mockResolvedValue(json(200, { username: 'ann', isAdmin: true }))
    const { auth } = await setup()
    await auth.startAuth()
    expect(auth.useAuthStore.getState()).toMatchObject({ status: 'signedIn', username: 'Ann', isAdmin: true })
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('/api/me')
    expect(init.headers.get('Authorization')).toBe('Bearer t1')
    expect(init.redirect).toBe('error')
  })
  it('stays signed in with the profile name when /api/me fails', async () => {
    fetchMock.mockResolvedValue(json(500))
    const { auth } = await setup()
    await auth.startAuth()
    expect(auth.useAuthStore.getState()).toMatchObject({ status: 'signedIn', username: 'Ann', isAdmin: false })
  })
})

describe('apiFetch', () => {
  it('rejects paths outside /api/', async () => {
    const { api } = await setup(false)
    await expect(api.apiFetch('/data/places.json')).rejects.toThrow()
    await expect(api.apiFetch('https://evil.test/api/x')).rejects.toThrow()
    expect(fetchMock).not.toHaveBeenCalled()
  })
  it('sends no header when signed out', async () => {
    fetchMock.mockResolvedValue(json(200))
    const { api } = await setup(false)
    await api.apiFetch('/api/places')
    expect(fetchMock.mock.calls[0][1].headers.has('Authorization')).toBe(false)
  })
  async function signedIn() {
    fetchMock.mockResolvedValueOnce(json(200, { username: 'ann', isAdmin: false }))
    const s = await setup()
    await s.auth.startAuth()
    fetchMock.mockReset()
    return s
  }
  it('renews once for several simultaneous 401s, then retries each once', async () => {
    const { api } = await signedIn()
    h.silent.mockImplementation(async () => ((h.user = mk('t2')), h.user))
    fetchMock.mockImplementation(async (_u: string, init: RequestInit) =>
      (init.headers as Headers).get('Authorization') === 'Bearer t2' ? json(200) : json(401),
    )
    const rs = await Promise.all([api.apiFetch('/api/a'), api.apiFetch('/api/b'), api.apiFetch('/api/c')])
    expect(rs.map((r) => r.status)).toEqual([200, 200, 200])
    expect(h.silent).toHaveBeenCalledTimes(1)
    expect(fetchMock).toHaveBeenCalledTimes(6)
  })
  it('retries only once; a second 401 signs out', async () => {
    const { api, auth } = await signedIn()
    h.silent.mockImplementation(async () => ((h.user = mk('t2')), h.user))
    fetchMock.mockImplementation(async () => json(401))
    const r = await api.apiFetch('/api/a')
    expect(r.status).toBe(401)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(auth.useAuthStore.getState()).toMatchObject({ status: 'signedOut', message: auth.MSG_ENDED })
  })
  it('a network blip during renewal does not sign anyone out while the token is valid', async () => {
    const { api, auth } = await signedIn()
    h.silent.mockRejectedValue(new TypeError('network'))
    fetchMock.mockResolvedValue(json(401))
    expect((await api.apiFetch('/api/a')).status).toBe(401)
    expect(auth.useAuthStore.getState().status).toBe('signedIn')
  })
  it('a refused refresh (invalid_grant) signs out', async () => {
    const { api, auth } = await signedIn()
    h.silent.mockRejectedValue({ error: 'invalid_grant' })
    fetchMock.mockResolvedValue(json(401))
    await api.apiFetch('/api/a')
    expect(auth.useAuthStore.getState()).toMatchObject({ status: 'signedOut', message: auth.MSG_ENDED })
  })
  it('an expired token with no refresh token signs out', async () => {
    const { api, auth } = await signedIn()
    h.user = mk('t1', { expired: true })
    h.silent.mockRejectedValue(new TypeError('network'))
    fetchMock.mockResolvedValue(json(200))
    await api.apiFetch('/api/a')
    expect(auth.useAuthStore.getState().status).toBe('signedOut')
  })
  it('after sleep (expired, refresh token, no network) stays signed in and throws instead of sending without a token', async () => {
    const { api, auth } = await signedIn()
    h.user = mk('t1', { expired: true, refresh_token: 'r' })
    h.silent.mockRejectedValue(new TypeError('network'))
    await expect(api.apiFetch('/api/a')).rejects.toThrow('Sign-in could not be refreshed')
    expect(fetchMock).not.toHaveBeenCalled()
    expect(auth.useAuthStore.getState().status).toBe('signedIn')
  })
  it('startup with an expired token and no network shows signed in, not admin', async () => {
    h.user = mk('t1', { expired: true, refresh_token: 'r' })
    h.silent.mockRejectedValue(new TypeError('network'))
    const { auth } = await setup()
    await auth.startAuth()
    expect(auth.useAuthStore.getState()).toMatchObject({ status: 'signedIn', username: 'Ann', isAdmin: false })
  })
})

describe('actions', () => {
  it('signIn saves the current page as the return address', async () => {
    const { auth } = await setup(false)
    await auth.signIn()
    expect(h.redirect).toHaveBeenCalledOnce()
    expect(store['cary.signin.return']).toBe('/map?a=1#h')
    expect(auth.useAuthStore.getState().status).toBe('redirecting')
    auth.onPageShow(true)
    expect(auth.useAuthStore.getState().status).toBe('signedOut')
  })
  it('signIn falls back with a message when Keycloak cannot be reached', async () => {
    const { auth } = await setup(false)
    h.redirect.mockRejectedValue(new Error('metadata'))
    await auth.signIn()
    expect(auth.useAuthStore.getState()).toMatchObject({ status: 'signedOut', message: auth.MSG_UNAVAILABLE })
  })
  it('signOut ends the local sign-in even when the service cannot be reached', async () => {
    const { auth } = await setup()
    h.signout.mockRejectedValue(new Error('down'))
    await auth.signOut()
    expect(h.user).toBeNull()
    expect(auth.useAuthStore.getState()).toMatchObject({ status: 'signedOut', message: auth.MSG_SIGNOUT_FAILED })
  })
  it('signOut sends the id token hint and the return address', async () => {
    const { auth } = await setup()
    await auth.signOut()
    expect(h.signout).toHaveBeenCalledWith({ id_token_hint: 'idt', post_logout_redirect_uri: 'https://cary.test/' })
  })
})
