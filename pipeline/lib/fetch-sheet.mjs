// Google Sheets "Publish to web" CSV adapter (#132). The link comes from an env var, never the repo, and is never logged.
import { FEATURED_REQUIRED, FEATURED_SOURCE_ID } from './featured.mjs'
import { EVENTS_REQUIRED, EVENTS_SOURCE_ID } from './events.mjs'
import { STORIES_REQUIRED, STORIES_SOURCE_ID } from './stories.mjs'
import { readSheet } from './team-content.mjs'

export const MAX_CSV_BYTES = 1_000_000

/** True only for https://docs.google.com/spreadsheets/... links. */
export function isSheetUrl(value) {
  try {
    const u = new URL(String(value))
    return u.protocol === 'https:' && u.hostname === 'docs.google.com' && u.pathname.startsWith('/spreadsheets/')
  } catch {
    return false
  }
}

/** Downloads the CSV text (size-capped). Error messages never carry the link. */
export async function fetchSheetCsv(url, { fetch: fetchFn = globalThis.fetch } = {}) {
  if (!isSheetUrl(url)) throw new Error('the sheet link must be an https://docs.google.com/spreadsheets/ URL')
  let res
  try {
    res = await fetchFn(url, { headers: { accept: 'text/csv' } })
  } catch {
    throw new Error('could not download the sheet (network error)')
  }
  if (!res.ok) throw new Error(`could not download the sheet (HTTP ${res.status})`)
  const declared = Number(res.headers?.get?.('content-length'))
  if (Number.isFinite(declared) && declared > MAX_CSV_BYTES) throw new Error(`sheet is larger than ${MAX_CSV_BYTES} bytes`)
  const buf = Buffer.from(await res.arrayBuffer())
  if (buf.length > MAX_CSV_BYTES) throw new Error(`sheet is larger than ${MAX_CSV_BYTES} bytes`)
  return buf.toString('utf8')
}

function requiredColumns(source) {
  if (source.id === FEATURED_SOURCE_ID) return FEATURED_REQUIRED
  if (source.id === STORIES_SOURCE_ID) return STORIES_REQUIRED
  if (source.id === EVENTS_SOURCE_ID) return EVENTS_REQUIRED
  return undefined
}

/**
 * Fetches the sheet and keeps only the allowlisted columns, and only published rows (drafts never reach the repo).
 * Returns { rows, drafts, columns }; rows carry their sheet row number.
 */
export async function fetchSheet(source, { url, fetch: fetchFn } = {}) {
  const text = await fetchSheetCsv(url, { fetch: fetchFn })
  const { columns, rows } = readSheet(text, source.fields, requiredColumns(source))
  const published = rows.filter((r) => String(r.publish ?? '').trim().toLowerCase() === 'yes')
  return { columns, rows: published, drafts: rows.length - published.length }
}
