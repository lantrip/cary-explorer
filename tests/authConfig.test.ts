import { describe, expect, it } from 'vitest'
import { readAuthConfig } from '../src/features/auth/authConfig'
import { isSameOriginPath, safeReturnPath } from '../src/features/auth/paths'
import { apiUrl } from '../src/features/auth/api'
import { privacyCopy } from '../src/features/about/privacyText'

describe('readAuthConfig', () => {
  it.each([
    ['/', ''],
    ['https://cary-api.lant.rip', 'https://cary-api.lant.rip'],
    ['https://cary-api.lant.rip/', 'https://cary-api.lant.rip'],
    ['http://localhost:8001', 'http://localhost:8001'],
    ['http://127.0.0.1:8001/', 'http://127.0.0.1:8001'],
  ])('accepts VITE_API_URL %s', (raw, base) => {
    expect(readAuthConfig({ VITE_API_URL: raw })?.apiBase).toBe(base)
  })
  it.each([undefined, '', '  ', 'api', '//evil.test', 'http://example.com', 'ftp://x.test', 'javascript:alert(1)', 'https://u:p@x.test', 'https://x.test/?a=1'])(
    'turns sign-in off for VITE_API_URL %s',
    (raw) => {
      expect(readAuthConfig({ VITE_API_URL: raw })).toBeNull()
    },
  )
  it('applies defaults and checks the sign-out path', () => {
    const c = readAuthConfig({ VITE_API_URL: '/' })
    expect(c).toMatchObject({ authority: 'https://keycloak.lant.rip/realms/cary-explorer', clientId: 'cary-explorer-frontend', signOutPath: '/' })
    expect(readAuthConfig({ VITE_API_URL: '/', VITE_SIGN_OUT_PATH: '/oauth2/logout' })?.signOutPath).toBe('/oauth2/logout')
    expect(readAuthConfig({ VITE_API_URL: '/', VITE_SIGN_OUT_PATH: '//evil.test' })?.signOutPath).toBe('/')
    expect(readAuthConfig({ VITE_API_URL: '/', VITE_SIGN_OUT_PATH: 'https://evil.test' })?.signOutPath).toBe('/')
  })
  it('turns sign-in off for an insecure authority', () => {
    expect(readAuthConfig({ VITE_API_URL: '/', VITE_OIDC_AUTHORITY: 'http://keycloak.example.com/realms/x' })).toBeNull()
  })
})

describe('return address', () => {
  it.each([
    ['/', '/'],
    ['/map?place=a#x', '/map?place=a#x'],
    ['//evil.test', '/'],
    ['/\\evil.test', '/'],
    ['https://evil.test/', '/'],
    ['javascript:alert(1)', '/'],
    ['/auth/callback', '/'],
    ['/auth/callback?code=1', '/'],
    ['/map?q=a//b', '/map?q=a//b'],
    ['/\\evil', '/'],
    ['evil', '/'],
    [undefined, '/'],
    [42, '/'],
    ['/map\n', '/'],
  ])('%s -> %s', (raw, out) => {
    expect(safeReturnPath(raw)).toBe(out)
  })
  it('isSameOriginPath allows /auth paths (only return addresses exclude them)', () => {
    expect(isSameOriginPath('/oauth2/logout')).toBe(true)
  })
})

describe('apiUrl', () => {
  it('joins only /api/ paths', () => {
    expect(apiUrl('', '/api/me')).toBe('/api/me')
    expect(apiUrl('https://a.test', '/api/me')).toBe('https://a.test/api/me')
    for (const p of ['/me', 'api/me', 'https://evil.test/api/', '//evil.test/api/x', '/api', '/api/../x', '/api/\\x']) expect(apiUrl('', p), p).toBeNull()
  })
})

describe('privacy text', () => {
  it('is word for word the old text when sign-in is off', () => {
    const c = privacyCopy(false)
    expect(c.first).toBe('There are no accounts, no cookies and no analytics or advertising trackers.')
    expect(c.savesNothing).toBe('The app saves nothing else in your browser.')
    expect(c.account).toBeNull()
    expect(c.homePoint).toBe('There are no accounts or ads. Places you save stay on your own device.')
  })
  it('explains the sign-in when it is on', () => {
    const c = privacyCopy(true)
    expect(c.first).toContain('this app sets no cookies')
    expect(c.account).toContain('Keycloak')
    expect(c.savesNothing).toContain('Apart from a sign-in')
  })
})
