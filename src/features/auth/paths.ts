// Pure checks for same-origin paths, so a sign-in can never send someone to another site.
export const CALLBACK_PATH = '/auth/callback'

/** A path on this site: one leading slash (a leading `//` names another host) and no backslash. */
export function isSameOriginPath(p: unknown): p is string {
  return typeof p === 'string' && p.startsWith('/') && !p.startsWith('//') && !p.includes('\\') && ![...p].some((c) => c.charCodeAt(0) < 32)
}

/** Where to send someone after sign-in: their own page, never an /auth/ page, otherwise the welcome page. */
export function safeReturnPath(p: unknown): string {
  return isSameOriginPath(p) && !p.startsWith('/auth/') && p !== '/auth' ? p : '/'
}
