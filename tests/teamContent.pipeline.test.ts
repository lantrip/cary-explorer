// Team content sheet, curated places tab (#132): CSV parsing, row rules, snapshot step, and the build.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { fetchSheetCsv, isSheetUrl } from '../pipeline/lib/fetch-sheet.mjs'
import { readRelease } from '../pipeline/lib/release.mjs'
import { loadRegistry, runSnapshots, validateRegistry } from '../pipeline/lib/snapshot-core.mjs'
import { CATEGORIES, COLUMNS, parseCsv, readSheet, validateTeamRows } from '../pipeline/lib/team-content.mjs'
import { buildVisitFields } from '../pipeline/lib/visit.mjs'
import { build, reportTeamContent } from '../pipeline/scripts/build-catalog.mjs'
import { TAXONOMY } from '../src/features/themes/taxonomy'
import { builtCatalog } from './helpers/builtCatalog'

const fixtureDir = fileURLToPath(new URL('./fixtures/team-curated', import.meta.url))
const registryPath = fileURLToPath(new URL('../pipeline/sources.config.json', import.meta.url))
const dataDir = fileURLToPath(new URL('../public/data', import.meta.url))
const SHEET_URL = 'https://docs.google.com/spreadsheets/d/e/TEST-ONLY/pub?output=csv'

const HEADER = 'id,name,category,lat,lon,description,website,address,publish,updated'
const goodRow = (over: Record<string, string> = {}) => {
  const r: Record<string, string> = { id: 'test-garden-one', name: 'Test Garden One', category: 'community', lat: '35.7915', lon: '-78.7811', description: 'A made-up garden.', website: '', address: '', publish: 'yes', updated: '', ...over }
  return r
}
const toRows = (list: Record<string, string>[]) => list.map((r, i) => ({ row: i + 2, ...r }))
const check = (over: Record<string, string>, opts = {}) => validateTeamRows(toRows([goodRow(over)]), opts)

describe('parseCsv', () => {
  it('reads plain rows and a missing final newline', () => {
    expect(parseCsv('a,b\n1,2')).toEqual([['a', 'b'], ['1', '2']])
    expect(parseCsv('a,b\n1,2\n')).toEqual([['a', 'b'], ['1', '2']])
  })
  it('handles quotes, commas, doubled quotes and newlines inside quotes', () => {
    expect(parseCsv('a,b\n"x, y","line1\nline2"\n"say ""hi""",z')).toEqual([['a', 'b'], ['x, y', 'line1\nline2'], ['say "hi"', 'z']])
  })
  it('strips a BOM and accepts CRLF and bare CR', () => {
    expect(parseCsv('﻿a,b\r\n1,2\r\n3,4\r5,6')).toEqual([['a', 'b'], ['1', '2'], ['3', '4'], ['5', '6']])
  })
  it('keeps empty cells and drops blank lines', () => {
    expect(parseCsv('a,b,c\n1,,3\n\n,,\n')).toEqual([['a', 'b', 'c'], ['1', '', '3'], ['', '', '']])
  })
  it('does not throw on an unterminated quote or empty input', () => {
    expect(() => parseCsv('a,b\n"open,1')).not.toThrow()
    expect(parseCsv('')).toEqual([])
  })
})

describe('readSheet', () => {
  it('keeps only the allowlisted columns, whatever the header case, and numbers rows like the sheet', () => {
    const csv = `﻿${HEADER},Contact name,notes\r\ntest-a,Test A,art,35.79,-78.78,"One, two.",,,YES,,Pat Example,pat@example.org\r\n,,,,,,,,,,,\r\ntest-b,Test B,art,35.79,-78.78,Two.,,,no,,Sam Example,x\r\n`
    const { columns, rows } = readSheet(csv.replace('id,name', 'ID, Name'))
    expect(columns).toEqual(COLUMNS)
    expect(rows.map((r) => r.row)).toEqual([2, 4])
    expect(Object.keys(rows[0]).sort()).toEqual(['row', ...COLUMNS].sort())
    expect(JSON.stringify(rows)).not.toMatch(/pat@example|Sam Example|Contact/)
    expect(rows[0].description).toBe('One, two.')
  })
  it('allows the optional columns to be absent and throws when a required one is', () => {
    expect(readSheet('id,name,category,lat,lon,description,publish\nt,T,art,35.7,-78.7,D,yes').rows).toHaveLength(1)
    expect(() => readSheet('<!DOCTYPE html><html>')).toThrow(/missing required column/)
  })
})

describe('validateTeamRows', () => {
  it('accepts a good row, prefixes the id once and keeps optional fields', () => {
    const { places, problems } = validateTeamRows(
      toRows([goodRow({ website: 'https://example.org/a', address: '1 Test Lane', updated: '2026-11-20' }), goodRow({ id: 'team-test-two', name: 'Test Two' })]),
    )
    expect(problems).toEqual([])
    expect(places.map((p) => p.id)).toEqual(['team-test-garden-one', 'team-test-two'])
    expect(places[0]).toMatchObject({ sheetId: 'test-garden-one', pt: [-78.7811, 35.7915], website: 'https://example.org/a', address: '1 Test Lane', updated: '2026-11-20' })
  })

  it('rejects categories that need a line or outline, since a row is only a point', () => {
    for (const category of ['trail', 'creek', 'watershed']) {
      const { places, problems } = validateTeamRows(toRows([goodRow({ category })]))
      expect(places).toEqual([])
      expect(problems).toEqual([expect.objectContaining({ column: 'category', reason: expect.stringMatching(/line or outline/) })])
    }
  })

  it('skips drafts silently', () => {
    const r = validateTeamRows(toRows([goodRow({ publish: 'no' }), goodRow({ publish: '' }), goodRow({ id: 'BAD ID', publish: 'draft' })]))
    expect(r).toEqual({ places: [], problems: [], skipped: 0 })
  })

  const rejected: [string, Record<string, string>, string, string][] = [
    ['a missing id', { id: '' }, 'id', 'missing'],
    ['an invalid id', { id: 'Test Garden!' }, 'id', 'slug'],
    ['an empty name', { name: '  ' }, 'name', 'missing'],
    ['an unknown category', { category: 'restaurant' }, 'category', 'category'],
    ['a lat that is not a number', { lat: 'north' }, 'lat', 'not a number'],
    ['a lon that is not a number', { lon: '' }, 'lon', 'not a number'],
    ['a point outside the release bounds', { lat: '40.7', lon: '-74.0' }, 'lat', 'outside'],
    ['an empty description', { description: '' }, 'description', 'missing'],
    ['a description over 280 characters', { description: 'x'.repeat(281) }, 'description', '280'],
    ['an http website', { website: 'http://example.org' }, 'website', 'https'],
    ['a website that is not a link', { website: 'example.org' }, 'website', 'https'],
    ['a bad date', { updated: '2026-13-40' }, 'updated', 'YYYY-MM-DD'],
    ['an email in the description', { description: 'Write to pat@example.org today.' }, 'description', 'email'],
    ['an email in the name', { name: 'Test sam@example.org' }, 'name', 'email'],
    ['a phone number in the description', { description: 'Call (919) 555-0100.' }, 'description', 'phone'],
    ['a plain phone number in the address', { address: '9195550100' }, 'address', 'phone'],
    ['a +1 phone number in the website', { website: 'https://example.org/?t=+1 919 555 0100' }, 'website', 'phone'],
  ]
  it.each(rejected)('rejects %s, naming the row and column but not the text', (_label, over, column, reason) => {
    const { places, problems, skipped } = check(over)
    expect(places).toEqual([])
    expect(skipped).toBe(1)
    expect(problems.some((p) => p.row === 2 && p.column === column && p.reason.includes(reason))).toBe(true)
    for (const cell of Object.values(over).filter((v) => v.length > 3)) expect(JSON.stringify(problems)).not.toContain(cell)
  })

  it('accepts street numbers, dates and coordinates that are not phone numbers', () => {
    const { places, problems } = check({ address: '310 S Academy St, Cary, NC 27511', description: 'Opened in 1998-2004 era, at 35.7915 N.', updated: '2026-11-20' })
    expect(problems).toEqual([])
    expect(places).toHaveLength(1)
  })

  it('rejects a duplicate id (the later row) and an id that clashes with an existing place', () => {
    const dup = validateTeamRows(toRows([goodRow(), goodRow({ id: 'team-test-garden-one' })]))
    expect(dup.places).toHaveLength(1)
    expect(dup.problems).toEqual([{ row: 3, column: 'id', reason: 'same id as row 2' }])
    const clash = check({}, { existingIds: new Set(['team-test-garden-one']) })
    expect(clash.places).toEqual([])
    expect(clash.problems[0]).toMatchObject({ row: 2, column: 'id' })
  })

  it('rejects a point the scope calls outside, and keeps good rows next to bad ones', () => {
    const coverageOf = (pt: number[]) => (pt[1] > 35.8 ? 'outside' : 'core')
    const r = validateTeamRows(toRows([goodRow({ lat: '35.9' }), goodRow({ id: 'test-two' }), goodRow({ id: 'test-three', category: 'nope' })]), { coverageOf })
    expect(r.places.map((p) => p.id)).toEqual(['team-test-two'])
    expect(r.problems.map((p) => [p.row, p.column])).toEqual([[2, 'lat'], [4, 'category']])
    expect(r.skipped).toBe(2)
  })

  it('does not throw on odd input', () => {
    expect(() => validateTeamRows([{ row: 2, publish: 'yes' }, { row: 3 }] as never)).not.toThrow()
    expect(() => validateTeamRows(undefined as never)).not.toThrow()
  })

  it('lists exactly the categories in the taxonomy', () => {
    const layers = TAXONOMY.flatMap((t) => [...t.layers] as { id: string; geometry?: boolean }[])
    const ids = layers.filter((l) => !l.geometry).map((l) => l.id)
    expect([...CATEGORIES].sort()).toEqual([...ids].sort())
  })
})

describe('registry and snapshot step', () => {
  it('has a valid sheet-csv entry that keeps the link out of the repo', async () => {
    const registry = await loadRegistry(registryPath)
    expect(validateRegistry(registry)).toEqual([])
    const s = registry.find((r: { id: string }) => r.id === 'team-curated-places')
    expect(s).toMatchObject({ type: 'sheet-csv', licenceStatus: 'open', attribution: 'Cary Explorer team', dir: 'team/curated-places' })
    expect(s?.fields).toEqual(COLUMNS)
    expect(JSON.stringify(s)).not.toMatch(/\/d\/e\/|output=csv/)
    expect(validateRegistry([{ ...s, id: 'other-sheet' }]).join()).toMatch(/no env var/)
  })

  it('accepts only docs.google.com/spreadsheets links', () => {
    expect(isSheetUrl(SHEET_URL)).toBe(true)
    for (const bad of ['http://docs.google.com/spreadsheets/d/x', 'https://docs.google.com/document/d/x', 'https://evil.example/https://docs.google.com/spreadsheets/', 'https://docs.google.com.evil.example/spreadsheets/', '', 'nope']) {
      expect(isSheetUrl(bad)).toBe(false)
    }
  })

  let tmp: string
  beforeEach(() => {
    tmp = mkdtempSync(join(tmpdir(), 'team-sheet-'))
  })
  afterEach(() => rmSync(tmp, { recursive: true, force: true }))

  const csvBody = `${HEADER},Contact\ntest-a,Test A,art,35.79,-78.78,Fine.,,,yes,,pat@example.org\ntest-b,Test B,art,35.79,-78.78,Draft.,,,no,,sam@example.org\n`
  const fakeFetch = (body: string, init: { ok?: boolean; status?: number; length?: number } = {}) => async () => ({
    ok: init.ok ?? true,
    status: init.status ?? 200,
    headers: { get: (k: string) => (k === 'content-length' && init.length ? String(init.length) : null) },
    arrayBuffer: async () => new TextEncoder().encode(body).buffer,
  })
  const run = async (env: Record<string, string>, fetchFn: unknown, log: string[] = []) => {
    const sources = (await loadRegistry(registryPath)).filter((s: { id: string }) => s.id === 'team-curated-places')
    return runSnapshots({ sources, outRoot: tmp, lastRunPath: join(tmp, 'last.json'), env, fetch: fetchFn as typeof fetch, now: () => new Date('2026-12-01T09:00:00Z'), log: (m) => log.push(m) })
  }
  const snap = () => join(tmp, 'team', 'curated-places')

  it('with no link: prints one line, is not a failure, writes nothing and leaves an existing snapshot alone', async () => {
    const log: string[] = []
    const never = async () => {
      throw new Error('network used')
    }
    const first = await run({}, never, log)
    expect(first.ok).toBe(true)
    expect(log).toEqual(['team-curated-places: no sheet configured, skipped'])
    expect(existsSync(snap())).toBe(false)
    mkdirSync(snap(), { recursive: true })
    writeFileSync(join(snap(), 'data.json'), '[1]\n')
    await run({ CONTENT_SHEET_CURATED_CSV: '  ' }, never)
    expect(readFileSync(join(snap(), 'data.json'), 'utf8')).toBe('[1]\n')
  })

  it('with a link: writes data.json and meta.json with allowlisted columns and published rows only', async () => {
    const r = await run({ CONTENT_SHEET_CURATED_CSV: SHEET_URL }, fakeFetch(csvBody))
    expect(r.ok).toBe(true)
    const data = JSON.parse(readFileSync(join(snap(), 'data.json'), 'utf8'))
    expect(data).toEqual([{ row: 2, id: 'test-a', name: 'Test A', category: 'art', lat: '35.79', lon: '-78.78', description: 'Fine.', website: '', address: '', publish: 'yes', updated: '' }])
    const meta = readFileSync(join(snap(), 'meta.json'), 'utf8')
    expect(JSON.parse(meta)).toMatchObject({ sourceId: 'team-curated-places', licenceStatus: 'open', attribution: 'Cary Explorer team', recordCount: 1, draftRowsLeftOut: 1, retrievedAt: '2026-12-01T09:00:00.000Z' })
    for (const text of [JSON.stringify(data), meta, readFileSync(join(tmp, 'last.json'), 'utf8')]) expect(text).not.toMatch(/example\.org|Contact|TEST-ONLY/)
  })

  it('fails the source, without echoing the link, for a bad link, an HTTP error, a big file or a non-CSV page', async () => {
    const log: string[] = []
    const cases: [Record<string, string>, unknown][] = [
      [{ CONTENT_SHEET_CURATED_CSV: 'https://example.org/TEST-ONLY.csv' }, fakeFetch(csvBody)],
      [{ CONTENT_SHEET_CURATED_CSV: SHEET_URL }, fakeFetch('', { ok: false, status: 404 })],
      [{ CONTENT_SHEET_CURATED_CSV: SHEET_URL }, fakeFetch(csvBody, { length: 5_000_000 })],
      [{ CONTENT_SHEET_CURATED_CSV: SHEET_URL }, fakeFetch(`${HEADER}\n` + 'x'.repeat(1_000_001))],
      [{ CONTENT_SHEET_CURATED_CSV: SHEET_URL }, fakeFetch('<html>Sign in</html>')],
    ]
    for (const [env, f] of cases) {
      const r = await run(env, f, log)
      expect(r.ok).toBe(false)
    }
    expect(log.join('\n')).not.toMatch(/TEST-ONLY/)
    expect(existsSync(snap())).toBe(false)
    await expect(fetchSheetCsv(SHEET_URL, { fetch: (async () => { throw new Error(SHEET_URL) }) as never })).rejects.not.toThrow(/TEST-ONLY/)
  })
})

describe('refresh report', () => {
  it('adds the skipped-row problems to the run report when there is one, and does nothing when there is not', () => {
    const dir = mkdtempSync(join(tmpdir(), 'team-report-'))
    try {
      const teamContent = { published: 1, skipped: 1, problems: [{ row: 4, column: 'category', reason: 'not a known category id' }] }
      reportTeamContent(teamContent, join(dir, 'missing.json'))
      expect(existsSync(join(dir, 'missing.json'))).toBe(false)
      writeFileSync(join(dir, 'last.json'), JSON.stringify({ startedAt: 'x', sources: [] }))
      reportTeamContent(teamContent, join(dir, 'last.json'))
      expect(JSON.parse(readFileSync(join(dir, 'last.json'), 'utf8'))).toEqual({ startedAt: 'x', sources: [], teamContent })
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe('team visit fields', () => {
  it('knows the address from the sheet, dated, and nothing else', () => {
    const fields = buildVisitFields({ team: { address: '1 Test Lane, Cary, NC', verifiedAt: '2026-11-20' }, dates: {} })
    const known = fields.filter((f: { status: string }) => f.status === 'known')
    expect(known).toHaveLength(1)
    expect(known[0]).toMatchObject({ key: 'address', sourceId: 'team-curated-places', verifiedAt: '2026-11-20' })
    expect(buildVisitFields({ team: {}, dates: {} }).every((f: { status: string }) => f.status === 'unknown')).toBe(true)
  })
})

describe('build', () => {
  it('with no snapshot, the catalog is exactly the committed release', { timeout: 60_000 }, () => {
    const base = builtCatalog()
    expect(base.teamContent).toBeNull()
    expect(base.catalog.sources.some((s) => (s as { id: string }).id === 'team-curated-places')).toBe(false)
    const committed = readFileSync(readRelease(dataDir).catalogPath, 'utf8')
    expect(base.outputs['catalog.json']).toBe(committed)
    expect(build({ write: false, teamDir: join(tmpdir(), 'no-such-team-dir') }).outputs['catalog.json']).toBe(committed)
  })

  it('publishes the valid fixture rows with the right town and source, and reports the bad ones', { timeout: 60_000 }, () => {
    const base = builtCatalog()
    const r = build({ write: false, teamDir: fixtureDir })
    expect(r.teamContent).toMatchObject({ published: 2, skipped: 4 })
    expect(r.teamContent?.problems.map((p) => [p.row, p.column])).toEqual([[4, 'category'], [5, 'description'], [6, 'lat'], [7, 'website']])
    expect(JSON.stringify(r.teamContent)).not.toMatch(/555|restaurant|example\.org/)
    const places = r.catalog.places as { id: string; municipality: string; sourceIds: string[]; category: string; url?: string; address?: string }[]
    expect(places.length).toBe(base.catalog.places.length + 2)
    const garden = places.find((p) => p.id === 'team-test-garden-one')
    expect(garden).toMatchObject({ municipality: 'Cary', sourceIds: ['team-curated-places'], category: 'community', url: 'https://example.org/garden', address: '1 Test Lane, Cary, NC' })
    expect(places.find((p) => p.id === 'team-test-hall-two')).toMatchObject({ municipality: 'Apex', sourceIds: ['team-curated-places'] })
    expect(places.some((p) => /bad-|far-away|draft/.test(p.id))).toBe(false)
    const source = (r.catalog.sources as { id: string; license: string; attribution: string; licenceStatus: string; title: string }[]).find((s) => s.id === 'team-curated-places')
    expect(source).toBeDefined()
    expect(source).toMatchObject({ attribution: 'Cary Explorer team', licenceStatus: 'open', title: 'Team curated places', license: 'Cary Explorer team content (licence wording to be agreed, #132)' })
    expect(r.details['team-test-garden-one'].fields.find((f) => f.key === 'address')).toMatchObject({ status: 'known', sourceId: 'team-curated-places', verifiedAt: '2026-11-20' })
    expect(r.details['team-test-garden-one'].sourceRecords).toEqual([{ sourceId: 'team-curated-places', recordId: 'test-garden-one' }])
    expect(r.details['team-test-hall-two'].fields.find((f) => f.key === 'address')).toMatchObject({ status: 'unknown' })
  })
})
