// Featured place by date (`artifacts.featured`): lenient parse, Eastern-time day, and the active entry. Never throws into the UI.
import { useEffect, useState } from 'react'
import { fetchBoundedJson } from '../../lib/boundedJson'
import { isRecord } from '../../lib/guards'
import { getRelease } from '../places/release'

export interface FeaturedEntry {
  placeId: string
  /** First day, YYYY-MM-DD (inclusive). */
  start: string
  /** Last day, YYYY-MM-DD (inclusive). */
  end: string
  note?: string
  /** Sheet row number; breaks ties between entries with the same start. */
  row: number
}

export const FEATURED_MAX_BYTES = 16 * 1024

const DAY = /^\d{4}-\d{2}-\d{2}$/

/** Lenient parse: malformed entries are dropped, never throws. */
export function parseFeatured(raw: unknown): FeaturedEntry[] {
  if (!isRecord(raw) || !Array.isArray(raw.entries)) return []
  const out: FeaturedEntry[] = []
  for (const e of raw.entries) {
    if (!isRecord(e)) continue
    const { placeId, start, end, note, row } = e
    if (typeof placeId !== 'string' || !placeId) continue
    if (typeof start !== 'string' || !DAY.test(start) || typeof end !== 'string' || !DAY.test(end)) continue
    if (start > end) continue
    if (typeof row !== 'number' || !Number.isFinite(row)) continue
    const text = typeof note === 'string' ? note.trim() : ''
    out.push({ placeId, start, end, row, ...(text ? { note: text } : {}) })
  }
  return out
}

const easternDay = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/New_York',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

/** Today's date in New York as YYYY-MM-DD. */
export function easternToday(now: Date = new Date()): string {
  return easternDay.format(now)
}

const easternParts = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/New_York',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

/** The date (YYYY-MM-DD) and 24-hour time (HH:MM) in New York right now (or at `now`). */
export function easternNow(now: Date = new Date()): { date: string; time: string } {
  const parts: Record<string, string> = {}
  for (const p of easternParts.formatToParts(now)) parts[p.type] = p.value
  // Some engines write midnight as "24" even with h23.
  const hour = parts.hour === '24' ? '00' : parts.hour
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${hour}:${parts.minute}` }
}

/** The entry whose days include `today`; the newest start wins, a tie goes to the higher row. */
export function activeFeatured(entries: readonly FeaturedEntry[], today: string): FeaturedEntry | null {
  let best: FeaturedEntry | null = null
  for (const e of entries) {
    if (e.start > today || today > e.end) continue
    if (!best || e.start > best.start || (e.start === best.start && e.row > best.row)) best = e
  }
  return best
}

let shared: Promise<FeaturedEntry[]> | null = null

/** One fetch per page; a release without the artifact gives []. Any failure also gives [] (and retries next time). */
export function getFeatured(): Promise<FeaturedEntry[]> {
  shared ??= getRelease()
    .then(async (release) => {
      if (!release.featuredUrl) return []
      return parseFeatured(
        await fetchBoundedJson(release.featuredUrl, {
          signal: new AbortController().signal,
          maxBytes: FEATURED_MAX_BYTES,
          label: 'Featured place',
          budgetMessage: 'Featured place exceeds the download budget.',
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
export function resetFeatured() {
  shared = null
}

/** The entry active today (Eastern time), or null while loading, when none applies, and on any failure. */
export function useFeatured(): FeaturedEntry | null {
  const [entries, setEntries] = useState<FeaturedEntry[]>([])
  useEffect(() => {
    let live = true
    void getFeatured().then((e) => live && setEntries(e))
    return () => {
      live = false
    }
  }, [])
  return activeFeatured(entries, easternToday())
}
