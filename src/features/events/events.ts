// Team events (`artifacts.events`): lenient parse, Eastern-time upcoming filter, one lazy fetch, links only. Never throws into the UI.
import { useEffect, useMemo, useState } from 'react'
import { fetchBoundedJson } from '../../lib/boundedJson'
import { isRecord } from '../../lib/guards'
import { easternNow } from '../featured/featured'
import { getRelease } from '../places/release'

export { easternNow }

export interface TeamEvent {
  placeId: string
  title: string
  /** YYYY-MM-DD, Eastern time. */
  date: string
  /** HH:MM, 24-hour, Eastern time. */
  startTime?: string
  endTime?: string
  /** https link only. */
  url: string
  /** Sheet row number. */
  row: number
}

export interface EasternNow {
  date: string
  time: string
}

export const EVENTS_MAX_BYTES = 128 * 1024

const DAY = /^\d{4}-\d{2}-\d{2}$/
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/

function isHttps(value: string): boolean {
  try {
    return new URL(value).protocol === 'https:'
  } catch {
    return false
  }
}

function isRealDay(value: string): boolean {
  if (!DAY.test(value)) return false
  const d = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value
}

/** Lenient parse: malformed entries are dropped and file order is kept, never throws. */
export function parseEvents(raw: unknown): TeamEvent[] {
  if (!isRecord(raw) || !Array.isArray(raw.events)) return []
  const out: TeamEvent[] = []
  for (const e of raw.events) {
    if (!isRecord(e)) continue
    const { placeId, title, date, startTime, endTime, url, row } = e
    if (typeof placeId !== 'string' || !placeId) continue
    if (typeof title !== 'string' || !title.trim()) continue
    if (typeof date !== 'string' || !isRealDay(date)) continue
    if (startTime !== undefined && (typeof startTime !== 'string' || !TIME.test(startTime))) continue
    if (endTime !== undefined && (typeof endTime !== 'string' || !TIME.test(endTime))) continue
    if (endTime !== undefined && startTime === undefined) continue
    if (typeof url !== 'string' || !isHttps(url)) continue
    if (typeof row !== 'number' || !Number.isFinite(row)) continue
    out.push({
      placeId,
      title: title.trim(),
      date,
      url,
      row,
      ...(startTime !== undefined ? { startTime } : {}),
      ...(endTime !== undefined ? { endTime } : {}),
    })
  }
  return out
}

/** After today, or today and not yet ended (no end time: all of today). */
export function isUpcoming(event: TeamEvent, now: EasternNow): boolean {
  if (event.date > now.date) return true
  if (event.date < now.date) return false
  return event.endTime ? event.endTime > now.time : true
}

/** Days ahead (after today) that still count as "this week": today through today + 6. */
export const WEEK_LAST_OFFSET = 6

/** YYYY-MM-DD plus `days`, calendar arithmetic in UTC so daylight saving never shifts the day. */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/** Ids of places with an upcoming event from today through today + 6 (Eastern). Events that already ended today do not count. */
export function placesWithEventsThisWeek(events: readonly TeamEvent[], now: EasternNow): Set<string> {
  const out = new Set<string>()
  if (!events.length) return out
  const last = addDays(now.date, WEEK_LAST_OFFSET)
  for (const e of events) if (e.date <= last && isUpcoming(e, now)) out.add(e.placeId)
  return out
}

function compare(a: TeamEvent, b: TeamEvent): number {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1
  const as = a.startTime ?? ''
  const bs = b.startTime ?? ''
  if (as !== bs) return as < bs ? -1 : 1
  return a.row - b.row
}

/** Upcoming events, sorted by date, then start time (no time first), then row. */
export function upcomingEvents(events: readonly TeamEvent[], now: EasternNow): TeamEvent[] {
  return events.filter((e) => isUpcoming(e, now)).sort(compare)
}

export function eventsForPlace(events: readonly TeamEvent[], placeId: string): TeamEvent[] {
  return events.filter((e) => e.placeId === placeId)
}

const fullDate = new Intl.DateTimeFormat('en-US', { dateStyle: 'full', timeZone: 'UTC' })

/** "Saturday, January 9, 2027" for a YYYY-MM-DD string (read as UTC so the day never shifts). */
export function formatEventDate(date: string): string {
  const d = new Date(`${date}T00:00:00Z`)
  return Number.isNaN(d.getTime()) ? date : fullDate.format(d)
}

/** "6:30 PM" for "18:30". */
export function formatEventTime(time: string): string {
  const [h, m] = time.split(':').map(Number)
  if (!Number.isFinite(h) || !Number.isFinite(m)) return time
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}

/** The time line alone: "10:00 AM – 12:00 PM", "6:30 PM", or '' for an all-day event. */
export function formatEventTimes(event: Pick<TeamEvent, 'startTime' | 'endTime'>): string {
  if (!event.startTime) return ''
  const start = formatEventTime(event.startTime)
  return event.endTime ? `${start} – ${formatEventTime(event.endTime)}` : start
}

/** "Saturday, January 9, 2027 · 10:00 AM – 12:00 PM", "… · 6:30 PM", or just the date. */
export function formatEventWhen(event: TeamEvent): string {
  return [formatEventDate(event.date), formatEventTimes(event)].filter(Boolean).join(' · ')
}

let shared: Promise<TeamEvent[]> | null = null

/** One fetch per page, started on first call; a release without the artifact gives []. Any failure also gives [] (and retries next time). */
export function getEvents(): Promise<TeamEvent[]> {
  shared ??= getRelease()
    .then(async (release) => {
      if (!release.eventsUrl) return []
      return parseEvents(
        await fetchBoundedJson(release.eventsUrl, {
          signal: new AbortController().signal,
          maxBytes: EVENTS_MAX_BYTES,
          label: 'Events',
          budgetMessage: 'Events exceed the download budget.',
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
export function resetEvents() {
  shared = null
}

const NONE: TeamEvent[] = []
const NO_PLACES: ReadonlySet<string> = new Set()

/** Every event plus the Eastern "now" (re-checked every minute while mounted). Loads once, after the first render. */
function useEventsClock() {
  const [all, setAll] = useState<TeamEvent[]>(NONE)
  const [now, setNow] = useState(() => easternNow())
  useEffect(() => {
    let live = true
    void getEvents().then((e) => live && setAll(e))
    const timer = setInterval(() => setNow(easternNow()), 60_000)
    return () => {
      live = false
      clearInterval(timer)
    }
  }, [])
  return { all, date: now.date, time: now.time }
}

/** Upcoming events (Eastern time, re-checked every minute while mounted); empty while loading, when there are none, and on any failure. */
export function useUpcomingEvents(): TeamEvent[] {
  const { all, date, time } = useEventsClock()
  // Depend on the minute, not the object, so a tick within the same minute does no work.
  return useMemo(() => (all.length ? upcomingEvents(all, { date, time }) : NONE), [all, date, time])
}

/** Place ids with an event in the next 7 days; empty while loading, when there are none, and on any failure. Never blocks rendering. */
export function usePlacesWithEventsThisWeek(): ReadonlySet<string> {
  const { all, date, time } = useEventsClock()
  return useMemo(() => (all.length ? placesWithEventsThisWeek(all, { date, time }) : NO_PLACES), [all, date, time])
}
