// Neighbourhood name rules, grouping, the release gate and the committed release artifact (issue #144).
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  buildNeighborhoods,
  cleanName,
  collapseSpaces,
  isPlaceholder,
  moveTrailingThe,
  slugOf,
  stripTails,
  titleCaseIfShouting,
  validateNeighborhoods,
  type NeighborhoodsFile,
  isParcelName,
  stripTownCode,
} from '../pipeline/lib/neighborhoods.mjs'
import { readRelease } from '../pipeline/lib/release.mjs'
// The study-area bounds from pipeline/lib/validate.mjs (that module has no type declarations).
const BOUNDS = { lonMin: -80.0, lonMax: -77.8, latMin: 35.0, latMax: 36.6 }

const box = (w: number, s: number, e: number, n: number) => ({ type: 'Polygon', coordinates: [[[w, s], [e, s], [e, n], [w, n], [w, s]]] })
const rec = (areaname: string | null, type: string | null, geometry: unknown = box(-78.8, 35.7, -78.79, 35.71)) => ({ properties: { areaname, type }, geometry })

describe('name cleaning rules', () => {
  it('trims and collapses spaces', () => expect(collapseSpaces('  Preston   Village ')).toBe('Preston Village'))
  it('moves a trailing ", The" to the front', () => {
    expect(moveTrailingThe('Highlands, The')).toBe('The Highlands')
    expect(moveTrailingThe('Park at West Lake, Commons')).toBe('Park at West Lake, Commons')
  })
  it('drops phase and section tails', () => {
    expect(stripTails('Silverlake Ph 1')).toBe('Silverlake')
    expect(stripTails('Woods of Kildaire Ph5')).toBe('Woods of Kildaire')
    expect(stripTails('Westlake Phase III')).toBe('Westlake')
    expect(stripTails('Oakwood Sec 3')).toBe('Oakwood')
    expect(stripTails('Oakwood Section 2')).toBe('Oakwood')
    expect(stripTails('Cary Park MR-3')).toBe('Cary Park')
    expect(stripTails('Greystone SF4A,B,C')).toBe('Greystone')
    expect(stripTails('Preston Village North')).toBe('Preston Village North')
  })
  it('flags placeholders', () => {
    expect(isPlaceholder('')).toBe(true)
    expect(isPlaceholder('UNDEVELOPED PARCEL')).toBe(true)
    expect(isPlaceholder('A1')).toBe(true)
    expect(isPlaceholder('Ash')).toBe(false)
  })
  it('title-cases only ALL CAPS names', () => {
    expect(titleCaseIfShouting('CHURCH STREET TOWNES')).toBe('Church Street Townes')
    expect(titleCaseIfShouting('PARK AT WEST LAKE')).toBe('Park at West Lake')
    expect(titleCaseIfShouting('MacGregor Downs')).toBe('MacGregor Downs')
  })
  it('cleanName chains the rules and returns null for placeholders', () => {
    expect(cleanName('  Highlands, The ')).toBe('The Highlands')
    expect(cleanName('LOCHMERE PH 2')).toBe('Lochmere')
    expect(cleanName('UNDEV 12')).toBeNull()
    expect(cleanName(null)).toBeNull()
    expect(cleanName('Ph 2')).toBeNull()
  })
  it('slugs are lowercase and URL-safe', () => expect(slugOf('Arlington Park @ Amberly')).toBe('arlington-park-amberly'))
})

describe('parcel and owner names', () => {
  it('are not neighbourhoods, so they are dropped', () => {
    for (const n of ['Slade Property', 'Barbee Road Tract', 'Glenn Sietchek', 'Wrenn Properties']) {
      expect(isParcelName(n)).toBe(true)
      expect(cleanName(n)).toBeNull()
    }
    expect(isParcelName('Preston Village')).toBe(false)
  })
  it('lose a trailing town code', () => {
    expect(stripTownCode('Hampton Place (TOM)')).toBe('Hampton Place')
    expect(cleanName('McCrimmon at the Park (TOC)')).toBe('McCrimmon at the Park')
  })
})

describe('grouping', () => {
  const out = buildNeighborhoods([
    rec('Lochmere Ph 1', 'Residential', box(-78.8, 35.7, -78.79, 35.71)),
    rec('LOCHMERE', 'Residential', box(-78.81, 35.69, -78.78, 35.72)),
    rec('Lochmere Phase 2', 'Residential', box(-78.8, 35.7, -78.795, 35.705)),
    rec('Highlands, The', 'Residential'),
    rec('Cary Elementary', 'School'),
    rec('Nameless', null),
    rec('UNDEV LAND', 'Residential'),
  ])
  it('keeps residential records only and merges same-named ones', () => {
    expect(out.sourceId).toBe('cary-residential-boundaries')
    expect(out.neighborhoods.map((h) => h.name)).toEqual(['Lochmere', 'The Highlands'])
  })
  it('unions boxes and puts the point at the largest record centre', () => {
    const h = out.neighborhoods[0]
    expect(h.id).toBe('cary-hood-lochmere')
    expect(h.bbox).toEqual([-78.81, 35.69, -78.78, 35.72])
    expect(h.point).toEqual([-78.795, 35.705])
  })
  it('rounds to 5 decimals and sorts by name', () => {
    const r = buildNeighborhoods([rec('Zed Place', 'Residential', box(-78.123456789, 35.1, -78.1, 35.2)), rec('Abbey', 'Residential')])
    expect(r.neighborhoods.map((h) => h.name)).toEqual(['Abbey', 'Zed Place'])
    expect(r.neighborhoods[1].bbox[0]).toBe(-78.12346)
  })
})

describe('release gate', () => {
  const ok = { id: 'cary-hood-a', name: 'A Place', bbox: [-78.8, 35.7, -78.7, 35.8], point: [-78.75, 35.75] }
  const file = (...h: object[]) => ({ sourceId: 'cary-residential-boundaries', neighborhoods: h })
  it('accepts a valid file', () => expect(validateNeighborhoods(file(ok), BOUNDS)).toEqual([]))
  it('rejects duplicate ids, empty names, bad boxes and stray points', () => {
    expect(validateNeighborhoods(file(ok, ok), BOUNDS).join()).toMatch(/duplicate id/)
    expect(validateNeighborhoods(file({ ...ok, name: ' ' }), BOUNDS).join()).toMatch(/name/)
    expect(validateNeighborhoods(file({ ...ok, bbox: [-70, 35.7, -69, 35.8], point: [-69.5, 35.75] }), BOUNDS).join()).toMatch(/outside study area/)
    expect(validateNeighborhoods(file({ ...ok, point: [-78.0, 35.75] }), BOUNDS).join()).toMatch(/point outside its bbox/)
    expect(validateNeighborhoods({ neighborhoods: 1 }, BOUNDS).join()).toMatch(/must be/)
  })
})

describe('committed release', () => {
  const dataDir = join(__dirname, '..', 'public', 'data')
  const release = readRelease(dataDir) as ReturnType<typeof readRelease> & { neighborhoodsPath?: string }
  const data = JSON.parse(readFileSync(release.neighborhoodsPath!, 'utf8')) as NeighborhoodsFile

  it('lists the artifact and credits the source', () => {
    expect(release.manifest.artifacts.neighborhoods).toMatch(/^neighborhoods\.[0-9a-f]{12}\.json$/)
    const src = (release.manifest.sources as { id: string; sourceModified?: string }[]).find((s) => s.id === 'cary-residential-boundaries')
    expect(src?.sourceModified).toBeTruthy()
  })
  it('has a sensible count, unique ids and valid shapes', () => {
    expect(data.sourceId).toBe('cary-residential-boundaries')
    expect(data.neighborhoods.length).toBeGreaterThan(600)
    expect(data.neighborhoods.length).toBeLessThan(800)
    expect(new Set(data.neighborhoods.map((h) => h.id)).size).toBe(data.neighborhoods.length)
    expect(validateNeighborhoods(data, BOUNDS)).toEqual([])
  })
  it('includes the known neighbourhoods and no non-residential names', () => {
    const names = data.neighborhoods.map((h) => h.name)
    for (const n of ['Preston Village', 'Lochmere', 'Devereaux', 'The Highlands']) expect(names).toContain(n)
    expect(names.some((n) => /\b(school|elementary|library|hospital|cemetery|town of cary)\b/i.test(n))).toBe(false)
    expect(names.some((n) => /^UNDEV/i.test(n) || /,\s*the$/i.test(n))).toBe(false)
  })
})
