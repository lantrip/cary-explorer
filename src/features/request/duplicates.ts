// Finds places already on the map that look like the one being requested. Advice only; it never blocks sending.
import type { Place } from '../../types/place'
import { distanceMeters } from '../location/distance'
import type { LonLat } from './form'

export const NEAR_METERS = 2000
export const MAX_SHOWN = 3
// Words that say what a place is, not which one it is: without this "Park" would match every park.
const GENERIC = new Set(['the', 'a', 'an', 'and', 'of', 'at', 'in', 'on', 'park', 'parks', 'trail', 'trails', 'greenway', 'cary'])

/** Lower case, no accents or punctuation, no generic words, no repeats. */
export function significantWords(name: string): string[] {
  const words = name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().split(/[^\p{L}\p{N}]+/u)
  return [...new Set(words.filter((w) => w && !GENERIC.has(w)))]
}

/** 1 for the same words, below 1 when most (more than half) of the typed words are shared both ways, else 0. */
function similarity(a: string[], b: string[]): number {
  if (!a.length || !b.length) return 0
  const shared = a.filter((w) => b.includes(w)).length
  // Two or more typed words that are all in the name: "Page Walker" finds "Page-Walker Arts & History Center".
  if (a.length >= 2 && shared === a.length) return shared / b.length
  if (shared === a.length && shared === b.length) return 1
  return shared * 2 > a.length && shared * 2 >= b.length ? shared / Math.max(a.length, b.length) : 0
}

export function findDuplicates(name: string, point: LonLat | null, places: readonly Place[]): Place[] {
  const typed = significantWords(name)
  if (!typed.length) return []
  const hits: { place: Place; score: number; meters: number }[] = []
  for (const place of places) {
    const score = Math.max(...[place.name, ...place.aliases].map((n) => similarity(typed, significantWords(n))))
    const meters = point ? distanceMeters(point, place.centroid) : 0
    if (score > 0 && meters <= NEAR_METERS) hits.push({ place, score, meters })
  }
  hits.sort((x, y) => (point ? x.meters - y.meters : y.score - x.score) || y.score - x.score)
  return hits.slice(0, MAX_SHOWN).map((h) => h.place)
}
