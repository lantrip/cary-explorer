// The request form's data, limits, checks and the JSON it sends. Pure, so it is tested in Node.
export type Kind = 'place' | 'business'
export type LonLat = [number, number]

export interface Draft {
  kind: Kind
  title: string
  category: string
  address: string
  website: string
  description: string
  reason: string
  contactName: string
  contactEmail: string
  point: LonLat | null
}

export const EMPTY_DRAFT: Draft = {
  kind: 'place',
  title: '',
  category: '',
  address: '',
  website: '',
  description: '',
  reason: '',
  contactName: '',
  contactEmail: '',
  point: null,
}

// Same limits as the server (server/submissions/serializers.py).
export const LIMITS = { title: 120, category: 60, address: 200, website: 300, description: 1000, reason: 500, contactName: 100, contactEmail: 254 }
export const LON_RANGE = [-79.1, -78.1] as const
export const LAT_RANGE = [35.4, 36.2] as const

export const CATEGORIES: Record<Kind, string[]> = {
  place: ['Park or trail', 'Nature', 'History', 'Arts and culture', 'Community', 'Other'],
  business: ['Food and drink', 'Shop', 'Service', 'Fitness', 'Arts and entertainment', 'Other'],
}

/** Only the exact text "false" turns the sign-in requirement off. */
export const parseNeedsSignIn = (raw: string | undefined) => raw !== 'false'

export const MSG_OUTSIDE = 'That point is outside the area we cover.'

export function inCoverage(p: readonly number[]): boolean {
  const [lon, lat] = p
  return Number.isFinite(lon) && Number.isFinite(lat) && lon >= LON_RANGE[0] && lon <= LON_RANGE[1] && lat >= LAT_RANGE[0] && lat <= LAT_RANGE[1]
}

/** "example.com" becomes "https://example.com"; anything that already has a scheme is left alone. */
export function normaliseWebsite(v: string): string {
  const t = v.trim()
  return t && !/^[a-z][a-z0-9+.-]*:/i.test(t) && /^[^\s/]+\.[^\s/]+/.test(t) ? `https://${t}` : t
}

export type FieldName = 'kind' | 'title' | 'category' | 'address' | 'point' | 'website' | 'description' | 'reason' | 'contactName' | 'contactEmail'
export type Errors = Partial<Record<FieldName, string>>
export const fieldId = (name: FieldName) => `req-${name}`
/** Top to bottom on screen, so "the first wrong field" is the highest one. */
export const FIELD_ORDER: FieldName[] = ['kind', 'title', 'category', 'address', 'point', 'website', 'description', 'reason', 'contactName', 'contactEmail']

const tooLong = (n: number) => `Please use ${n} characters or fewer.`
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function validWebsite(v: string): boolean {
  try {
    const u = new URL(v)
    return u.protocol === 'https:' && !u.username && !u.password && u.hostname.includes('.')
  } catch {
    return false
  }
}

export function validate(d: Draft): Errors {
  const e: Errors = {}
  const t = (s: string) => s.trim()
  if (!t(d.title)) e.title = 'Please give the name.'
  else if (t(d.title).length > LIMITS.title) e.title = tooLong(LIMITS.title)
  if (d.category && !CATEGORIES[d.kind].includes(d.category)) e.category = 'Please pick one from the list.'
  if (!t(d.address) && !d.point) e.address = 'Please give an address, or add a point on the map.'
  else if (t(d.address).length > LIMITS.address) e.address = tooLong(LIMITS.address)
  if (d.point && !inCoverage(d.point)) e.point = MSG_OUTSIDE
  const site = normaliseWebsite(d.website)
  if (site && site.length > LIMITS.website) e.website = tooLong(LIMITS.website)
  else if (site && !validWebsite(site)) e.website = 'Please give a web address that starts with https://.'
  if (!t(d.description)) e.description = 'Please describe it in a few words.'
  else if (t(d.description).length > LIMITS.description) e.description = tooLong(LIMITS.description)
  if (t(d.reason).length > LIMITS.reason) e.reason = tooLong(LIMITS.reason)
  if (t(d.contactName).length > LIMITS.contactName) e.contactName = tooLong(LIMITS.contactName)
  const mail = t(d.contactEmail)
  if (!mail) e.contactEmail = 'Please give your email so the team can reach you.'
  else if (mail.length > LIMITS.contactEmail || !EMAIL.test(mail)) e.contactEmail = 'Please give a valid email address.'
  return e
}

/** The body for POST /api/submissions: trimmed values, empty optional fields left out. */
export function buildPayload(d: Draft, honeypot = ''): Record<string, unknown> {
  const out: Record<string, unknown> = {
    kind: d.kind,
    title: d.title.trim(),
    description: d.description.trim(),
    contactEmail: d.contactEmail.trim(),
  }
  const optional: [string, string][] = [
    ['category', d.category],
    ['address', d.address],
    ['website', normaliseWebsite(d.website)],
    ['reason', d.reason],
    ['contactName', d.contactName],
    ['company_fax', honeypot],
  ]
  for (const [k, v] of optional) if (v.trim()) out[k] = v.trim()
  if (d.point) {
    out.lon = d.point[0]
    out.lat = d.point[1]
  }
  return out
}
