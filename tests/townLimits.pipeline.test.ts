// Checks the committed release's town-limits layer: one WGS84 outline, small, and not tied to any place.
import { describe, expect, it } from 'vitest'
import { readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

type Json = Record<string, any>
const DATA = join(__dirname, '..', 'public', 'data')
const read = (rel: string): Json => JSON.parse(readFileSync(join(DATA, rel), 'utf8'))
const manifest = read('manifest.json')
const rel: string = manifest.artifacts.layers['town-limits']

function* positions(c: any): Generator<number[]> {
  if (typeof c[0] === 'number') yield c
  else for (const x of c) yield* positions(x)
}

describe('town-limits layer', () => {
  it('is listed in the committed manifest', () => {
    expect(rel).toMatch(/^layers\/town-limits\.[0-9a-f]{12}\.geojson$/)
  })

  it('is one (multi)polygon inside Wake County bounds, in WGS84', () => {
    const fc = read(rel)
    expect(fc.features).toHaveLength(1)
    const g = fc.features[0].geometry
    expect(['Polygon', 'MultiPolygon']).toContain(g.type)
    const pts = [...positions(g.coordinates)]
    expect(pts.length).toBeGreaterThan(100)
    // Wake County extent (approx), degrees: a State Plane or Web Mercator value would fall far outside it.
    for (const [lon, lat] of pts) {
      expect(lon).toBeGreaterThan(-78.97)
      expect(lon).toBeLessThan(-78.25)
      expect(lat).toBeGreaterThan(35.52)
      expect(lat).toBeLessThan(36.08)
    }
  })

  it('stays under the size target', () => {
    expect(statSync(join(DATA, rel)).size).toBeLessThan(100 * 1024)
  })

  it('lists its source in the catalog and gives no place a category, id or source from it', () => {
    const catalog = read(manifest.artifacts.catalog)
    expect(catalog.sources.map((s: Json) => s.id)).toContain('cary-town-limits')
    for (const p of catalog.places) {
      expect(p.category).not.toMatch(/town-limits/)
      expect(p.id).not.toMatch(/town-limits/)
      expect(p.sourceIds ?? []).not.toContain('cary-town-limits')
    }
  })
})
