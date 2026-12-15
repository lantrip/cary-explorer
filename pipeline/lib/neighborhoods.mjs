// Neighbourhood names for search (issue #144): residential subdivision records cleaned and grouped into one entry per name.
// Pure and deterministic. A record is a subdivision or complex, not an HOA; no outlines are published, only a bbox and a point.

export const NEIGHBORHOOD_SOURCE_ID = 'cary-residential-boundaries'
const MIN_LETTERS = 3
const SMALL_WORDS = new Set(['a', 'an', 'and', 'at', 'in', 'of', 'on', 'the'])
// Trailing phase/section tails and zoning-style codes: "Ph 2", "Phase III", "Sec 3", "Section 2", "MR-3", "TC-3", "SF4A,B,C".
const TAIL = /[\s,]+(?:(?:ph|phase|sec|section)\.?\s*(?:\d+|[ivx]+)[a-z]?|(?:mr|tc|sf|mf)-?\d[\w,]*)$/i

const round5 = (n) => Math.round(n * 1e5) / 1e5

/** Trim and collapse runs of whitespace. */
export const collapseSpaces = (s) => String(s ?? '').replace(/\s+/g, ' ').trim()

/** "Highlands, The" -> "The Highlands". */
export function moveTrailingThe(name) {
  const m = name.match(/^(.+?),\s*the$/i)
  return m ? `The ${m[1].trim()}` : name
}

/** Drops trailing phase/section/zoning tails, repeatedly ("Silverlake Ph 1" -> "Silverlake"). */
export function stripTails(name) {
  let out = name
  for (let prev = ''; prev !== out; ) {
    prev = out
    const next = out.replace(TAIL, '').trim()
    if (next) out = next
  }
  return out
}

/** Title-cases a name that is ALL CAPS; mixed-case names are left alone. */
export function titleCaseIfShouting(name) {
  if (/[a-z]/.test(name)) return name
  return name
    .toLowerCase()
    .split(' ')
    .map((w, i) => (i > 0 && SMALL_WORDS.has(w) ? w : w.replace(/(^|[-/(])([a-z])/g, (_, a, b) => a + b.toUpperCase())))
    .join(' ')
}

/** Placeholders: empty, all-caps "UNDEV...", or fewer than three letters. */
export function isPlaceholder(name) {
  if (!name) return true
  if (/^UNDEV/.test(name)) return true
  return (name.match(/[a-z]/gi) ?? []).length < MIN_LETTERS
}

// Records named after a parcel or its owner rather than a neighbourhood ("Slade Property", "Barbee Road Tract"); they can
// carry a person's name, which the app never publishes (#144). EXCLUDED holds reviewed names of that kind with no such word.
const PARCEL = /\b(?:property|properties|tract|parcel|estate of)\b/i
const EXCLUDED = new Set(['glenn sietchek'])

/** True for a parcel- or owner-named record that is not a neighbourhood people would search for. */
export function isParcelName(name) {
  return PARCEL.test(name) || EXCLUDED.has(name.toLowerCase())
}

/** Drops a trailing town code in brackets: "Hampton Place (TOM)" -> "Hampton Place". */
export const stripTownCode = (name) => name.replace(/\s*\([A-Z]{2,4}\)$/, '').trim() || name

/** The cleaned display name for a raw area name, or null when the record is a placeholder. */
export function cleanName(raw) {
  const collapsed = collapseSpaces(raw)
  if (isPlaceholder(collapsed)) return null
  const name = titleCaseIfShouting(stripTails(stripTownCode(moveTrailingThe(collapsed))))
  return isPlaceholder(name) || isParcelName(name) ? null : name
}

/** URL-safe slug; the grouping key (so names differing only by case or punctuation are one neighbourhood). */
export const slugOf = (name) => name.toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')

function bboxOfGeometry(geometry) {
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity
  const walk = (c) => {
    if (!Array.isArray(c)) return
    if (typeof c[0] === 'number') {
      if (!Number.isFinite(c[0]) || !Number.isFinite(c[1])) return
      w = Math.min(w, c[0])
      e = Math.max(e, c[0])
      s = Math.min(s, c[1])
      n = Math.max(n, c[1])
    } else for (const x of c) walk(x)
  }
  walk(geometry?.coordinates)
  return Number.isFinite(w) ? [w, s, e, n] : null
}

const area = (b) => (b[2] - b[0]) * (b[3] - b[1])

/**
 * Pure builder. `features` are snapshot GeoJSON features (properties.areaname, properties.type, bbox-or-full geometry).
 * Keeps type "Residential" only, cleans names, groups by slug. A group's bbox is the union of its records' boxes and its
 * point the centre of its largest record's box. Sorted by name; coordinates rounded to 5 decimals.
 * Returns { sourceId, neighborhoods }.
 */
export function buildNeighborhoods(features) {
  const groups = new Map()
  for (const f of features ?? []) {
    if (f?.properties?.type !== 'Residential') continue
    const name = cleanName(f.properties.areaname)
    const bbox = bboxOfGeometry(f.geometry)
    if (!name || !bbox) continue
    const id = `cary-hood-${slugOf(name)}`
    const g = groups.get(id)
    if (!g) groups.set(id, { id, name, bbox: [...bbox], largest: bbox })
    else {
      g.bbox = [Math.min(g.bbox[0], bbox[0]), Math.min(g.bbox[1], bbox[1]), Math.max(g.bbox[2], bbox[2]), Math.max(g.bbox[3], bbox[3])]
      if (area(bbox) > area(g.largest)) g.largest = bbox
      // Prefer the mixed-case spelling when the same name also appears in capitals.
      if (!/[a-z]/.test(g.name) && /[a-z]/.test(name)) g.name = name
    }
  }
  const neighborhoods = [...groups.values()]
    .map((g) => ({
      id: g.id,
      name: g.name,
      bbox: g.bbox.map(round5),
      point: [round5((g.largest[0] + g.largest[2]) / 2), round5((g.largest[1] + g.largest[3]) / 2)],
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'en') || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  return { sourceId: NEIGHBORHOOD_SOURCE_ID, neighborhoods }
}

/** Release gate. `bounds` is the study area. Returns error strings; empty when valid. */
export function validateNeighborhoods(data, bounds) {
  if (data === null || typeof data !== 'object' || !Array.isArray(data.neighborhoods)) return ['neighborhoods: must be { sourceId, neighborhoods: [...] }']
  const errors = []
  if (data.sourceId !== NEIGHBORHOOD_SOURCE_ID) errors.push(`neighborhoods: sourceId must be "${NEIGHBORHOOD_SOURCE_ID}"`)
  const inside = (lon, lat) => lon >= bounds.lonMin && lon <= bounds.lonMax && lat >= bounds.latMin && lat <= bounds.latMax
  const seen = new Set()
  for (const [i, h] of data.neighborhoods.entries()) {
    const label = `neighborhoods[${i}]${typeof h?.id === 'string' ? ` "${h.id}"` : ''}`
    if (h === null || typeof h !== 'object') {
      errors.push(`${label}: must be an object`)
      continue
    }
    if (typeof h.id !== 'string' || !/^cary-hood-[a-z0-9-]+$/.test(h.id)) errors.push(`${label}: id must be "cary-hood-" plus a slug`)
    else if (seen.has(h.id)) errors.push(`${label}: duplicate id`)
    else seen.add(h.id)
    if (typeof h.name !== 'string' || !h.name.trim()) errors.push(`${label}: name must be a non-empty string`)
    const b = h.bbox
    const bboxOk = Array.isArray(b) && b.length === 4 && b.every(Number.isFinite) && b[0] <= b[2] && b[1] <= b[3]
    if (!bboxOk) errors.push(`${label}: bbox must be [minLon, minLat, maxLon, maxLat]`)
    else if (!inside(b[0], b[1]) || !inside(b[2], b[3])) errors.push(`${label}: bbox outside study area`)
    const p = h.point
    if (!(Array.isArray(p) && p.length === 2 && p.every(Number.isFinite))) errors.push(`${label}: point must be [lon, lat]`)
    else if (bboxOk && !(p[0] >= b[0] && p[0] <= b[2] && p[1] >= b[1] && p[1] <= b[3])) errors.push(`${label}: point outside its bbox`)
  }
  return errors
}
