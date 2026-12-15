// Team content sheet (#132): CSV parsing and validation for the curated places tab. Pure; build-catalog.mjs does the IO,
// the town lookup and the catalog entry. Problems name a row and a column, never the cell text (privacy).
import { BOUNDS } from './validate.mjs'

export const SOURCE_ID = 'team-curated-places'
export const DESCRIPTION_MAX = 280
/** Every column the snapshot keeps; any other column in the sheet is dropped before it reaches the repo. */
export const COLUMNS = ['id', 'name', 'category', 'lat', 'lon', 'description', 'website', 'address', 'publish', 'updated']
/** Columns a sheet must have; website, address and updated may be left out. */
// A sheet row is a single point; these categories are drawn as lines or areas, so a point alone would be wrong.
export const LINE_OR_AREA_CATEGORIES = ['trail', 'creek', 'watershed']
export const REQUIRED_COLUMNS = ['id', 'name', 'category', 'lat', 'lon', 'description', 'publish']
/** Mirrors the category ids in src/features/themes/taxonomy.ts (a test keeps the two in step). */
export const CATEGORIES = ['park', 'trail', 'history', 'wildlife', 'creek', 'watershed', 'art', 'community', 'fire-station', 'library', 'drop-off']

/** Parses CSV text into records of cells. Handles a BOM, CRLF/CR/LF, quoted cells with commas, newlines and "" escapes. */
export function parseCsv(input) {
  const text = String(input ?? '').replace(/^﻿/, '')
  const records = []
  let record = []
  let cell = ''
  let quoted = false
  let touched = false // anything seen in the current record, so a trailing newline adds no empty record
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          cell += '"'
          i++
        } else quoted = false
      } else cell += c
      continue
    }
    if (c === '"') {
      quoted = true
      touched = true
    } else if (c === ',') {
      record.push(cell)
      cell = ''
      touched = true
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      if (touched) {
        record.push(cell)
        records.push(record)
      }
      record = []
      cell = ''
      touched = false
    } else {
      cell += c
      touched = true
    }
  }
  if (touched) {
    record.push(cell)
    records.push(record)
  }
  return records
}

/**
 * Reads CSV text into { columns, rows }. Headers are matched ignoring case and surrounding spaces; only COLUMNS are kept.
 * Each row carries `row`, its sheet row number (the header is row 1). Rows with every kept cell empty are dropped.
 * `required` defaults to the curated tab's columns. Throws when a required column is missing (the link is probably not a published CSV).
 */
export function readSheet(csvText, wanted = COLUMNS, required = REQUIRED_COLUMNS) {
  const records = parseCsv(csvText)
  const header = (records[0] ?? []).map((h) => h.trim().toLowerCase())
  const missing = required.filter((c) => !header.includes(c))
  if (missing.length) throw new Error(`sheet is missing required column(s): ${missing.join(', ')}`)
  const columns = wanted.filter((c) => header.includes(c))
  const rows = []
  records.slice(1).forEach((rec, i) => {
    const row = { row: i + 2 }
    for (const c of columns) row[c] = (rec[header.indexOf(c)] ?? '').trim()
    if (columns.some((c) => row[c] !== '')) rows.push(row)
  })
  return { columns, rows }
}

export const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/
// 10+ digit numbers with the usual separators, "+1" prefixes, and 7-digit "555-0100" forms.
export const PHONE = /(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{3}\)|\d{3})[\s.-]?\d{3}[\s.-]?\d{4}|\b\d{3}[.-]\d{4}\b/
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const NUMBER = /^-?\d+(?:\.\d+)?$/
const clean = (v) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : '')

function isHttps(value) {
  try {
    return new URL(value).protocol === 'https:'
  } catch {
    return false
  }
}

function isDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const d = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value
}

/**
 * Validates the published rows. `rows` are { row, ...columns }. Options:
 *   existingIds  Set of place ids already in the catalog (a team id may not clash with one)
 *   coverageOf   (pt: [lon, lat]) => 'core' | 'nearby' | 'outside'; omitted means only the release bounds apply
 * Returns { places, problems, skipped } where problems are { row, column, reason } (no cell text) and skipped is the
 * number of rejected rows. Rows whose `publish` is not "yes" are drafts: skipped without a problem. Never throws on bad rows.
 */
export function validateTeamRows(rows, { existingIds = new Set(), coverageOf } = {}) {
  const places = []
  const problems = []
  const rejected = new Set()
  const seen = new Map() // final id -> row that claimed it
  for (const r of rows ?? []) {
    if (clean(r.publish).toLowerCase() !== 'yes') continue
    const bad = (column, reason) => {
      problems.push({ row: r.row, column, reason })
      rejected.add(r.row)
    }

    for (const column of COLUMNS) {
      if (column === 'lat' || column === 'lon') continue
      const v = clean(r[column])
      if (EMAIL.test(v)) bad(column, 'looks like an email address')
      else if (PHONE.test(v)) bad(column, 'looks like a phone number')
    }

    const rawId = clean(r.id)
    let id
    if (!rawId) bad('id', 'missing')
    else if (!SLUG.test(rawId) || rawId.length > 60) bad('id', 'must be a lowercase slug (a-z, 0-9, single hyphens, up to 60 characters)')
    else {
      id = rawId.startsWith('team-') ? rawId : `team-${rawId}`
      if (existingIds.has(id)) bad('id', 'already used by another place')
      else if (seen.has(id)) bad('id', `same id as row ${seen.get(id)}`)
      else seen.set(id, r.row)
    }

    const name = clean(r.name)
    if (!name) bad('name', 'missing')

    const category = clean(r.category)
    if (!CATEGORIES.includes(category)) bad('category', 'not a known category id')
    else if (LINE_OR_AREA_CATEGORIES.includes(category)) bad('category', 'needs a line or outline; a sheet row is only a point')

    const lat = clean(r.lat)
    const lon = clean(r.lon)
    const latOk = NUMBER.test(lat)
    const lonOk = NUMBER.test(lon)
    if (!latOk) bad('lat', 'not a number')
    if (!lonOk) bad('lon', 'not a number')
    let pt
    if (latOk && lonOk) {
      pt = [Number(lon), Number(lat)]
      const inBounds = pt[0] >= BOUNDS.lonMin && pt[0] <= BOUNDS.lonMax && pt[1] >= BOUNDS.latMin && pt[1] <= BOUNDS.latMax
      if (!inBounds || (coverageOf && coverageOf(pt) === 'outside')) bad('lat', 'point is outside the study area')
    }

    const description = clean(r.description)
    if (!description) bad('description', 'missing')
    else if (description.length > DESCRIPTION_MAX) bad('description', `longer than ${DESCRIPTION_MAX} characters`)

    const website = clean(r.website)
    if (website && !isHttps(website)) bad('website', 'must be an https link')

    const updated = clean(r.updated)
    if (updated && !isDate(updated)) bad('updated', 'must be a date as YYYY-MM-DD')

    if (rejected.has(r.row)) continue
    places.push({
      id,
      sheetId: rawId,
      row: r.row,
      name,
      category,
      pt,
      description,
      ...(website && { website }),
      ...(clean(r.address) && { address: clean(r.address) }),
      ...(updated && { updated }),
    })
  }
  places.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  return { places, problems, skipped: rejected.size }
}
