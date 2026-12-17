// NC highway historical markers: helpers, the fake fixture, and the registry entry plus licence gate.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { MARKER_DESCRIPTION_MAX, MARKER_FIELDS, castYear, groupMarkers, markerDescription, titleCase } from '../pipeline/lib/markers.mjs'
import { fetchArcgis } from '../pipeline/lib/fetch-arcgis.mjs'
import { validateRegistry } from '../pipeline/lib/snapshot-core.mjs'

const root = join(fileURLToPath(new URL('.', import.meta.url)), '..')
const fixture = JSON.parse(readFileSync(join(root, 'tests', 'fixtures', 'nc-markers', 'data.geojson'), 'utf8'))
const registry = JSON.parse(readFileSync(join(root, 'pipeline', 'sources.config.json'), 'utf8')) as Record<string, unknown>[]
const entry = registry.find((s) => s.id === 'nc-highway-markers') as Record<string, unknown>

describe('titleCase', () => {
  it('turns ALL CAPS into readable title case', () => {
    expect(titleCase('FIRST PRESBYTERIAN CHURCH')).toBe('First Presbyterian Church')
    expect(titleCase('  BATTLE   OF  THE  NECK ')).toBe('Battle of the Neck')
  })
  it('keeps years, initials, roman numerals, ordinals and acronyms sensible', () => {
    expect(titleCase('CHARLES N. HUNTER 1852-1931')).toBe('Charles N. Hunter 1852-1931')
    expect(titleCase('GEORGE II AND THE N.C. 1ST REGIMENT')).toBe('George II and the N.C. 1st Regiment')
    expect(titleCase('NC STATE FAIR (1900)')).toBe('NC State Fair (1900)')
  })
  it('handles Mc names, apostrophes and hyphens', () => {
    expect(titleCase('MCKINLEY HOUSE')).toBe('McKinley House')
    expect(titleCase("O'NEAL-SMITH")).toBe("O'Neal-Smith")
  })
  it('keeps possessives lower case after the apostrophe but O-surnames and quotes capitalised', () => {
    expect(titleCase("FREEDMEN'S CONVENTION")).toBe("Freedmen's Convention")
    expect(titleCase("ISAAC HUNTER'S TAVERN")).toBe("Isaac Hunter's Tavern")
    expect(titleCase("SAINT MARY'S")).toBe("Saint Mary's")
    expect(titleCase("GOVERNOR'S PALACE")).toBe("Governor's Palace")
    expect(titleCase("ST. AUGUSTINE'S COLLEGE")).toBe("St. Augustine's College")
    expect(titleCase("'ELMWOOD'")).toBe("'Elmwood'")
    expect(titleCase("L. O'B. BRANCH")).toBe("L. O'B. Branch")
  })
})

describe('castYear', () => {
  it('reads the leading year', () => {
    expect(castYear('1987-P')).toBe(1987)
    expect(castYear('1990-PN')).toBe(1990)
    expect(castYear('')).toBeUndefined()
    expect(castYear(null)).toBeUndefined()
  })
})

describe('markerDescription', () => {
  it('uses our own wording with id, year and location', () => {
    expect(markerDescription({ id: 'Z-999', year: 1987, location: 'Fake Street at Imaginary Road in Nowhere.' })).toBe(
      'North Carolina highway historical marker Z-999, cast in 1987. Fake Street at Imaginary Road in Nowhere.',
    )
    expect(markerDescription({ id: 'Z-1', location: null })).toBe('North Carolina highway historical marker Z-1.')
  })
  it('fits the description limit', () => {
    const d = markerDescription({ id: 'Z-999', year: 1987, location: 'word '.repeat(200) })
    expect(d.length).toBeLessThanOrEqual(MARKER_DESCRIPTION_MAX)
    expect(d.endsWith('…')).toBe(true)
  })
})

describe('groupMarkers', () => {
  const { markers, skipped } = groupMarkers(fixture.features)
  it('maps fields, dedupes by MarkerId and skips features without a point', () => {
    expect(markers).toHaveLength(1)
    expect(skipped).toBe(2)
    expect(markers[0]).toMatchObject({ id: 'Z-999', name: 'Demo Marker for Tests (1900)', year: 1987, pt: [-78.78, 35.79] })
    expect(markers[0].description).toBe('North Carolina highway historical marker Z-999, cast in 1987. Fake Street at Imaginary Road in Nowhere.')
  })
  it('never carries plaque text, even when the input has it', () => {
    expect(JSON.stringify(markers)).not.toMatch(/PLAQUE|SKETCH/i)
    expect(MARKER_FIELDS.join(' ')).not.toMatch(/MarkerText|Sketch|Requestor|Notes/)
  })
})

describe('registry entry', () => {
  it('is on with an open licence status, and the registry is valid', () => {
    expect(entry.enabled).toBe(true)
    expect(entry.licenceStatus).toBe('open')
    expect(entry.licence).toMatch(/permission/i)
    expect(validateRegistry(registry)).toEqual([])
  })
  it('requests only the allowlisted fields', () => {
    expect(entry.fields).toEqual(MARKER_FIELDS)
    expect(entry.where).toContain('CountyId = 92')
  })
  it('would still be rejected by the licence gate if its status were not open', () => {
    const errors = validateRegistry([{ ...entry, licenceStatus: 'unclear' }])
    expect(errors.join('\n')).toMatch(/enabled source must have licenceStatus "open"/)
  })
})

describe('arcgis fetcher on a joined layer', () => {
  it('orders by the OID-typed field when the layer reports no objectIdField, and asks for WGS84', async () => {
    const seen: URL[] = []
    const fake = async (url: string | URL) => {
      const u = new URL(String(url))
      seen.push(u)
      const reply = (body: unknown) => ({ ok: true, status: 200, json: async () => body })
      if (!u.pathname.endsWith('/query')) return reply({ maxRecordCount: 2000, fields: [{ name: 'T.OBJECTID', type: 'esriFieldTypeOID' }, { name: 'T.Other', type: 'esriFieldTypeString' }] })
      if (u.searchParams.get('returnCountOnly')) return reply({ count: 0 })
      return reply({ features: [] })
    }
    const raw = await fetchArcgis({ ...(entry as object), url: 'https://example.test/MapServer/0' } as never, { fetch: fake as never })
    expect(raw.idField).toBe('T.OBJECTID')
    expect(seen.every((u) => !u.searchParams.has('outSR') || u.searchParams.get('outSR') === '4326')).toBe(true)
  })
})
