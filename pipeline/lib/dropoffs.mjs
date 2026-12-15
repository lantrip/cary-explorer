// Wake County solid waste drop-off sites (issue #138): pure helpers for the `drop-off` places. build-catalog.mjs does
// the IO and the geometry. Only fields the source states are used; sites open to businesses only are skipped.

const clean = (v) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : '')
const sentence = (s) => clean(s).replace(/[.\s]+$/, '')

/** "<TYPE>. <OPENTO>." then " Accepts: <MATERIALS>." — each part left out when the source leaves it blank. */
export function dropoffDescription(p = {}) {
  const type = sentence(p.TYPE)
  const opento = sentence(p.OPENTO)
  const materials = sentence(p.MATERIALS)
  const parts = [type && `${type}.`, opento && `${opento}.`, materials && `Accepts: ${materials}.`].filter(Boolean)
  return parts.join(' ') || 'Solid waste drop-off site.'
}

/** True for a site that serves only businesses; it is not a place residents can use. */
export function isBusinessesOnly(opento) {
  return /^businesses\s+only$/i.test(clean(opento))
}

/**
 * Drop-off sites from the Wake layer: { sites, skipped }. One per OPERATOR (first by feature order wins); features with
 * no OPERATOR or point are dropped, and "Businesses only" sites are counted in `skipped`, not published.
 */
export function groupDropoffs(features) {
  const seen = new Set()
  const sites = []
  let skipped = 0
  for (const f of features) {
    const p = f.properties ?? {}
    const name = clean(p.OPERATOR)
    const pt = f.geometry?.coordinates
    if (!name || !Array.isArray(pt) || seen.has(name.toLowerCase())) continue
    if (isBusinessesOnly(p.OPENTO)) {
      skipped++
      continue
    }
    seen.add(name.toLowerCase())
    sites.push({
      name,
      address: clean(p.ADDRESS) || undefined,
      hours: clean(p.HOURS) || undefined,
      description: dropoffDescription(p),
      pt,
    })
  }
  return { sites, skipped }
}
