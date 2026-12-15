// Team content sheet, stories tab (#133): row rules, sheet snapshot step, the build artifact and the publish step.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { checkBudgets } from '../pipeline/scripts/check-budgets.mjs'
import { readRelease } from '../pipeline/lib/release.mjs'
import { loadRegistry, runSnapshots, validateRegistry } from '../pipeline/lib/snapshot-core.mjs'
import { PER_PLACE_MAX, STORIES_COLUMNS, STORIES_REQUIRED, TITLE_MAX, URL_MAX, validateStoriesFile, validateStoryRows } from '../pipeline/lib/stories.mjs'
import { readSheet } from '../pipeline/lib/team-content.mjs'
import { build, reportStories } from '../pipeline/scripts/build-catalog.mjs'
// @ts-expect-error untyped .mjs pipeline modules
import { publish } from '../pipeline/scripts/publish.mjs'
import { builtCatalog } from './helpers/builtCatalog'

const fixtureDir = fileURLToPath(new URL('./fixtures/team-stories', import.meta.url))
const registryPath = fileURLToPath(new URL('../pipeline/sources.config.json', import.meta.url))
const dataDir = fileURLToPath(new URL('../public/data', import.meta.url))
const SHEET_URL = 'https://docs.google.com/spreadsheets/d/e/TEST-ONLY/pub?output=csv'
const TODAY = '2026-12-15'
const placeIds = new Set(['park-a', 'trail-b'])

const goodRow = (over: Record<string, string> = {}) => ({
  place_id: 'park-a',
  title: 'Made-up story: a test video',
  type: 'video',
  date: '2026-12-03',
  url: 'https://www.youtube.com/watch?v=FAKE0001',
  publish: 'yes',
  ...over,
})
const toRows = (list: Record<string, string>[]) => list.map((r, i) => ({ row: i + 2, ...r }))
const check = (over: Record<string, string>) => validateStoryRows(toRows([goodRow(over)]), { placeIds, today: TODAY })
const reasonOf = (over: Record<string, string>) => check(over).problems.map((p) => [p.column, p.reason])

describe('validateStoryRows', () => {
  it('accepts a good row and keeps the sheet row number', () => {
    expect(check({})).toEqual({
      stories: { 'park-a': [{ title: 'Made-up story: a test video', type: 'video', date: '2026-12-03', url: 'https://www.youtube.com/watch?v=FAKE0001', row: 2 }] },
      problems: [],
    })
  })
  it('stores the type in lowercase and collapses spaces in the title', () => {
    expect(check({ type: ' Broadcast ' }).stories['park-a'][0].type).toBe('broadcast')
    expect(check({ title: '  two   words ' }).stories['park-a'][0].title).toBe('two words')
  })
  it('rejects a place that is not in the catalog, or missing', () => {
    expect(check({ place_id: 'park-zzz' }).problems).toEqual([{ row: 2, column: 'place_id', reason: 'not a place in the catalog' }])
    expect(reasonOf({ place_id: '' })).toEqual([['place_id', 'missing']])
  })
  it('rejects a missing, long, email or phone title', () => {
    expect(reasonOf({ title: '' })).toEqual([['title', 'missing']])
    expect(reasonOf({ title: 'Ask pat@example.org' })).toEqual([['title', 'looks like an email address']])
    expect(reasonOf({ title: 'Call 919-555-0100' })).toEqual([['title', 'looks like a phone number']])
    expect(check({ title: 'x'.repeat(TITLE_MAX) }).stories['park-a']).toHaveLength(1)
    expect(reasonOf({ title: 'x'.repeat(TITLE_MAX + 1) })).toEqual([['title', 'longer than 120 characters']])
  })
  it('rejects a missing or unknown type', () => {
    expect(reasonOf({ type: '' })).toEqual([['type', 'missing']])
    expect(reasonOf({ type: 'podcast' })).toEqual([['type', 'must be one of video, broadcast, article']])
  })
  it('rejects bad dates and dates after today, but allows today', () => {
    expect(reasonOf({ date: '' })).toEqual([['date', 'missing']])
    expect(reasonOf({ date: '12/03/2026' })).toEqual([['date', 'must be a date as YYYY-MM-DD']])
    expect(reasonOf({ date: '2026-02-30' })).toEqual([['date', 'must be a date as YYYY-MM-DD']])
    expect(reasonOf({ date: '2026-12-16' })).toEqual([['date', 'is in the future']])
    expect(check({ date: TODAY }).stories['park-a']).toHaveLength(1)
  })
  it('accepts only plain https links, with no login in them, up to 500 characters', () => {
    expect(reasonOf({ url: '' })).toEqual([['url', 'missing']])
    for (const url of ['http://example.com/a', 'https://user:pass@example.com/a', 'https://user@example.com/a', 'javascript:alert(1)', 'not a link', 'ftp://example.com/a'])
      expect(reasonOf({ url }).map((r) => r[0])).toEqual(['url'])
    const long = 'https://example.com/' + 'a'.repeat(URL_MAX - 'https://example.com/'.length)
    expect(check({ url: long }).stories['park-a']).toHaveLength(1)
    expect(reasonOf({ url: long + 'a' }).map((r) => r[0])).toEqual(['url'])
  })
  it('skips the same link twice for one place, but allows it on another place', () => {
    const r = validateStoryRows(toRows([goodRow(), goodRow({ title: 'Made-up story: again' }), goodRow({ place_id: 'trail-b' })]), { placeIds, today: TODAY })
    expect(r.stories['park-a'].map((s) => s.row)).toEqual([2])
    expect(r.stories['trail-b'].map((s) => s.row)).toEqual([4])
    expect(r.problems).toEqual([{ row: 3, column: 'url', reason: 'duplicate story for this place' }])
  })
  it('lists newest first, the lower row first on a tie', () => {
    const rows = toRows([
      goodRow({ date: '2026-11-01', url: 'https://example.com/1' }),
      goodRow({ date: '2026-12-01', url: 'https://example.com/2' }),
      goodRow({ date: '2026-12-01', url: 'https://example.com/3' }),
    ])
    expect(validateStoryRows(rows, { placeIds, today: TODAY }).stories['park-a'].map((s) => s.row)).toEqual([3, 4, 2])
  })
  it('keeps the 10 newest per place and reports the rest', () => {
    const rows = toRows(Array.from({ length: 11 }, (_, i) => goodRow({ date: `2026-11-${String(i + 1).padStart(2, '0')}`, url: `https://example.com/${i}` })))
    const r = validateStoryRows(rows, { placeIds, today: TODAY })
    expect(r.stories['park-a']).toHaveLength(PER_PLACE_MAX)
    expect(r.stories['park-a'].map((s) => s.row)).not.toContain(2)
    expect(r.problems).toEqual([{ row: 2, column: 'url', reason: 'more than 10 stories for this place' }])
  })
  it('never puts cell text in a problem, and skips drafts without a problem', () => {
    const r = validateStoryRows(toRows([goodRow({ title: 'Ask pat@example.org', place_id: 'secret-id' }), goodRow({ publish: 'no', date: 'nonsense' })]), { placeIds, today: TODAY })
    expect(r.problems).toHaveLength(2)
    expect(JSON.stringify(r)).not.toMatch(/pat@|secret-id|nonsense/)
  })
  it('does not throw on odd input', () => {
    expect(validateStoryRows(undefined as never, { placeIds, today: TODAY }).stories).toEqual({})
    expect(() => validateStoryRows([{ row: 2, publish: 'yes' }], { placeIds, today: TODAY })).not.toThrow()
  })
})

describe('validateStoriesFile', () => {
  const story = { title: 'Made-up story', type: 'video', date: '2026-12-03', url: 'https://example.com/a', row: 2 }
  it('accepts good stories and rejects bad ones', () => {
    expect(validateStoriesFile({ places: { 'park-a': [story] } }, placeIds)).toEqual([])
    expect(validateStoriesFile([], placeIds)).toHaveLength(1)
    expect(validateStoriesFile({ places: { nope: [story] } }, placeIds).join()).toMatch(/not a place/)
    expect(validateStoriesFile({ places: { 'park-a': [{ ...story, url: 'http://example.com/a' }] } }, placeIds).join()).toMatch(/url/)
    expect(validateStoriesFile({ places: { 'park-a': [{ ...story, type: 'podcast' }] } }, placeIds).join()).toMatch(/type/)
    expect(validateStoriesFile({ places: { 'park-a': [{ ...story, date: 'x' }] } }, placeIds).join()).toMatch(/date/)
    expect(validateStoriesFile({ places: { 'park-a': [] } }, placeIds)).toHaveLength(1)
  })
})

describe('sheet columns and registry', () => {
  it('reads the stories columns, dropping any other column, and needs them all', () => {
    const csv = 'place_id,Title,TYPE,date,url,publish,Contact\ncary-park-a,Hi,Video,2026-12-03,https://example.com/a,YES,pat@example.org\n'
    const { columns, rows } = readSheet(csv, STORIES_COLUMNS, STORIES_REQUIRED)
    expect(columns).toEqual(STORIES_COLUMNS)
    expect(rows).toEqual([{ row: 2, place_id: 'cary-park-a', title: 'Hi', type: 'Video', date: '2026-12-03', url: 'https://example.com/a', publish: 'YES' }])
    expect(() => readSheet('place_id,title,type,date,publish\nx,y,z,w,yes', STORIES_COLUMNS, STORIES_REQUIRED)).toThrow(/url/)
  })

  it('has a valid sheet-csv entry for team-stories that keeps the link out of the repo', async () => {
    const registry = await loadRegistry(registryPath)
    expect(validateRegistry(registry)).toEqual([])
    const s = registry.find((r: { id: string }) => r.id === 'team-stories')
    expect(s).toMatchObject({ type: 'sheet-csv', licenceStatus: 'open', attribution: 'Cary Explorer team', dir: 'team/stories', cadence: 'weekly', enabled: true })
    expect(s?.fields).toEqual(STORIES_COLUMNS)
    expect(JSON.stringify(s)).not.toMatch(/\/d\/e\/|output=csv/)
    expect(JSON.stringify(s)).toMatch(/CONTENT_SHEET_STORIES_CSV/)
  })

  let tmp: string
  beforeEach(() => {
    tmp = mkdtempSync(join(tmpdir(), 'stories-sheet-'))
  })
  afterEach(() => rmSync(tmp, { recursive: true, force: true }))
  const fakeFetch = (body: string) => async () => ({
    ok: true,
    status: 200,
    headers: { get: () => null },
    arrayBuffer: async () => new TextEncoder().encode(body).buffer,
  })
  const run = async (env: Record<string, string>, fetchFn: unknown, log: string[] = []) => {
    const sources = (await loadRegistry(registryPath)).filter((s: { id: string }) => s.id === 'team-stories')
    return runSnapshots({ sources, outRoot: tmp, lastRunPath: join(tmp, 'last.json'), env, fetch: fetchFn as typeof fetch, now: () => new Date('2026-12-14T09:00:00Z'), log: (m) => log.push(m) })
  }

  it('with no link: skipped, no network, nothing written', async () => {
    const log: string[] = []
    const never = async () => {
      throw new Error('network used')
    }
    expect((await run({}, never, log)).ok).toBe(true)
    expect(log).toEqual(['team-stories: no sheet configured, skipped'])
    expect(existsSync(join(tmp, 'team', 'stories'))).toBe(false)
  })

  it('with a link: keeps only the allowlisted columns of published rows', async () => {
    const body =
      'place_id,title,type,date,url,publish,Contact\ncary-park-a,Hi,video,2026-12-03,https://example.com/a,yes,pat@example.org\ncary-park-b,Draft,video,2026-12-03,https://example.com/b,no,sam@example.org\n'
    const r = await run({ CONTENT_SHEET_STORIES_CSV: SHEET_URL }, fakeFetch(body))
    expect(r.ok).toBe(true)
    const dir = join(tmp, 'team', 'stories')
    expect(JSON.parse(readFileSync(join(dir, 'data.json'), 'utf8'))).toEqual([
      { row: 2, place_id: 'cary-park-a', title: 'Hi', type: 'video', date: '2026-12-03', url: 'https://example.com/a', publish: 'yes' },
    ])
    expect(JSON.parse(readFileSync(join(dir, 'meta.json'), 'utf8'))).toMatchObject({ sourceId: 'team-stories', recordCount: 1, draftRowsLeftOut: 1 })
    expect(readFileSync(join(dir, 'data.json'), 'utf8') + readFileSync(join(dir, 'meta.json'), 'utf8')).not.toMatch(/example\.org|Contact|TEST-ONLY/)
  })
})

describe('build with the stories fixture', () => {
  it('with no snapshot there is no stories report and no artifact', { timeout: 60_000 }, () => {
    const base = builtCatalog()
    expect(base.stories).toBeNull()
    expect(base.outputs['stories.json']).toBeUndefined()
    expect(base.catalog.sources.some((s) => (s as { id: string }).id === 'team-stories')).toBe(false)
  })

  it('keeps the good rows, reports the bad ones, and adds no places', { timeout: 60_000 }, () => {
    const base = builtCatalog()
    const r = build({ write: false, storiesDir: fixtureDir, today: TODAY })
    expect(r.stories).toMatchObject({ stories: 13, places: 3, skipped: 9 })
    expect(r.stories?.problems.map((p) => [p.row, p.column])).toEqual([[5, 'place_id'], [6, 'type'], [7, 'date'], [8, 'url'], [9, 'url'], [10, 'title'], [11, 'title'], [12, 'url'], [14, 'url']])
    expect(JSON.stringify(r.stories)).not.toMatch(/example\.org|no-such-place|podcast|user:pass/)
    const file = JSON.parse(r.outputs['stories.json']).places
    expect(Object.keys(file).sort()).toEqual(['cary-park-hemlock-bluffs-nature-preserve', 'cary-park-jack-smith-park', 'cary-park-symphony-lake-park'])
    expect(file['cary-park-symphony-lake-park'].map((s: { row: number }) => s.row)).toEqual([2, 3])
    expect(file['cary-park-hemlock-bluffs-nature-preserve']).toHaveLength(10)
    expect(r.catalog.places).toEqual(base.catalog.places)
    expect(r.outputs['catalog.json']).toBe(base.outputs['catalog.json'])
  })

  it('writes no artifact when no row is good', { timeout: 60_000 }, () => {
    const r = build({ write: false, storiesDir: fixtureDir, today: '2020-01-01' })
    expect(r.stories).toMatchObject({ stories: 0, places: 0 })
    expect(r.outputs['stories.json']).toBeUndefined()
  })
})

describe('report', () => {
  it('adds the stories counts to the run report when there is one', () => {
    const dir = mkdtempSync(join(tmpdir(), 'stories-report-'))
    try {
      const stories = { stories: 2, places: 1, skipped: 1, problems: [{ row: 4, column: 'url', reason: 'duplicate story for this place' }] }
      reportStories(stories, join(dir, 'missing.json'))
      expect(existsSync(join(dir, 'missing.json'))).toBe(false)
      writeFileSync(join(dir, 'last.json'), JSON.stringify({ startedAt: 'x', teamContent: { published: 0 } }))
      reportStories(stories, join(dir, 'last.json'))
      expect(JSON.parse(readFileSync(join(dir, 'last.json'), 'utf8'))).toEqual({ startedAt: 'x', teamContent: { published: 0 }, stories })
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
  const story = { title: 'Made-up story', type: 'video', date: '2026-12-03', url: 'https://example.com/a', row: 2 }
  const run = () => publish({ stagingDir: p('staging'), outDir: p('out'), lastRunPath: p('last-run.json'), overridesPath: p('overrides.json'), env: {} })
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'stories-publish-'))
    stage()
  })
  afterEach(() => rmSync(dir, { recursive: true, force: true }))

  it('without stories.json the manifest has no stories artifact', () => {
    const res = run()
    expect(res.errors).toEqual([])
    const m = JSON.parse(readFileSync(p('out', 'manifest.json'), 'utf8'))
    expect(m.artifacts.stories).toBeUndefined()
    expect(readRelease(p('out')).storiesPath).toBeUndefined()
  })

  it('publishes a hashed stories artifact, lists it in the manifest, and prunes it when the stories go', () => {
    const without = JSON.parse((run(), readFileSync(p('out', 'manifest.json'), 'utf8')))
    write(p('staging', 'stories.json'), { places: { a: [story] } })
    expect(run().ok).toBe(true)
    const m = JSON.parse(readFileSync(p('out', 'manifest.json'), 'utf8'))
    expect(m.artifacts.stories).toMatch(/^stories\.[0-9a-f]{12}\.json$/)
    expect(m.version).not.toBe(without.version)
    const release = readRelease(p('out'))
    expect(JSON.parse(readFileSync(release.storiesPath as string, 'utf8')).places.a).toHaveLength(1)
    const checked = checkBudgets({ dataDir: p('out'), distDir: p('no-dist'), budgets: { manifest: 4096, catalog: 204800, relationships: 51200, layer: 153600, place: 4096, initialData: 262144, jsBundle: 237568, stories: 32768 } })
    expect(checked.rows.find((x) => x.file === m.artifacts.stories)).toMatchObject({ ok: true, limit: 32768 })
    rmSync(p('staging', 'stories.json'))
    expect(run().ok).toBe(true) // first run keeps the previous release's files
    expect(run().ok).toBe(true)
    expect(readdirSync(p('out')).filter((f) => f.startsWith('stories.'))).toEqual([])
  })

  it('blocks a release whose stories name a place that is not in the catalog', () => {
    write(p('staging', 'stories.json'), { places: { gone: [story] } })
    const r = run()
    expect(r.ok).toBe(false)
    expect(r.errors.join()).toMatch(/stories/)
  })
})

describe('the committed release', () => {
  it('has no stories artifact while no sheet is configured', () => {
    expect(readRelease(dataDir).storiesPath).toBeUndefined()
  })
})
