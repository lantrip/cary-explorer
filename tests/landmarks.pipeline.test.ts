// Town of Cary historic landmarks: helpers, the fake fixture, and the registry entry plus licence gate.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { LANDMARKS_URL, LANDMARK_DESCRIPTION_MAX, LANDMARK_FIELDS, duplicatesExisting, groupLandmarks, landmarkDescription, landmarkName, landmarkUrl } from '../pipeline/lib/landmarks.mjs'
import { validateRegistry } from '../pipeline/lib/snapshot-core.mjs'

const root = join(fileURLToPath(new URL('.', import.meta.url)), '..')
const fixture = JSON.parse(readFileSync(join(root, 'tests', 'fixtures', 'cary-landmarks', 'data.geojson'), 'utf8'))
const registry = JSON.parse(readFileSync(join(root, 'pipeline', 'sources.config.json'), 'utf8')) as Record<string, unknown>[]
const entry = registry.find((s) => s.id === 'cary-landmarks') as Record<string, unknown>

describe('landmarkName', () => {
  it('replaces line breaks and tags with a space and collapses whitespace', () => {
    expect(landmarkName('Cary Arts Center<br>(former Cary High School)')).toBe('Cary Arts Center (former Cary High School)')
    expect(landmarkName('  A <b>B</b>  C ')).toBe('A B C')
    expect(landmarkName(null)).toBe('')
  })
})

describe('landmarkName entities', () => {
  it('decodes common entities after stripping tags', () => {
    expect(landmarkName('A &amp; B&nbsp;C &quot;D&quot; E&#39;s')).toBe('A & B C "D" E\'s')
  })
})

describe('landmarkUrl', () => {
  it('keeps a carync.gov https page and drops the fragment', () => {
    expect(landmarkUrl('https://www.carync.gov/x/y#ad-image-0')).toBe('https://www.carync.gov/x/y')
  })
  it('falls back to the landmarks page for anything else', () => {
    expect(landmarkUrl('http://www.carync.gov/x')).toBe(LANDMARKS_URL)
    expect(landmarkUrl('https://example.com/x')).toBe(LANDMARKS_URL)
    expect(landmarkUrl('https://carync.gov.evil.example/x')).toBe(LANDMARKS_URL)
    expect(landmarkUrl('')).toBe(LANDMARKS_URL)
  })
})

describe('landmarkDescription', () => {
  it('uses our own wording and skips missing parts', () => {
    expect(landmarkDescription({ designated: '2001', built: 'c. 1900' })).toBe('Town of Cary historic landmark, designated in 2001. Built c. 1900.')
    expect(landmarkDescription({ built: 'c. 1900.' })).toBe('Town of Cary historic landmark. Built c. 1900.')
    expect(landmarkDescription({ designated: '2001' })).toBe('Town of Cary historic landmark, designated in 2001.')
    expect(landmarkDescription({})).toBe('Town of Cary historic landmark.')
  })
  it('fits the description limit', () => {
    const d = landmarkDescription({ designated: '2001', built: 'word '.repeat(200) })
    expect(d.length).toBeLessThanOrEqual(LANDMARK_DESCRIPTION_MAX)
  })
})

describe('groupLandmarks', () => {
  const { landmarks, skipped } = groupLandmarks(fixture.features)
  it('maps fields, dedupes by OBJECTID and skips features without a point', () => {
    expect(landmarks).toHaveLength(2)
    expect(skipped).toBe(2)
    expect(landmarks[0]).toMatchObject({
      id: '9999',
      name: 'DEMO LANDMARK FOR TESTS (fake)',
      address: '1 Fake Street',
      url: LANDMARKS_URL,
      pt: [-78.78, 35.79],
      description: 'Town of Cary historic landmark, designated in 2001. Built c. 1900.',
    })
  })
  it('keeps a record own page and drops placeholder addresses', () => {
    expect(landmarks[1].url).toBe('https://www.carync.gov/fake/own-page')
    expect(landmarks[1].address).toBeUndefined()
  })
  it('never carries picture, notes or SSN, even when the input has them', () => {
    expect(JSON.stringify(landmarks)).not.toMatch(/FAKE PICTURE|FAKE NOTES|FAKE SSN/)
    expect(LANDMARK_FIELDS.join(' ')).not.toMatch(/Picture|Notes|SSN/)
  })
})

describe('published catalog', () => {
  const pub = join(root, 'public', 'data')
  const manifest = JSON.parse(readFileSync(join(pub, 'manifest.json'), 'utf8'))
  const places = JSON.parse(readFileSync(join(pub, manifest.artifacts.catalog), 'utf8')).places as { id: string; sourceIds: string[] }[]
  const ids = JSON.parse(readFileSync(join(root, 'pipeline', 'ids.json'), 'utf8')) as Record<string, string>
  it('has exactly 9 landmark places and none of the 4 skipped duplicates', () => {
    expect(places.filter((p) => p.sourceIds.includes('cary-landmarks'))).toHaveLength(9)
    const skipped = ['arts-center', 'hillcrest-cemetery', 'page-walker-hotel', 'white-plains-cemetery']
    const reserved = Object.values(ids).filter((id) => id.startsWith('cary-landmark-') && skipped.some((s) => id.includes(s)))
    expect(reserved).toHaveLength(4)
    for (const id of reserved) expect(places.some((p) => p.id === id)).toBe(false)
  })
})

describe('registry entry', () => {
  it('is on with an open licence status, and the registry is valid', () => {
    expect(entry.enabled).toBe(true)
    expect(entry.licenceStatus).toBe('open')
    expect(entry.licence).toMatch(/permission/i)
    expect(entry.attribution).toBe('Town of Cary, Historic Preservation')
    expect(validateRegistry(registry)).toEqual([])
  })
  it('requests only the allowlisted fields', () => {
    expect(entry.fields).toEqual(LANDMARK_FIELDS)
  })
  it('would still be rejected by the licence gate if its status were not open', () => {
    const errors = validateRegistry([{ ...entry, licenceStatus: 'unclear' }])
    expect(errors.join('\n')).toMatch(/enabled source must have licenceStatus "open"/)
  })
})

describe('duplicatesExisting', () => {
  const existing = [{ name: 'Demo Place Park', centroid: [-78.78, 35.79] as [number, number] }]
  const at = (name: string, lon: number) => ({ name, pt: [lon, 35.79] as [number, number] })
  it('skips a near place that shares a significant word', () => {
    expect(duplicatesExisting(at('DEMO PLACE Cemetery', -78.7801), existing)).toBe(true)
  })
  it('keeps a near place with no shared significant word, or only generic ones', () => {
    expect(duplicatesExisting(at('Other Thing', -78.7801), existing)).toBe(false)
    expect(duplicatesExisting(at('The Cary House', -78.7801), [{ name: 'Cary Park', centroid: [-78.78, 35.79] }])).toBe(false)
  })
  it('keeps a near place that shares only one of several significant words', () => {
    expect(duplicatesExisting(at('Demo Other', -78.7801), [{ name: 'Demo Different', centroid: [-78.78, 35.79] }])).toBe(false)
  })
  it('keeps a landmark when the existing name is a single word that appears in it', () => {
    expect(duplicatesExisting(at('DEMO NANCY JONES HOUSE', -78.7801), [{ name: 'Jones Park', centroid: [-78.78, 35.79] }])).toBe(false)
  })
  it('skips when the smaller name has two or more words inside the larger', () => {
    expect(duplicatesExisting(at('Demo-Walker Hotel', -78.7801), [{ name: 'Demo-Walker Arts and History Center', centroid: [-78.78, 35.79] }])).toBe(true)
  })
  it('keeps a far place even with a shared word', () => {
    expect(duplicatesExisting(at('Demo Place Hall', -78.77), existing)).toBe(false)
  })
})
