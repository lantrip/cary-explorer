// Team content sheet, events tab (#135): row rules for "an event at a place, with a date and optional times". Pure; build-catalog.mjs does the IO.
// Problems name a row and a column, never the cell text (privacy). Dates and times are Eastern, plain strings (YYYY-MM-DD, HH:MM). Links only.
import { isSafeLink, TITLE_MAX, URL_MAX } from './stories.mjs'
import { EMAIL, PHONE } from './team-content.mjs'

export const EVENTS_SOURCE_ID = 'team-events'
export { TITLE_MAX, URL_MAX }
export const PER_PLACE_MAX = 20
export const AHEAD_MAX_DAYS = 366
/** Every column the snapshot keeps; any other column in the sheet is dropped before it reaches the repo. */
export const EVENTS_COLUMNS = ['place_id', 'title', 'date', 'start_time', 'end_time', 'url', 'publish']
/** Columns the sheet must have; the two time columns may be left out. */
export const EVENTS_REQUIRED = ['place_id', 'title', 'date', 'url', 'publish']

const clean = (v) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : '')
const dayNumber = (value) => Date.parse(`${value}T00:00:00Z`) / 86_400_000
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/

function isDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const d = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value
}

const byTime = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.startTime ?? '') < (b.startTime ?? '') ? -1 : (a.startTime ?? '') > (b.startTime ?? '') ? 1 : a.row - b.row)

/**
 * Validates the published rows. `rows` are { row, ...columns }. Options:
 *   placeIds  Set of place ids in the built catalog (team- places included)
 *   today     YYYY-MM-DD, the build date in America/New_York
 * Returns { events, problems, past }. Events are { placeId, title, date, startTime?, endTime?, url, row } sorted by date, then
 * start time (no time first), then row. Problems are { row, column, reason } (no cell text). Rows dated before today are dropped
 * silently and counted in `past`. Rows whose `publish` is not "yes" are drafts: skipped without a problem. A repeat of the same
 * place, date, start time and title keeps the first row. A place keeps its 20 soonest upcoming events. Never throws on bad rows.
 */
export function validateEventRows(rows, { placeIds = new Set(), today } = {}) {
  const good = []
  const problems = []
  let past = 0
  for (const r of rows ?? []) {
    if (clean(r.publish).toLowerCase() !== 'yes') continue
    let ok = true
    const bad = (column, reason) => {
      problems.push({ row: r.row, column, reason })
      ok = false
    }

    const date = clean(r.date)
    if (!date) bad('date', 'missing')
    else if (!isDate(date)) bad('date', 'must be a date as YYYY-MM-DD')
    else if (today && date < today) {
      past += 1
      continue
    } else if (today && dayNumber(date) - dayNumber(today) > AHEAD_MAX_DAYS) bad('date', `is more than ${AHEAD_MAX_DAYS} days ahead`)

    const placeId = clean(r.place_id)
    if (!placeId) bad('place_id', 'missing')
    else if (!placeIds.has(placeId)) bad('place_id', 'not a place in the catalog')

    const title = clean(r.title)
    if (!title) bad('title', 'missing')
    else if (title.length > TITLE_MAX) bad('title', `longer than ${TITLE_MAX} characters`)
    else if (EMAIL.test(title)) bad('title', 'looks like an email address')
    else if (PHONE.test(title)) bad('title', 'looks like a phone number')

    const startTime = clean(r.start_time)
    const endTime = clean(r.end_time)
    if (startTime && !TIME.test(startTime)) bad('start_time', 'must be a 24-hour time as HH:MM')
    if (endTime && !TIME.test(endTime)) bad('end_time', 'must be a 24-hour time as HH:MM')
    else if (endTime && !startTime) bad('end_time', 'needs a start time')
    else if (endTime && TIME.test(startTime) && endTime <= startTime) bad('end_time', 'must be after the start time')

    const url = clean(r.url)
    if (!url) bad('url', 'missing')
    else if (!isSafeLink(url)) bad('url', `must be an https:// link with no username or password, up to ${URL_MAX} characters`)

    if (ok) good.push({ placeId, title, date, ...(startTime && { startTime }), ...(endTime && { endTime }), url, row: r.row })
  }

  const seen = new Set()
  const unique = []
  for (const e of good) {
    const key = [e.placeId, e.date, e.startTime ?? '', e.title].join('\0')
    if (seen.has(key)) problems.push({ row: e.row, column: 'title', reason: 'duplicate event' })
    else {
      seen.add(key)
      unique.push(e)
    }
  }

  unique.sort(byTime)
  const perPlace = new Map()
  const events = []
  for (const e of unique) {
    const n = perPlace.get(e.placeId) ?? 0
    if (n >= PER_PLACE_MAX) problems.push({ row: e.row, column: 'date', reason: `more than ${PER_PLACE_MAX} upcoming events for this place` })
    else {
      perPlace.set(e.placeId, n + 1)
      events.push(e)
    }
  }
  problems.sort((a, b) => a.row - b.row)
  return { events, problems, past }
}

/** Release gate for the published artifact: right shape, fields valid, every place in the catalog. Returns a list of errors. */
export function validateEventsFile(data, placeIds) {
  if (data === null || typeof data !== 'object' || !Array.isArray(data.events)) return ['events: must be { events: [ ... ] }']
  const errors = []
  const perPlace = {}
  for (const [i, e] of data.events.entries()) {
    const label = `events[${i}]`
    if (e === null || typeof e !== 'object') {
      errors.push(`${label}: must be an object`)
      continue
    }
    if (!placeIds.has(e.placeId)) errors.push(`${label}: placeId is not a place in the catalog`)
    else if ((perPlace[e.placeId] = (perPlace[e.placeId] ?? 0) + 1) === PER_PLACE_MAX + 1) errors.push(`${label}: more than ${PER_PLACE_MAX} events for ${e.placeId}`)
    if (typeof e.title !== 'string' || !e.title || e.title.length > TITLE_MAX) errors.push(`${label}: title must be text of ${TITLE_MAX} characters or fewer`)
    if (!isDate(e.date)) errors.push(`${label}: date must be a date as YYYY-MM-DD`)
    if (e.startTime !== undefined && !TIME.test(e.startTime)) errors.push(`${label}: startTime must be HH:MM`)
    if (e.endTime !== undefined) {
      if (!TIME.test(e.endTime)) errors.push(`${label}: endTime must be HH:MM`)
      else if (e.startTime === undefined) errors.push(`${label}: endTime needs a startTime`)
      else if (e.endTime <= e.startTime) errors.push(`${label}: endTime must be after startTime`)
    }
    if (!isSafeLink(e.url)) errors.push(`${label}: url must be an https:// link with no username or password`)
    if (!Number.isInteger(e.row)) errors.push(`${label}: row must be a whole number`)
  }
  return errors
}
