// Team content sheet, stories tab (#133): row rules for "stories (video, broadcast, article) about a place". Pure; build-catalog.mjs does the IO.
// Problems name a row and a column, never the cell text (privacy). Dates are plain YYYY-MM-DD strings, compared as text. Links only: no embeds.
import { EMAIL, PHONE } from './team-content.mjs'

export const STORIES_SOURCE_ID = 'team-stories'
export const TITLE_MAX = 120
export const URL_MAX = 500
export const PER_PLACE_MAX = 10
export const STORY_TYPES = ['video', 'broadcast', 'article']
/** Every column the snapshot keeps; any other column in the sheet is dropped before it reaches the repo. */
export const STORIES_COLUMNS = ['place_id', 'title', 'type', 'date', 'url', 'publish']
/** Columns the sheet must have. */
export const STORIES_REQUIRED = ['place_id', 'title', 'type', 'date', 'url', 'publish']

const clean = (v) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : '')

function isDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const d = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value
}

/** True for a plain https link with no username or password, up to URL_MAX characters. */
export function isSafeLink(value) {
  if (typeof value !== 'string' || value.length > URL_MAX) return false
  try {
    const u = new URL(value)
    return u.protocol === 'https:' && !u.username && !u.password
  } catch {
    return false
  }
}

/**
 * Validates the published rows. `rows` are { row, ...columns }. Options:
 *   placeIds  Set of place ids in the built catalog (team- places included)
 *   today     YYYY-MM-DD, the build date in America/New_York
 * Returns { stories, problems }. `stories` is an object keyed by place id, each an array of { title, type, date, url, row },
 * newest date first (tie: lower row first). Problems are { row, column, reason } (no cell text). Rows whose `publish` is not
 * "yes" are drafts: skipped without a problem. The same link twice for one place keeps the first row. A place keeps its 10
 * newest stories. Never throws on bad rows.
 */
export function validateStoryRows(rows, { placeIds = new Set(), today } = {}) {
  const good = []
  const problems = []
  for (const r of rows ?? []) {
    if (clean(r.publish).toLowerCase() !== 'yes') continue
    let ok = true
    const bad = (column, reason) => {
      problems.push({ row: r.row, column, reason })
      ok = false
    }

    const placeId = clean(r.place_id)
    if (!placeId) bad('place_id', 'missing')
    else if (!placeIds.has(placeId)) bad('place_id', 'not a place in the catalog')

    const title = clean(r.title)
    if (!title) bad('title', 'missing')
    else if (title.length > TITLE_MAX) bad('title', `longer than ${TITLE_MAX} characters`)
    else if (EMAIL.test(title)) bad('title', 'looks like an email address')
    else if (PHONE.test(title)) bad('title', 'looks like a phone number')

    const type = clean(r.type).toLowerCase()
    if (!type) bad('type', 'missing')
    else if (!STORY_TYPES.includes(type)) bad('type', `must be one of ${STORY_TYPES.join(', ')}`)

    const date = clean(r.date)
    if (!date) bad('date', 'missing')
    else if (!isDate(date)) bad('date', 'must be a date as YYYY-MM-DD')
    else if (today && date > today) bad('date', 'is in the future')

    const url = clean(r.url)
    if (!url) bad('url', 'missing')
    else if (!isSafeLink(url)) bad('url', `must be an https:// link with no username or password, up to ${URL_MAX} characters`)

    if (ok) good.push({ placeId, title, type, date, url, row: r.row })
  }

  // The same link twice for one place: the earlier row wins.
  const seen = new Set()
  const unique = []
  for (const s of good) {
    const key = `${s.placeId}\0${s.url}`
    if (seen.has(key)) problems.push({ row: s.row, column: 'url', reason: 'duplicate story for this place' })
    else {
      seen.add(key)
      unique.push(s)
    }
  }

  // Newest first, then the lower row; keep the first PER_PLACE_MAX of each place.
  unique.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.row - b.row))
  const stories = {}
  for (const { placeId, ...story } of unique) {
    const list = (stories[placeId] ??= [])
    if (list.length >= PER_PLACE_MAX) problems.push({ row: story.row, column: 'url', reason: `more than ${PER_PLACE_MAX} stories for this place` })
    else list.push(story)
  }
  problems.sort((a, b) => a.row - b.row)
  return { stories, problems }
}

/** Release gate for the published artifact: right shape, fields valid, every place in the catalog. Returns a list of errors. */
export function validateStoriesFile(data, placeIds) {
  if (data === null || typeof data !== 'object' || data.places === null || typeof data.places !== 'object' || Array.isArray(data.places)) return ['stories: must be { places: { ... } }']
  const errors = []
  for (const [placeId, list] of Object.entries(data.places)) {
    if (!placeIds.has(placeId)) errors.push(`stories.places.${placeId}: not a place in the catalog`)
    if (!Array.isArray(list) || list.length === 0) {
      errors.push(`stories.places.${placeId}: must be a list of stories`)
      continue
    }
    if (list.length > PER_PLACE_MAX) errors.push(`stories.places.${placeId}: more than ${PER_PLACE_MAX} stories`)
    for (const [i, s] of list.entries()) {
      const label = `stories.places.${placeId}[${i}]`
      if (s === null || typeof s !== 'object') {
        errors.push(`${label}: must be an object`)
        continue
      }
      if (typeof s.title !== 'string' || !s.title || s.title.length > TITLE_MAX) errors.push(`${label}: title must be text of ${TITLE_MAX} characters or fewer`)
      if (!STORY_TYPES.includes(s.type)) errors.push(`${label}: type must be one of ${STORY_TYPES.join(', ')}`)
      if (!isDate(s.date)) errors.push(`${label}: date must be a date as YYYY-MM-DD`)
      if (!isSafeLink(s.url)) errors.push(`${label}: url must be an https:// link with no username or password`)
      if (!Number.isInteger(s.row)) errors.push(`${label}: row must be a whole number`)
    }
  }
  return errors
}
