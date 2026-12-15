// Team content sheet, events tab (#135): row rules, sheet snapshot step, the build artifact and the publish step.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { checkBudgets } from '../pipeline/scripts/check-budgets.mjs'
import { AHEAD_MAX_DAYS, EVENTS_COLUMNS, EVENTS_REQUIRED, PER_PLACE_MAX, TITLE_MAX, URL_MAX, validateEventRows, validateEventsFile } from '../pipeline/lib/events.mjs'
import { readRelease } from '../pipeline/lib/release.mjs'
import { loadRegistry, runSnapshots, validateRegistry } from '../pipeline/lib/snapshot-core.mjs'
import { readSheet } from '../pipeline/lib/team-content.mjs'
import { build, reportEvents } from '../pipeline/scripts/build-catalog.mjs'
// @ts-expect-error untyped .mjs pipeline modules
import { publish } from '../pipeline/scripts/publish.mjs'
import { builtCatalog } from './helpers/builtCatalog'

const fixtureDir = fileURLToPath(new URL('./fixtures/team-events', import.meta.url))
const registryPath = fileURLToPath(new URL('../pipeline/sources.config.json', import.meta.url))
const dataDir = fileURLToPath(new URL('../public/data', import.meta.url))
const SHEET_URL = 'https://docs.google.com/spreadsheets/d/e/TEST-ONLY/pub?output=csv'
const TODAY = '2026-12-15'
const placeIds = new Set(['park-a', 'trail-b'])

const goodRow = (over: Record<string, string> = {}) => ({
  place_id: 'park-a',
  title: 'Made-up event: a test concert',
  date: '2027-01-09',
  start_time: '10:00',
  end_time: '12:00',
  url: 'https://example.com/events/a',
  publish: 'yes',
  ...over,
})
const toRows = (list: Record<string, string>[]) => list.map((r, i) => ({ row: i + 2, ...r }))
const check = (over: Record<string, string>) => validateEventRows(toRows([goodRow(over)]), { placeIds, today: TODAY })
const reasonOf = (over: Record<string, string>) => check(over).problems.map((p) => [p.column, p.reason])

describe('validateEventRows', () => {
  it('accepts a good row and keeps the sheet row number', () => {
    expect(check({})).toEqual({
      events: [{ placeId: 'park-a', title: 'Made-up event: a test concert', date: '2027-01-09', startTime: '10:00', endTime: '12:00', url: 'https://example.com/events/a', row: 2 }],
      problems: [],
      past: 0,
    })
  })
  it('allows no times, or a start time only, and collapses spaces in the title', () => {
    expect(check({ start_time: '', end_time: '' }).events[0]).not.toHaveProperty('startTime')
    const startOnly = check({ end_time: '' }).events[0]
    expect(startOnly.startTime).toBe('10:00')
    expect(startOnly).not.toHaveProperty('endTime')
    expect(check({ title: '  two   words ' }).events[0].title).toBe('two words')
  })
  it('rejects a place that is not in the catalog, or missing', () => {
    expect(check({ place_id: 'park-zzz' }).problems).toEqual([{ row: 2, column: 'place_id', reason: 'not a place in the catalog' }])
    expect(reasonOf({ place_id: '' })).toEqual([['place_id', 'missing']])
  })
  it('rejects a missing, long, email or phone title', () => {
    expect(reasonOf({ title: '' })).toEqual([['title', 'missing']])
    expect(reasonOf({ title: 'Ask pat@example.org' })).toEqual([['title', 'looks like an email address']])
    expect(reasonOf({ title: 'Call 919-555-0100' })).toEqual([['title', 'looks like a phone number']])
    expect(check({ title: 'x'.repeat(TITLE_MAX) }).events).toHaveLength(1)
    expect(reasonOf({ title: 'x'.repeat(TITLE_MAX + 1) })).toEqual([['title', 'longer than 120 characters']])
  })
  it('needs a real date, drops past dates silently, keeps today, limits how far ahead', () => {
    expect(reasonOf({ date: '' })).toEqual([['date', 'missing']])
    expect(reasonOf({ date: '01/09/2027' })).toEqual([['date', 'must be a date as YYYY-MM-DD']])
    expect(reasonOf({ date: '2027-02-30' })).toEqual([['date', 'must be a date as YYYY-MM-DD']])
    expect(check({ date: '2026-12-14' })).toEqual({ events: [], problems: [], past: 1 })
    expect(check({ date: TODAY }).events).toHaveLength(1)
    expect(AHEAD_MAX_DAYS).toBe(366)
    expect(check({ date: '2027-12-16' }).events).toHaveLength(1) // 366 days after 2026-12-15
    expect(reasonOf({ date: '2027-12-17' })).toEqual([['date', 'is more than 366 days ahead']])
  })
  it('checks times: 24-hour HH:MM, end needs a start, end after start', () => {
    for (const t of ['25:00', '9:00', '10:60', '24:00', '10am', '10:00:00']) expect(reasonOf({ start_time: t, end_time: '' })).toEqual([['start_time', 'must be a 24-hour time as HH:MM']])
    expect(check({ start_time: '00:00', end_time: '23:59' }).events).toHaveLength(1)
    expect(reasonOf({ start_time: '', end_time: '14:00' })).toEqual([['end_time', 'needs a start time']])
    expect(reasonOf({ start_time: '15:00', end_time: '14:00' })).toEqual([['end_time', 'must be after the start time']])
    expect(reasonOf({ start_time: '15:00', end_time: '15:00' })).toEqual([['end_time', 'must be after the start time']])
    expect(reasonOf({ end_time: 'late' })).toEqual([['end_time', 'must be a 24-hour time as HH:MM']])
  })
  it('accepts only plain https links, with no login in them, up to 500 characters', () => {
    expect(reasonOf({ url: '' })).toEqual([['url', 'missing']])
    for (const url of ['http://example.com/a', 'https://user:pass@example.com/a', 'https://user@example.com/a', 'javascript:alert(1)', 'not a link', 'ftp://example.com/a'])
      expect(reasonOf({ url }).map((r) => r[0])).toEqual(['url'])
    const long = 'https://example.com/' + 'a'.repeat(URL_MAX - 'https://example.com/'.length)
    expect(check({ url: long }).events).toHaveLength(1)
    expect(reasonOf({ url: long + 'a' }).map((r) => r[0])).toEqual(['url'])
  })
  it('skips a repeat of place, date, start time and title, but not when one of them differs', () => {
    const rows = toRows([goodRow(), goodRow({ url: 'https://example.com/events/b' }), goodRow({ start_time: '11:00', end_time: '' }), goodRow({ place_id: 'trail-b' }), goodRow({ title: 'Made-up event: other' })])
    const r = validateEventRows(rows, { placeIds, today: TODAY })
    expect(r.events.map((e) => e.row).sort()).toEqual([2, 4, 5, 6])
    expect(r.problems).toEqual([{ row: 3, column: 'title', reason: 'duplicate event' }])
  })
  it('sorts by date, then start time (no time first), then row', () => {
    const rows = toRows([
      goodRow({ date: '2027-02-01', start_time: '09:00', end_time: '', title: 'a' }),
      goodRow({ date: '2027-01-01', start_time: '18:00', end_time: '', title: 'b' }),
      goodRow({ date: '2027-01-01', start_time: '', end_time: '', title: 'c' }),
      goodRow({ date: '2027-01-01', start_time: '09:00', end_time: '', title: 'd' }),
      goodRow({ date: '2027-01-01', start_time: '09:00', end_time: '', title: 'e', place_id: 'trail-b' }),
    ])
    expect(validateEventRows(rows, { placeIds, today: TODAY }).events.map((e) => e.row)).toEqual([4, 5, 6, 3, 2])
  })
  it('keeps the 20 soonest per place and reports the rest', () => {
    const day = (i: number) => `2027-01-${String(i + 1).padStart(2, '0')}`
    const rows = toRows([...Array.from({ length: 20 }, (_, i) => goodRow({ date: day(i + 1), start_time: '', end_time: '', title: `Made-up event ${i}` })), goodRow({ date: '2027-03-01', title: 'Later' }), goodRow({ date: '2027-01-01', title: 'Sooner' })])
    const r = validateEventRows(rows, { placeIds, today: TODAY })
    expect(PER_PLACE_MAX).toBe(20)
    expect(r.events).toHaveLength(20)
    expect(r.events[0].row).toBe(23) // the sooner row is kept
    expect(r.events.map((e) => e.row)).not.toContain(22) // the later row is not
    expect(r.problems.map((p) => [p.row, p.column, p.reason])).toEqual([
      [21, 'date', 'more than 20 upcoming events for this place'],
      [22, 'date', 'more than 20 upcoming events for this place'],
    ])
    expect(validateEventRows([...rows.slice(0, 20), { ...rows[20], place_id: 'trail-b' }], { placeIds, today: TODAY }).problems).toEqual([])
  })
  it('never puts cell text in a problem, and skips drafts without a problem', () => {
    const r = validateEventRows(toRows([goodRow({ title: 'Ask pat@example.org', place_id: 'secret-id' }), goodRow({ publish: 'no', date: 'nonsense' })]), { placeIds, today: TODAY })
    expect(r.problems).toHaveLength(2)
    expect(JSON.stringify(r)).not.toMatch(/pat@|secret-id|nonsense/)
  })
  it('does not throw on odd input', () => {
    expect(validateEventRows(undefined as never, { placeIds, today: TODAY }).events).toEqual([])
    expect(() => validateEventRows([{ row: 2, publish: 'yes' }], { placeIds, today: TODAY })).not.toThrow()
  })
})

describe('validateEventsFile', () => {
  const event = { placeId: 'park-a', title: 'Made-up event', date: '2027-01-09', startTime: '10:00', endTime: '12:00', url: 'https://example.com/a', row: 2 }
  it('accepts good events and rejects bad ones', () => {
    expect(validateEventsFile({ events: [event, { ...event, startTime: undefined, endTime: undefined }] }, placeIds)).toEqual([])
    expect(validateEventsFile([], placeIds)).toHaveLength(1)
    expect(validateEventsFile({ events: [{ ...event, placeId: 'nope' }] }, placeIds).join()).toMatch(/not a place/)
    expect(validateEventsFile({ events: [{ ...event, url: 'http://example.com/a' }] }, placeIds).join()).toMatch(/url/)
    expect(validateEventsFile({ events: [{ ...event, date: 'x' }] }, placeIds).join()).toMatch(/date/)
    expect(validateEventsFile({ events: [{ ...event, startTime: '25:00' }] }, placeIds).join()).toMatch(/startTime/)
    expect(validateEventsFile({ events: [{ ...event, startTime: undefined }] }, placeIds).join()).toMatch(/needs a startTime/)
    expect(validateEventsFile({ events: [{ ...event, endTime: '09:00' }] }, placeIds).join()).toMatch(/after startTime/)
    expect(validateEventsFile({ events: Array.from({ length: 21 }, () => event) }, placeIds).join()).toMatch(/more than 20/)
  })
})

describe('sheet columns and registry', () => {
  it('reads the events columns, dropping any other column, and needs the required ones', () => {
    const csv = 'place_id,Title,DATE,start_time,end_time,url,publish,Contact\ncary-park-a,Hi,2027-01-09,10:00,,https://example.com/a,YES,pat@example.org\n'
    const { columns, rows } = readSheet(csv, EVENTS_COLUMNS, EVENTS_REQUIRED)
    expect(columns).toEqual(EVENTS_COLUMNS)
    expect(rows).toEqual([{ row: 2, place_id: 'cary-park-a', title: 'Hi', date: '2027-01-09', start_time: '10:00', end_time: '', url: 'https://example.com/a', publish: 'YES' }])
    expect(() => readSheet('place_id,title,date,publish\nx,y,z,yes', EVENTS_COLUMNS, EVENTS_REQUIRED)).toThrow(/url/)
    expect(() => readSheet('place_id,title,date,url,publish\nx,y,2027-01-09,https://example.com/a,yes', EVENTS_COLUMNS, EVENTS_REQUIRED)).not.toThrow()
  })

  it('has a valid sheet-csv entry for team-events that keeps the link out of the repo', async () => {
    const registry = await loadRegistry(registryPath)
    expect(validateRegistry(registry)).toEqual([])
    const s = registry.find((r: { id: string }) => r.id === 'team-events')
    expect(s).toMatchObject({ type: 'sheet-csv', licenceStatus: 'open', attribution: 'Cary Explorer team', dir: 'team/events', cadence: 'weekly', enabled: true })
    expect(s?.fields).toEqual(EVENTS_COLUMNS)
    expect(JSON.stringify(s)).not.toMatch(/\/d\/e\/|output=csv/)
    expect(JSON.stringify(s)).toMatch(/CONTENT_SHEET_EVENTS_CSV/)
  })

  let tmp: string
  beforeEach(() => {
    tmp = mkdtempSync(join(tmpdir(), 'events-sheet-'))
  })
  afterEach(() => rmSync(tmp, { recursive: true, force: true }))
  const fakeFetch = (body: string) => async () => ({
    ok: true,
    status: 200,
    headers: { get: () => null },
    arrayBuffer: async () => new TextEncoder().encode(body).buffer,
  })
  const run = async (env: Record<string, string>, fetchFn: unknown, log: string[] = []) => {
    const sources = (await loadRegistry(registryPath)).filter((s: { id: string }) => s.id === 'team-events')
    return runSnapshots({ sources, outRoot: tmp, lastRunPath: join(tmp, 'last.json'), env, fetch: fetchFn as typeof fetch, now: () => new Date('2026-12-14T09:00:00Z'), log: (m) => log.push(m) })
  }

  it('with no link: skipped, no network, nothing written', async () => {
    const log: string[] = []
    const never = async () => {
      throw new Error('network used')
    }
    expect((await run({}, never, log)).ok).toBe(true)
    expect(log).toEqual(['team-events: no sheet configured, skipped'])
    expect(existsSync(join(tmp, 'team', 'events'))).toBe(false)
  })

  it('with a link: keeps only the allowlisted columns of published rows', async () => {
    const body =
      'place_id,title,date,start_time,end_time,url,publish,Contact\ncary-park-a,Hi,2027-01-09,10:00,12:00,https://example.com/a,yes,pat@example.org\ncary-park-b,Draft,2027-01-09,,,https://example.com/b,no,sam@example.org\n'
    const r = await run({ CONTENT_SHEET_EVENTS_CSV: SHEET_URL }, fakeFetch(body))
    expect(r.ok).toBe(true)
    const dir = join(tmp, 'team', 'events')
    expect(JSON.parse(readFileSync(join(dir, 'data.json'), 'utf8'))).toEqual([
      { row: 2, place_id: 'cary-park-a', title: 'Hi', date: '2027-01-09', start_time: '10:00', end_time: '12:00', url: 'https://example.com/a', publish: 'yes' },
    ])
    expect(JSON.parse(readFileSync(join(dir, 'meta.json'), 'utf8'))).toMatchObject({ sourceId: 'team-events', recordCount: 1, draftRowsLeftOut: 1 })
    expect(readFileSync(join(dir, 'data.json'), 'utf8') + readFileSync(join(dir, 'meta.json'), 'utf8')).not.toMatch(/example\.org|Contact|TEST-ONLY/)
  })
})

describe('build with the events fixture', () => {
  it('with no snapshot there is no events report and no artifact', { timeout: 60_000 }, () => {
    const base = builtCatalog()
    expect(base.events).toBeNull()
    expect(base.outputs['events.json']).toBeUndefined()
    expect(base.catalog.sources.some((s) => (s as { id: string }).id === 'team-events')).toBe(false)
  })

  it('keeps the upcoming good rows, counts the past one, reports the bad ones, and adds no places', { timeout: 60_000 }, () => {
    const base = builtCatalog()
    const r = build({ write: false, eventsDir: fixtureDir, today: TODAY })
    expect(r.events).toMatchObject({ events: 5, places: 3, skipped: 9, past: 1 })
    expect(r.events?.problems.map((p) => [p.row, p.column])).toEqual([[8, 'place_id'], [9, 'date'], [10, 'date'], [11, 'start_time'], [12, 'end_time'], [13, 'end_time'], [14, 'url'], [15, 'title'], [16, 'title']])
    expect(JSON.stringify(r.events)).not.toMatch(/no-such-place|555-0100|http:\/\//)
    const file = JSON.parse(r.outputs['events.json']).events
    expect(file.map((e: { row: number }) => e.row)).toEqual([3, 2, 4, 5, 6])
    expect(file.map((e: { date: string }) => e.date)).toEqual(['2026-12-20', '2027-01-09', '2027-03-06', '2027-03-06', '2027-11-13'])
    expect(new Set(file.map((e: { placeId: string }) => e.placeId))).toEqual(new Set(['cary-park-symphony-lake-park', 'cary-park-hemlock-bluffs-nature-preserve', 'cary-park-jack-smith-park']))
    expect(r.catalog.places).toEqual(base.catalog.places)
    expect(r.outputs['catalog.json']).toBe(base.outputs['catalog.json'])
  })

  it('writes no artifact when every row is past', { timeout: 60_000 }, () => {
    const r = build({ write: false, eventsDir: fixtureDir, today: '2030-01-01' })
    expect(r.events).toMatchObject({ events: 0, places: 0 })
    expect(r.outputs['events.json']).toBeUndefined()
  })
})

describe('report', () => {
  it('adds the events counts to the run report when there is one', () => {
    const dir = mkdtempSync(join(tmpdir(), 'events-report-'))
    try {
      const events = { events: 2, places: 1, skipped: 1, past: 3, problems: [{ row: 4, column: 'title', reason: 'duplicate event' }] }
      reportEvents(events, join(dir, 'missing.json'))
      expect(existsSync(join(dir, 'missing.json'))).toBe(false)
      writeFileSync(join(dir, 'last.json'), JSON.stringify({ startedAt: 'x', teamContent: { published: 0 } }))
      reportEvents(events, join(dir, 'last.json'))
      expect(JSON.parse(readFileSync(join(dir, 'last.json'), 'utf8'))).toEqual({ startedAt: 'x', teamContent: { published: 0 }, events })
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
  const event = { placeId: 'a', title: 'Made-up event', date: '2027-01-09', startTime: '10:00', endTime: '12:00', url: 'https://example.com/a', row: 2 }
  const run = () => publish({ stagingDir: p('staging'), outDir: p('out'), lastRunPath: p('last-run.json'), overridesPath: p('overrides.json'), env: {} })
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'events-publish-'))
    stage()
  })
  afterEach(() => rmSync(dir, { recursive: true, force: true }))

  it('without events.json the manifest has no events artifact', () => {
    const res = run()
    expect(res.errors).toEqual([])
    const m = JSON.parse(readFileSync(p('out', 'manifest.json'), 'utf8'))
    expect(m.artifacts.events).toBeUndefined()
    expect(readRelease(p('out')).eventsPath).toBeUndefined()
  })

  it('publishes a hashed events artifact, lists it in the manifest, and prunes it when the events go', () => {
    const without = JSON.parse((run(), readFileSync(p('out', 'manifest.json'), 'utf8')))
    write(p('staging', 'events.json'), { events: [event] })
    expect(run().ok).toBe(true)
    const m = JSON.parse(readFileSync(p('out', 'manifest.json'), 'utf8'))
    expect(m.artifacts.events).toMatch(/^events\.[0-9a-f]{12}\.json$/)
    expect(m.version).not.toBe(without.version)
    const release = readRelease(p('out'))
    expect(JSON.parse(readFileSync(release.eventsPath as string, 'utf8')).events).toHaveLength(1)
    const checked = checkBudgets({ dataDir: p('out'), distDir: p('no-dist'), budgets: { manifest: 4096, catalog: 204800, relationships: 51200, layer: 153600, place: 4096, initialData: 262144, jsBundle: 237568, events: 65536 } })
    expect(checked.rows.find((x) => x.file === m.artifacts.events)).toMatchObject({ ok: true, limit: 65536 })
    rmSync(p('staging', 'events.json'))
    expect(run().ok).toBe(true) // first run keeps the previous release's files
    expect(run().ok).toBe(true)
    expect(readdirSync(p('out')).filter((f) => f.startsWith('events.'))).toEqual([])
  })

  it('blocks a release whose events name a place that is not in the catalog', () => {
    write(p('staging', 'events.json'), { events: [{ ...event, placeId: 'gone' }] })
    const r = run()
    expect(r.ok).toBe(false)
    expect(r.errors.join()).toMatch(/events/)
  })
})

describe('the committed release', () => {
  it('has no events artifact while no sheet is configured', () => {
    expect(readRelease(dataDir).eventsPath).toBeUndefined()
  })
})
