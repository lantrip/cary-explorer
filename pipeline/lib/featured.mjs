// Team content sheet, featured tab (#134): row rules for "which place is featured on which dates". Pure; build-catalog.mjs does the IO.
// Problems name a row and a column, never the cell text (privacy). Dates are plain YYYY-MM-DD strings, compared as text.
import { EMAIL, PHONE } from './team-content.mjs'

export const FEATURED_SOURCE_ID = 'team-featured'
export const NOTE_MAX = 140
export const SPAN_MAX_DAYS = 92
/** Every column the snapshot keeps; any other column in the sheet is dropped before it reaches the repo. */
export const FEATURED_COLUMNS = ['place_id', 'start', 'end', 'note', 'publish']
/** Columns the sheet must have; note may be left out. */
export const FEATURED_REQUIRED = ['place_id', 'start', 'end', 'publish']

const clean = (v) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : '')

function isDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const d = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value
}

const dayNumber = (value) => Date.parse(`${value}T00:00:00Z`) / 86_400_000

/** Today's date (YYYY-MM-DD) in America/New_York, the clock the app uses to pick the featured place. */
export function easternDate(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
}

/**
 * Validates the published rows. `rows` are { row, ...columns }. Options:
 *   placeIds  Set of place ids in the built catalog (team- places included)
 *   today     YYYY-MM-DD, the build date in America/New_York
 * Returns { entries, problems, expired }. Entries are { placeId, start, end, note?, row } sorted by start, then row.
 * Problems are { row, column, reason } (no cell text). Rows whose end date is before today are dropped silently and counted
 * in `expired`. Rows whose `publish` is not "yes" are drafts: skipped without a problem. Never throws on bad rows.
 */
export function validateFeaturedRows(rows, { placeIds = new Set(), today } = {}) {
  const entries = []
  const problems = []
  let expired = 0
  for (const r of rows ?? []) {
    if (clean(r.publish).toLowerCase() !== 'yes') continue
    const start = clean(r.start)
    const end = clean(r.end)
    if (isDate(end) && today && end < today) {
      expired++
      continue
    }
    let ok = true
    const bad = (column, reason) => {
      problems.push({ row: r.row, column, reason })
      ok = false
    }

    const placeId = clean(r.place_id)
    if (!placeId) bad('place_id', 'missing')
    else if (!placeIds.has(placeId)) bad('place_id', 'not a place in the catalog')

    const startOk = isDate(start)
    const endOk = isDate(end)
    if (!start) bad('start', 'missing')
    else if (!startOk) bad('start', 'must be a date as YYYY-MM-DD')
    if (!end) bad('end', 'missing')
    else if (!endOk) bad('end', 'must be a date as YYYY-MM-DD')
    if (startOk && endOk) {
      if (start > end) bad('end', 'is before the start date')
      else if (dayNumber(end) - dayNumber(start) > SPAN_MAX_DAYS) bad('end', `more than ${SPAN_MAX_DAYS} days after the start date`)
    }

    const note = clean(r.note)
    if (note.length > NOTE_MAX) bad('note', `longer than ${NOTE_MAX} characters`)
    else if (EMAIL.test(note)) bad('note', 'looks like an email address')
    else if (PHONE.test(note)) bad('note', 'looks like a phone number')

    if (!ok) continue
    entries.push({ placeId, start, end, ...(note && { note }), row: r.row })
  }
  entries.sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : a.row - b.row))
  return { entries, problems, expired }
}

/** Release gate for the published artifact: right shape, dates real and in order, every place in the catalog. Returns a list of errors. */
export function validateFeaturedFile(data, placeIds) {
  if (data === null || typeof data !== 'object' || !Array.isArray(data.entries)) return ['featured: must be { entries: [...] }']
  const errors = []
  for (const [i, e] of data.entries.entries()) {
    const label = `featured.entries[${i}]`
    if (e === null || typeof e !== 'object') {
      errors.push(`${label}: must be an object`)
      continue
    }
    if (typeof e.placeId !== 'string' || !placeIds.has(e.placeId)) errors.push(`${label}: placeId is not a place in the catalog`)
    if (!isDate(e.start) || !isDate(e.end)) errors.push(`${label}: start and end must be dates as YYYY-MM-DD`)
    else if (e.start > e.end) errors.push(`${label}: start is after end`)
    if (e.note !== undefined && (typeof e.note !== 'string' || e.note.length > NOTE_MAX)) errors.push(`${label}: note must be text of ${NOTE_MAX} characters or fewer`)
    if (!Number.isInteger(e.row)) errors.push(`${label}: row must be a whole number`)
  }
  return errors
}
