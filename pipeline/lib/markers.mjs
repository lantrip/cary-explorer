// NC Highway Historical Markers (Wake): pure helpers for `history` places. Marker plaque text is never read or kept.

const P = 'HPOPUB.DBO.NCHHM_Markers.'
/** The only source properties these helpers read; plaque text, sketch, requestor and notes are not in this list on purpose. */
export const MARKER_FIELDS = [`${P}MarkerId`, `${P}MarkerTitle`, `${P}Location`, `${P}YearCast`]
/** The program's own search page; there is no per-marker page to link to. */
export const MARKERS_URL = 'https://www.dncr.nc.gov/historicalmarkers'
export const MARKER_DESCRIPTION_MAX = 280

const clean = (v) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : '')
const ACRONYMS = new Set(['NC', 'US', 'USA', 'UNC', 'NCSU', 'WWI', 'WWII', 'CSA', 'AME', 'YMCA', 'DAR', 'USS'])
const SMALL = new Set(['of', 'the', 'and', 'at', 'in', 'on', 'for', 'to', 'a', 'an', 'by', 'from'])

function caseRun(run, prev, first) {
  const upper = run.toUpperCase()
  // A possessive or contraction ending ("Freedmen's", "Don't") stays lower case after the apostrophe.
  if (/[A-Za-z]['’]$/.test(prev) && /^(S|T|D|LL|RE|VE|M)$/.test(upper)) return upper.toLowerCase()
  if (ACRONYMS.has(upper)) return upper
  if (/^[IVX]{2,4}$/.test(upper)) return upper
  if (/\d$/.test(prev) && /^(ST|ND|RD|TH)$/.test(upper)) return upper.toLowerCase()
  if (run.length === 1) return upper
  const low = upper.toLowerCase()
  if (!first && SMALL.has(low)) return low
  if (/^MC[A-Z]/.test(upper)) return `Mc${upper[2]}${low.slice(3)}`
  return upper[0] + low.slice(1)
}

/** "FIRST PRESBYTERIAN CHURCH" -> "First Presbyterian Church"; keeps initials, numbers, roman numerals and known acronyms. */
export function titleCase(text) {
  const s = clean(text)
  let seen = false
  return s.replace(/[A-Za-z]+/g, (run, offset) => {
    const prev = s.slice(0, offset)
    const out = caseRun(run, prev, !seen)
    seen = true
    return out
  })
}

/** The four-digit year at the start of YearCast ("1987-P" -> 1987), or undefined. */
export function castYear(v) {
  const m = /^\s*(\d{4})/.exec(typeof v === 'string' ? v : '')
  return m ? Number(m[1]) : undefined
}

/** Our own sentence: "North Carolina highway historical marker H-100, cast in 1990. Location." Trimmed to fit the limit. */
export function markerDescription({ id, year, location }) {
  const head = `North Carolina highway historical marker ${id}${year ? `, cast in ${year}` : ''}.`
  const loc = clean(location).replace(/[.\s]+$/, '')
  if (!loc) return head
  const room = MARKER_DESCRIPTION_MAX - head.length - 2
  const fit = loc.length <= room ? loc : `${loc.slice(0, Math.max(0, room - 1)).replace(/\s+\S*$/, '')}…`
  return `${head} ${fit}${fit.endsWith('…') ? '' : '.'}`
}

/** Markers from the layer: { markers, skipped }. One per MarkerId (first wins); features with no id, title or point are skipped. */
export function groupMarkers(features) {
  const seen = new Set()
  const markers = []
  let skipped = 0
  for (const f of features) {
    const p = f.properties ?? {}
    const id = clean(p[`${P}MarkerId`])
    const title = titleCase(p[`${P}MarkerTitle`])
    const pt = f.geometry?.coordinates
    if (!id || !title || !Array.isArray(pt) || pt.length < 2 || seen.has(id.toLowerCase())) {
      skipped++
      continue
    }
    seen.add(id.toLowerCase())
    const year = castYear(p[`${P}YearCast`])
    markers.push({ id, name: title, year, description: markerDescription({ id, year, location: p[`${P}Location`] }), pt: [pt[0], pt[1]] })
  }
  return { markers, skipped }
}
