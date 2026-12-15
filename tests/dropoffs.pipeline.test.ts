// Wake solid waste drop-off sites (issue #138): helper unit tests plus checks on the committed release.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { dropoffDescription, groupDropoffs, isBusinessesOnly } from '../pipeline/lib/dropoffs.mjs'
import { readRelease } from '../pipeline/lib/release.mjs'
import { buildVisitFields } from '../pipeline/lib/visit.mjs'

const feat = (props: Record<string, unknown>, pt: [number, number] | null = [-78.85, 35.68]) => ({
  properties: props,
  geometry: pt ? { type: 'Point', coordinates: pt } : null,
})

describe('dropoffDescription', () => {
  it('joins type, who it is open to and materials', () => {
    expect(dropoffDescription({ TYPE: 'Recycling Facility', OPENTO: 'Residents only', MATERIALS: 'Cardboard, Tires' })).toBe(
      'Recycling Facility. Residents only. Accepts: Cardboard, Tires.',
    )
  })
  it('trims, collapses spaces and never doubles full stops', () => {
    expect(dropoffDescription({ TYPE: ' Landfill. ', OPENTO: 'Residents   and Businesses.', MATERIALS: 'Garbage. ' })).toBe(
      'Landfill. Residents and Businesses. Accepts: Garbage.',
    )
  })
  it('leaves out blank parts', () => {
    expect(dropoffDescription({ TYPE: 'Landfill', OPENTO: null, MATERIALS: ' ' })).toBe('Landfill.')
    expect(dropoffDescription({})).toBe('Solid waste drop-off site.')
  })
})

describe('isBusinessesOnly', () => {
  it('matches only the businesses-only wording', () => {
    expect(isBusinessesOnly('Businesses only')).toBe(true)
    expect(isBusinessesOnly(' businesses  ONLY ')).toBe(true)
    expect(isBusinessesOnly('Residents and Businesses')).toBe(false)
    expect(isBusinessesOnly(null)).toBe(false)
  })
})

describe('groupDropoffs', () => {
  const base = { OPERATOR: 'Convenience Center #2', TYPE: 'Household Garbage & Recycling Center', ADDRESS: '6120 Old Smithfield Rd, Apex', HOURS: 'Daily, 7 am - 7 pm', OPENTO: 'Residents only', MATERIALS: 'Paper' }
  it('builds name, address, hours and description', () => {
    const { sites, skipped } = groupDropoffs([feat(base)])
    expect(skipped).toBe(0)
    expect(sites[0]).toMatchObject({ name: 'Convenience Center #2', address: '6120 Old Smithfield Rd, Apex', hours: 'Daily, 7 am - 7 pm' })
    expect(sites[0].description).toBe('Household Garbage & Recycling Center. Residents only. Accepts: Paper.')
  })
  it('skips and counts businesses-only sites', () => {
    const { sites, skipped } = groupDropoffs([feat(base), feat({ ...base, OPERATOR: 'Transfer Station', OPENTO: 'Businesses only' })])
    expect(sites.map((s: { name: string }) => s.name)).toEqual(['Convenience Center #2'])
    expect(skipped).toBe(1)
  })
  it('drops duplicates by OPERATOR and features without a name or point', () => {
    expect(groupDropoffs([feat(base), feat(base), feat({ ...base, OPERATOR: 'No Point' }, null), feat({ ...base, OPERATOR: ' ' })]).sites).toHaveLength(1)
  })
})

describe('drop-off visit fields', () => {
  it('knows address and hours from wake-solid-waste and leaves the rest unknown', () => {
    const fields = buildVisitFields({ dropoff: { address: '1 Main St, Apex', hours: 'Daily, 7 am - 7 pm' }, dates: { dropoff: '2026-03-03' } })
    const by = Object.fromEntries(fields.map((f: { key: string }) => [f.key, f]))
    expect(by.address).toMatchObject({ status: 'known', sourceId: 'wake-solid-waste', verifiedAt: '2026-03-03' })
    expect(by.hours).toMatchObject({ status: 'known', value: 'Daily, 7 am - 7 pm', sourceId: 'wake-solid-waste' })
    expect(fields.filter((f: { status: string }) => f.status === 'known')).toHaveLength(2)
  })
})

describe('published drop-off sites', () => {
  const release = readRelease(fileURLToPath(new URL('../public/data', import.meta.url)))
  const catalog = JSON.parse(readFileSync(release.catalogPath, 'utf8')) as {
    places: { id: string; name: string; category: string; coverage: string; description: string; sourceIds: string[] }[]
    sources: { id: string; license: string }[]
  }
  const sites = catalog.places.filter((p) => p.category === 'drop-off')
  const detail = (id: string) =>
    JSON.parse(readFileSync(join(release.placesDir, `${id}.json`), 'utf8')) as { fields: { key: string; status: string; value?: string; sourceId?: string }[] }

  it('publishes the drop-off sites with unique wake-dropoff- ids', () => {
    expect(sites.length).toBeGreaterThanOrEqual(15)
    expect(new Set(sites.map((s) => s.id)).size).toBe(sites.length)
    for (const s of sites) {
      expect(s.id.startsWith('wake-dropoff-')).toBe(true)
      expect(['core', 'nearby']).toContain(s.coverage)
      expect(s.sourceIds).toEqual(['wake-solid-waste'])
      expect(s.description).not.toMatch(/\.\./)
    }
  })
  it('gives every site a known address and known hours', () => {
    for (const s of sites) {
      const f = detail(s.id).fields
      expect(f.find((x) => x.key === 'address')).toMatchObject({ status: 'known', sourceId: 'wake-solid-waste' })
      expect(f.find((x) => x.key === 'hours')).toMatchObject({ status: 'known', sourceId: 'wake-solid-waste' })
    }
  })
  it('does not publish a businesses-only site', () => {
    expect(sites.some((s) => /transfer station/i.test(s.name))).toBe(false)
    expect(sites.some((s) => /businesses only/i.test(s.description))).toBe(false)
  })
  it('credits Wake County GIS under CC BY 4.0', () => {
    expect(catalog.sources.find((x) => x.id === 'wake-solid-waste')?.license).toBe('CC BY 4.0')
    const manifest = release.manifest as { sources: { id: string; attribution: string }[] }
    expect(manifest.sources.find((x) => x.id === 'wake-solid-waste')?.attribution).toBe('Wake County GIS (CC BY 4.0)')
  })
})
