// Saving and restoring the unsent form across the sign-in redirect. Stored data is untrusted: only known fields, cut to their limits.
import { CATEGORIES, EMPTY_DRAFT, LIMITS, inCoverage, type Draft, type LonLat } from './form'

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
const MAX_STORED = 10_000
const TEXT = ['title', 'address', 'website', 'description', 'reason', 'contactName', 'contactEmail'] as const

export function parseDraft(raw: string | null): Draft | null {
  if (!raw || raw.length > MAX_STORED) return null
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return null
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null
  const o = data as Record<string, unknown>
  const draft: Draft = { ...EMPTY_DRAFT }
  if (o.kind === 'business') draft.kind = 'business'
  for (const k of TEXT) if (typeof o[k] === 'string') draft[k] = o[k].slice(0, LIMITS[k])
  if (typeof o.category === 'string' && CATEGORIES[draft.kind].includes(o.category)) draft.category = o.category
  const p = o.point
  if (Array.isArray(p) && p.length === 2 && typeof p[0] === 'number' && typeof p[1] === 'number' && inCoverage(p)) draft.point = [p[0], p[1]] as LonLat
  return draft
}

export function saveDraft(store: Store, key: string, draft: Draft): void {
  try {
    store.setItem(key, JSON.stringify(draft))
  } catch {
    // Blocked storage: the person signs in and starts the form again.
  }
}

/** Reads the saved copy and deletes it at once, whatever it held. */
export function takeDraft(store: Store, key: string): Draft | null {
  try {
    const raw = store.getItem(key)
    store.removeItem(key)
    return parseDraft(raw)
  } catch {
    return null
  }
}
