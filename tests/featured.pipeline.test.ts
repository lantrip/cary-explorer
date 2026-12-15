// Team content sheet, featured tab (#134): row rules, sheet snapshot step, the build artifact and the publish step.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { checkBudgets } from '../pipeline/scripts/check-budgets.mjs'
import { easternDate, FEATURED_COLUMNS, FEATURED_REQUIRED, NOTE_MAX, validateFeaturedFile, validateFeaturedRows } from '../pipeline/lib/featured.mjs'
import { readRelease } from '../pipeline/lib/release.mjs'
import { loadRegistry, runSnapshots, validateRegistry } from '../pipeline/lib/snapshot-core.mjs'
import { readSheet } from '../pipeline/lib/team-content.mjs'
import { build, reportFeatured } from '../pipeline/scripts/build-catalog.mjs'
// @ts-expect-error untyped .mjs pipeline modules
import { publish } from '../pipeline/scripts/publish.mjs'
import { builtCatalog } from './helpers/builtCatalog'

const fixtureDir = fileURLToPath(new URL('./fixtures/team-featured', import.meta.url))
const registryPath = fileURLToPath(new URL('../pipeline/sources.config.json', import.meta.url))
const dataDir = fileURLToPath(new URL('../public/data', import.meta.url))
const SHEET_URL = 'https://docs.google.com/spreadsheets/d/e/TEST-ONLY/pub?output=csv'
const TODAY = '2026-12-15'
const placeIds = new Set(['park-a', 'trail-b'])

const goodRow = (over: Record<string, string> = {}) => ({ place_id: 'park-a', start: '2026-12-10', end: '2026-12-31', note: 'A made-up note.', publish: 'yes', ...over })
const toRows = (list: Record<string, string>[]) => list.map((r, i) => ({ row: i + 2, ...r }))
const check = (over: Record<string, string>) => validateFeaturedRows(toRows([goodRow(over)]), { placeIds, today: TODAY })
const reasonOf = (over: Record<string, string>) => check(over).problems.map((p) => [p.column, p.reason])

describe('validateFeaturedRows', () => {
  it('accepts a good row and keeps the sheet row number', () => {
    expect(check({})).toEqual({ entries: [{ placeId: 'park-a', start: '2026-12-10', end: '2026-12-31', note: 'A made-up note.', row: 2 }], problems: [], expired: 0 })
  })
  it('leaves the note out when it is empty, and collapses spaces', () => {
    expect(check({ note: '' }).entries[0]).toEqual({ placeId: 'park-a', start: '2026-12-10', end: '2026-12-31', row: 2 })
    expect(check({ note: '  two   words ' }).entries[0].note).toBe('two words')
  })
  it('rejects a place that is not in the catalog, or missing', () => {
    expect(check({ place_id: 'park-zzz' }).problems).toEqual([{ row: 2, column: 'place_id', reason: 'not a place in the catalog' }])
    expect(reasonOf({ place_id: '' })).toEqual([['place_id', 'missing']])
  })
  it('rejects missing, badly formatted and impossible dates', () => {
    expect(reasonOf({ start: '' })).toEqual([['start', 'missing']])
    expect(reasonOf({ start: '12/15/2026' })).toEqual([['start', 'must be a date as YYYY-MM-DD']])
    expect(reasonOf({ end: '2026-02-30' })).toEqual([['end', 'must be a date as YYYY-MM-DD']])
    expect(reasonOf({ end: '' })).toEqual([['end', 'missing']])
  })
  it('rejects a start after the end, but allows one day', () => {
    expect(reasonOf({ start: '2026-12-31', end: '2026-12-20' })).toEqual([['end', 'is before the start date']])
    expect(check({ start: '2026-12-20', end: '2026-12-20' }).entries).toHaveLength(1)
  })
  it('allows a span of 92 days and rejects a longer one', () => {
    expect(check({ start: '2026-12-20', end: '2027-03-22' }).entries).toHaveLength(1)
    expect(reasonOf({ start: '2026-12-20', end: '2027-03-23' })).toEqual([['end', 'more than 92 days after the start date']])
  })
  it('drops expired rows silently, and counts them', () => {
    const r = validateFeaturedRows(toRows([goodRow({ end: '2026-12-14' }), goodRow({ end: '2026-12-15' }), goodRow({ end: '2026-12-01', place_id: 'gone' })]), { placeIds, today: TODAY })
    expect(r.expired).toBe(2)
    expect(r.problems).toEqual([])
    expect(r.entries.map((e) => e.row)).toEqual([3])
  })
  it('rejects an email or phone number in the note, and a note over 140 characters', () => {
    expect(reasonOf({ note: 'Ask pat@example.org' })).toEqual([['note', 'looks like an email address']])
    expect(reasonOf({ note: 'Call 919-555-0100' })).toEqual([['note', 'looks like a phone number']])
    expect(check({ note: 'x'.repeat(NOTE_MAX) }).entries).toHaveLength(1)
    expect(reasonOf({ note: 'x'.repeat(NOTE_MAX + 1) })).toEqual([['note', 'longer than 140 characters']])
  })
  it('never puts cell text in a problem, and skips drafts without a problem', () => {
    const r = validateFeaturedRows(toRows([goodRow({ note: 'Ask pat@example.org', place_id: 'secret-id' }), goodRow({ publish: 'no', start: 'nonsense' })]), { placeIds, today: TODAY })
    expect(r.problems).toHaveLength(2)
    expect(JSON.stringify(r)).not.toMatch(/pat@|secret-id|nonsense/)
  })
  it('sorts by start, then row, and does not throw on odd input', () => {
    const rows = toRows([goodRow({ start: '2026-12-12' }), goodRow({ start: '2026-12-10', place_id: 'trail-b' }), goodRow({ start: '2026-12-12', place_id: 'trail-b' })])
    expect(validateFeaturedRows(rows, { placeIds, today: TODAY }).entries.map((e) => e.row)).toEqual([3, 2, 4])
    expect(validateFeaturedRows(undefined as never, { placeIds, today: TODAY }).entries).toEqual([])
    expect(() => validateFeaturedRows([{ row: 2, publish: 'yes' }], { placeIds, today: TODAY })).not.toThrow()
  })
})

describe('easternDate', () => {
  it('is the New York calendar day', () => {
    expect(easternDate(new Date('2026-12-16T03:30:00Z'))).toBe('2026-12-15')
    expect(easternDate(new Date('2026-07-01T03:59:00Z'))).toBe('2026-06-30')
    expect(easternDate(new Date('2026-07-01T04:00:00Z'))).toBe('2026-07-01')
  })
})

describe('validateFeaturedFile', () => {
  const entry = { placeId: 'park-a', start: '2026-12-10', end: '2026-12-31', row: 2 }
  it('accepts good entries and rejects bad ones', () => {
    expect(validateFeaturedFile({ entries: [entry, { ...entry, note: 'ok' }] }, placeIds)).toEqual([])
    expect(validateFeaturedFile([], placeIds)).toHaveLength(1)
    expect(validateFeaturedFile({ entries: [{ ...entry, placeId: 'nope' }] }, placeIds).join()).toMatch(/placeId/)
    expect(validateFeaturedFile({ entries: [{ ...entry, start: '2027-01-01' }] }, placeIds).join()).toMatch(/after end/)
    expect(validateFeaturedFile({ entries: [{ ...entry, end: 'x' }] }, placeIds).join()).toMatch(/dates/)
  })
})

describe('sheet columns and registry', () => {
  it('reads the featured columns, dropping any other column, and needs no curated columns', () => {
    const csv = 'place_id,Start,END,note,publish,Contact\ncary-park-a,2026-12-10,2026-12-31,Hi,YES,pat@example.org\n'
    const { columns, rows } = readSheet(csv, FEATURED_COLUMNS, FEATURED_REQUIRED)
    expect(columns).toEqual(FEATURED_COLUMNS)
    expect(rows).toEqual([{ row: 2, place_id: 'cary-park-a', start: '2026-12-10', end: '2026-12-31', note: 'Hi', publish: 'YES' }])
    expect(() => readSheet('place_id,start,publish\nx,y,yes', FEATURED_COLUMNS, FEATURED_REQUIRED)).toThrow(/end/)
  })

  it('has a valid sheet-csv entry for team-featured that keeps the link out of the repo', async () => {
    const registry = await loadRegistry(registryPath)
    expect(validateRegistry(registry)).toEqual([])
    const s = registry.find((r: { id: string }) => r.id === 'team-featured')
    expect(s).toMatchObject({ type: 'sheet-csv', licenceStatus: 'open', attribution: 'Cary Explorer team', dir: 'team/featured', cadence: 'weekly', enabled: true })
    expect(s?.fields).toEqual(FEATURED_COLUMNS)
    expect(JSON.stringify(s)).not.toMatch(/\/d\/e\/|output=csv/)
    expect(JSON.stringify(s)).toMatch(/CONTENT_SHEET_FEATURED_CSV/)
  })

  let tmp: string
  beforeEach(() => {
    tmp = mkdtempSync(join(tmpdir(), 'featured-sheet-'))
  })
  afterEach(() => rmSync(tmp, { recursive: true, force: true }))
  const fakeFetch = (body: string) => async () => ({
    ok: true,
    status: 200,
    headers: { get: () => null },
    arrayBuffer: async () => new TextEncoder().encode(body).buffer,
  })
  const run = async (env: Record<string, string>, fetchFn: unknown, log: string[] = []) => {
    const sources = (await loadRegistry(registryPath)).filter((s: { id: string }) => s.id === 'team-featured')
    return runSnapshots({ sources, outRoot: tmp, lastRunPath: join(tmp, 'last.json'), env, fetch: fetchFn as typeof fetch, now: () => new Date('2026-12-14T09:00:00Z'), log: (m) => log.push(m) })
  }

  it('with no link: skipped, no network, nothing written', async () => {
    const log: string[] = []
    const never = async () => {
      throw new Error('network used')
    }
    expect((await run({}, never, log)).ok).toBe(true)
    expect(log).toEqual(['team-featured: no sheet configured, skipped'])
    expect(existsSync(join(tmp, 'team', 'featured'))).toBe(false)
  })

  it('with a link: keeps only the allowlisted columns of published rows', async () => {
    const body = 'place_id,start,end,note,publish,Contact\ncary-park-a,2026-12-10,2026-12-31,Hi,yes,pat@example.org\ncary-park-b,2026-12-10,2026-12-31,Draft,no,sam@example.org\n'
    const r = await run({ CONTENT_SHEET_FEATURED_CSV: SHEET_URL }, fakeFetch(body))
    expect(r.ok).toBe(true)
    const dir = join(tmp, 'team', 'featured')
    expect(JSON.parse(readFileSync(join(dir, 'data.json'), 'utf8'))).toEqual([{ row: 2, place_id: 'cary-park-a', start: '2026-12-10', end: '2026-12-31', note: 'Hi', publish: 'yes' }])
    expect(JSON.parse(readFileSync(join(dir, 'meta.json'), 'utf8'))).toMatchObject({ sourceId: 'team-featured', recordCount: 1, draftRowsLeftOut: 1 })
    expect(readFileSync(join(dir, 'data.json'), 'utf8') + readFileSync(join(dir, 'meta.json'), 'utf8')).not.toMatch(/example\.org|Contact|TEST-ONLY/)
  })
})

describe('build with the featured fixture', () => {
  it('with no snapshot there is no featured report and no artifact', { timeout: 60_000 }, () => {
    const base = builtCatalog()
    expect(base.featured).toBeNull()
    expect(base.outputs['featured.json']).toBeUndefined()
    expect(base.catalog.sources.some((s) => (s as { id: string }).id === 'team-featured')).toBe(false)
  })

  it('keeps the good rows, reports the bad ones, and adds no places', { timeout: 60_000 }, () => {
    const base = builtCatalog()
    const r = build({ write: false, featuredDir: fixtureDir, today: TODAY })
    expect(r.featured).toMatchObject({ entries: 3, skipped: 7, expired: 1 })
    expect(r.featured?.problems.map((p) => [p.row, p.column])).toEqual([[6, 'place_id'], [7, 'start'], [8, 'end'], [9, 'end'], [10, 'note'], [11, 'note'], [12, 'note']])
    expect(JSON.stringify(r.featured)).not.toMatch(/example\.org|555|no-such-place|12\/15/)
    expect(JSON.parse(r.outputs['featured.json']).entries.map((e: { row: number }) => e.row)).toEqual([2, 3, 4])
    expect(r.catalog.places).toEqual(base.catalog.places)
    expect(r.outputs['catalog.json']).toBe(base.outputs['catalog.json'])
  })

  it('writes no artifact when every row is expired', { timeout: 60_000 }, () => {
    const r = build({ write: false, featuredDir: fixtureDir, today: '2027-07-01' })
    expect(r.featured).toMatchObject({ entries: 0, expired: 11 })
    expect(r.outputs['featured.json']).toBeUndefined()
  })
})

describe('report', () => {
  it('adds the featured counts next to teamContent when there is a run report', () => {
    const dir = mkdtempSync(join(tmpdir(), 'featured-report-'))
    try {
      const featured = { entries: 1, skipped: 1, expired: 2, problems: [{ row: 4, column: 'end', reason: 'is before the start date' }] }
      reportFeatured(featured, join(dir, 'missing.json'))
      expect(existsSync(join(dir, 'missing.json'))).toBe(false)
      writeFileSync(join(dir, 'last.json'), JSON.stringify({ startedAt: 'x', teamContent: { published: 0 } }))
      reportFeatured(featured, join(dir, 'last.json'))
      expect(JSON.parse(readFileSync(join(dir, 'last.json'), 'utf8'))).toEqual({ startedAt: 'x', teamContent: { published: 0 }, featured })
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe('publish', () => {
  let dir: string
  const p = (...s: string[]) => join(dir, ...s)
  const write = (path: string, v: unknown) => {
    mkdirSync(join(path, '..'), { recursive: true })
    writeFileSync(path, JSON.stringify(v))
  }
  const fields = [
    ['address', 'Address'], ['entrances', 'Entrances'], ['parking', 'Parking'], ['restrooms', 'Restrooms'],
    ['pavedSurface', 'Paved surface'], ['stepsSlope', 'Steps and slope'], ['wheelchair', 'Wheelchair access'],
    ['hours', 'Hours'], ['water', 'Drinking water'], ['dogPark', 'Dog park'], ['playground', 'Playground'],
    ['picnicShelter', 'Picnic shelter'], ['walkingTrails', 'Walking trails'], ['phone', 'Phone'],
  ].map(([key, label]) => ({ key, label, status: 'unknown' }))
  const stage = () => {
    const place = { id: 'a', name: 'a', aliases: [], category: 'park', municipality: 'Cary', county: 'Wake', centroid: [-78.8, 35.8], bbox: [-78.81, 35.79, -78.79, 35.81], description: 'generated', sourceIds: ['src-a'] }
    write(p('staging', 'catalog.json'), { sources: [{ id: 'src-a', title: 'src-a dataset', name: 'src-a', url: 'https://example.org/x', license: 'CC0 1.0', retrievedAt: '2026-11-06T12:00:00.000Z' }], places: [place] })
    write(p('staging', 'layers', 'parks.geojson'), { type: 'FeatureCollection', features: [{ type: 'Feature', properties: { placeId: 'a' }, geometry: { type: 'Polygon', coordinates: [[[-78.8, 35.8], [-78.79, 35.8], [-78.79, 35.81], [-78.8, 35.8]]] } }] })
    write(p('staging', 'relationships.json'), { relationships: [] })
    write(p('staging', 'places', 'a.json'), { id: 'a', fields })
  }
  const run = () => publish({ stagingDir: p('staging'), outDir: p('out'), lastRunPath: p('last-run.json'), overridesPath: p('overrides.json'), env: {} })
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'featured-publish-'))
    stage()
  })
  afterEach(() => rmSync(dir, { recursive: true, force: true }))

  it('without featured.json the manifest has no featured artifact', () => {
    const res = run()
    expect(res.errors).toEqual([])
    const m = JSON.parse(readFileSync(p('out', 'manifest.json'), 'utf8'))
    expect(m.artifacts.featured).toBeUndefined()
    expect(readRelease(p('out')).featuredPath).toBeUndefined()
  })

  it('publishes a hashed featured artifact, lists it in the manifest, and prunes it when the entries go', () => {
    const without = JSON.parse((run(), readFileSync(p('out', 'manifest.json'), 'utf8')))
    write(p('staging', 'featured.json'), { entries: [{ placeId: 'a', start: '2026-12-10', end: '2026-12-31', row: 2 }] })
    expect(run().ok).toBe(true)
    const m = JSON.parse(readFileSync(p('out', 'manifest.json'), 'utf8'))
    expect(m.artifacts.featured).toMatch(/^featured\.[0-9a-f]{12}\.json$/)
    expect(m.version).not.toBe(without.version)
    const release = readRelease(p('out'))
    expect(JSON.parse(readFileSync(release.featuredPath as string, 'utf8')).entries).toHaveLength(1)
    const checked = checkBudgets({ dataDir: p('out'), distDir: p('no-dist'), budgets: { manifest: 4096, catalog: 204800, relationships: 51200, layer: 153600, place: 4096, initialData: 262144, jsBundle: 237568, featured: 8192 } })
    expect(checked.rows.find((x) => x.file === m.artifacts.featured)).toMatchObject({ ok: true, limit: 8192 })
    rmSync(p('staging', 'featured.json'))
    expect(run().ok).toBe(true) // first run keeps the previous release's files
    expect(run().ok).toBe(true)
    expect(readdirSync(p('out')).filter((f) => f.startsWith('featured.'))).toEqual([])
  })

  it('blocks a release whose entry names a place that is not in the catalog', () => {
    write(p('staging', 'featured.json'), { entries: [{ placeId: 'gone', start: '2026-12-10', end: '2026-12-31', row: 2 }] })
    const r = run()
    expect(r.ok).toBe(false)
    expect(r.errors.join()).toMatch(/featured/)
  })
})

describe('the committed release', () => {
  it('has no featured artifact while no sheet is configured', () => {
    expect(readRelease(dataDir).featuredPath).toBeUndefined()
  })
})
