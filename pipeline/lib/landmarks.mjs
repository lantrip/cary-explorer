// Town of Cary historic landmarks: pure helpers for `history` places. Photos, notes and SSN fields are never read or kept.

/** The only source properties these helpers read; Picture, Notes and SSN are not in this list on purpose. */
export const LANDMARK_FIELDS = ['OBJECTID', 'PropertyNa', 'FullAddres', 'BuiltDate', 'Designated', 'url']
/** The Town's landmarks page, used when a record has no usable page of its own. */
export const LANDMARKS_URL = 'https://www.carync.gov/services-publications/historic-preservation/historic-landmarks'
export const LANDMARK_DESCRIPTION_MAX = 280

import { haversineM } from './geo.mjs'

const clean = (v) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim().replace(/\s+/g, ' ') : '')

const ENTITIES = { amp: '&', nbsp: ' ', quot: '"', apos: "'", '#39': "'" }
/** The few HTML entities the layer can carry; anything else is left as it is. */
const decodeEntities = (s) => s.replace(/&(amp|nbsp|quot|apos|#39);/g, (_, e) => ENTITIES[e])

/** "Cary Arts Center<br>(former Cary High School)" -> "Cary Arts Center (former Cary High School)". */
export function landmarkName(v) {
  return clean(typeof v === 'string' ? decodeEntities(v.replace(/<[^>]*>/g, ' ')) : '')
}

/** The record's own carync.gov page (https only, fragment dropped), else the landmarks page. */
export function landmarkUrl(v) {
  const s = clean(v)
  try {
    const u = new URL(s)
    if (u.protocol === 'https:' && (u.hostname === 'carync.gov' || u.hostname === 'www.carync.gov')) {
      u.hash = ''
      return u.toString()
    }
  } catch {
    // fall through to the generic page
  }
  return LANDMARKS_URL
}

/** Our own sentence: "Town of Cary historic landmark, designated in 2008. Built c. 1830." Missing parts are left out. */
export function landmarkDescription({ designated, built }) {
  const year = clean(designated)
  const when = clean(built).replace(/[.\s]+$/, '')
  const head = `Town of Cary historic landmark${/^\d{4}$/.test(year) ? `, designated in ${year}` : ''}.`
  const text = when ? `${head} Built ${when}.` : head
  return text.length <= LANDMARK_DESCRIPTION_MAX ? text : `${text.slice(0, LANDMARK_DESCRIPTION_MAX - 1).replace(/\s+\S*$/, '')}…`
}

/** Landmarks from the layer: { landmarks, skipped }. One per OBJECTID (first wins); features with no id, name or point are skipped. */
export function groupLandmarks(features) {
  const seen = new Set()
  const landmarks = []
  let skipped = 0
  for (const f of features) {
    const p = f.properties ?? {}
    const id = p.OBJECTID
    const name = landmarkName(p.PropertyNa)
    const pt = f.geometry?.coordinates
    if (id === undefined || id === null || id === '' || !name || !Array.isArray(pt) || pt.length < 2 || seen.has(String(id))) {
      skipped++
      continue
    }
    seen.add(String(id))
    const address = clean(p.FullAddres)
    landmarks.push({
      id: String(id),
      name,
      address: address && !/^0\s/.test(address) ? address : undefined,
      description: landmarkDescription({ designated: p.Designated, built: p.BuiltDate }),
      url: landmarkUrl(p.url),
      pt: [pt[0], pt[1]],
    })
  }
  return { landmarks, skipped }
}

const GENERIC = new Set(['cary', 'town', 'the', 'of', 'and', 'house', 'hotel', 'cemetery', 'graveyard', 'park', 'center', 'centre', 'church', 'former', 'school', 'high', 'store', 'hall', 'a', 'k', 'aka'])
export const DUPLICATE_RADIUS_M = 50

/** Lower-case name words, without the generic ones ("cemetery", "house", "cary" ...). */
export function significantTokens(name) {
  return new Set(String(name ?? '').toLowerCase().split(/[^a-z]+/).filter((t) => t && !GENERIC.has(t)))
}

const within = (small, big) => [...small].every((t) => big.has(t))
/** The names match when their significant words are equal, or the smaller set (at least two words, e.g. "Page-Walker") sits inside the other; one shared word like "Jones" is not enough. */
const covers = (a, b) => {
  if (a.size === 0 || b.size === 0) return false
  if (a.size === b.size) return within(a, b)
  const [small, big] = a.size < b.size ? [a, b] : [b, a]
  return small.size >= 2 && within(small, big)
}

/** True when an existing place lies within 50 m and its name matches the landmark's significant words (see `covers`), so the landmark would be a second card for it. */
export function duplicatesExisting(landmark, places) {
  const mine = significantTokens(landmark.name)
  if (mine.size === 0) return false
  return places.some((p) => haversineM(landmark.pt, p.centroid) <= DUPLICATE_RADIUS_M && covers(mine, significantTokens(p.name)))
}
