// Neighbourhood search (`artifacts.neighborhoods`): lenient parse, lazy shared load, and name matching. No map layer.
import { useEffect, useState } from 'react'
import { fetchBoundedJson } from '../../lib/boundedJson'
import { isRecord } from '../../lib/guards'
import { getRelease } from '../places/release'
import { normalizeText } from '../search/intent'

export interface Neighborhood {
  id: string
  name: string
  /** [minLon, minLat, maxLon, maxLat] */
  bbox: [number, number, number, number]
  /** [lon, lat] */
  point: [number, number]
}

export const NEIGHBORHOODS_MAX_BYTES = 512 * 1024
export const NEIGHBORHOOD_MAX_RESULTS = 3

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const numbers = (v: unknown, n: number): number[] | null =>
  Array.isArray(v) && v.length === n && v.every(finite) ? (v as number[]) : null

/** Lenient parse: invalid entries are dropped, duplicate ids keep the first, never throws. */
export function parseNeighborhoods(raw: unknown): Neighborhood[] {
  if (!isRecord(raw) || !Array.isArray(raw.neighborhoods)) return []
  const out: Neighborhood[] = []
  const seen = new Set<string>()
  for (const n of raw.neighborhoods) {
    if (!isRecord(n)) continue
    const { id, name } = n
    if (typeof id !== 'string' || !id || seen.has(id) || typeof name !== 'string' || !name.trim()) continue
    const bbox = numbers(n.bbox, 4)
    const point = numbers(n.point, 2)
    if (!bbox || !point) continue
    const [minLon, minLat, maxLon, maxLat] = bbox
    if (minLon > maxLon || minLat > maxLat) continue
    if (Math.abs(minLat) > 90 || Math.abs(maxLat) > 90 || Math.abs(minLon) > 180 || Math.abs(maxLon) > 180) continue
    seen.add(id)
    out.push({ id, name: name.trim(), bbox: [minLon, minLat, maxLon, maxLat], point: [point[0], point[1]] })
  }
  return out
}

/**
 * Up to `limit` neighbourhoods whose name starts with the query or has a word that does.
 * Whole-name prefix matches come first; ties keep the artifact's (name) order.
 */
export function matchNeighborhoods(
  query: string,
  hoods: readonly Neighborhood[],
  limit = NEIGHBORHOOD_MAX_RESULTS,
): Neighborhood[] {
  const q = normalizeText(query)
  if (!q) return []
  const prefix: Neighborhood[] = []
  const word: Neighborhood[] = []
  for (const h of hoods) {
    const name = normalizeText(h.name)
    if (name.startsWith(q)) prefix.push(h)
    else if (name.split(' ').some((_, i, words) => words.slice(i).join(' ').startsWith(q))) word.push(h)
  }
  return [...prefix, ...word].slice(0, Math.max(0, limit))
}

let shared: Promise<Neighborhood[]> | null = null

/** One fetch per page; a release without the artifact gives []. Any failure also gives [] (and retries next time). */
export function getNeighborhoods(): Promise<Neighborhood[]> {
  shared ??= getRelease()
    .then(async (release) => {
      if (!release.neighborhoodsUrl) return []
      return parseNeighborhoods(
        await fetchBoundedJson(release.neighborhoodsUrl, {
          signal: new AbortController().signal,
          maxBytes: NEIGHBORHOODS_MAX_BYTES,
          label: 'Neighbourhoods',
          budgetMessage: 'Neighbourhoods exceed the download budget.',
        }),
      )
    })
    .catch(() => {
      shared = null
      return []
    })
  return shared
}

/** Test helper: forgets the shared load. */
export function resetNeighborhoods() {
  shared = null
}

/** Loads on first use when `enabled` (the first search input); [] until then and on any failure. */
export function useNeighborhoods(enabled: boolean): Neighborhood[] {
  const [hoods, setHoods] = useState<Neighborhood[]>([])
  useEffect(() => {
    if (!enabled) return
    let live = true
    void getNeighborhoods().then((h) => live && setHoods(h))
    return () => {
      live = false
    }
  }, [enabled])
  return hoods
}
