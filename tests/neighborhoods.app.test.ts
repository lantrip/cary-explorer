// Neighbourhood search: lenient parsing, name matching, manifest key, and intents still winning.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { getNeighborhoods, matchNeighborhoods, parseNeighborhoods, resetNeighborhoods } from '../src/features/neighborhoods/neighborhoods'
import { parseManifest, resetRelease } from '../src/features/places/release'
import { parseIntent } from '../src/features/search/intent'
import { CATEGORY_THEME } from '../src/features/themes/themes'
import { TOWNS } from '../src/features/towns/coverage'
import type { CategoryId } from '../src/types/place'

const hood = (id: string, name: string, extra: Record<string, unknown> = {}) => ({
  id: `cary-hood-${id}`,
  name,
  bbox: [-78.8, 35.7, -78.79, 35.71],
  point: [-78.795, 35.705],
  ...extra,
})
const doc = (...hoods: unknown[]) => ({ sourceId: 'cary-residential-boundaries', neighborhoods: hoods })
const names = (q: string, list = parseNeighborhoods(doc(hood('a', 'Preston'), hood('b', 'Lochmere'), hood('c', 'The Highlands'), hood('d', "St. Andrew's Pointe")))) =>
  matchNeighborhoods(q, list).map((h) => h.name)

describe('parseNeighborhoods', () => {
  it('keeps valid entries', () => {
    expect(parseNeighborhoods(doc(hood('a', 'Preston')))).toEqual([
      { id: 'cary-hood-a', name: 'Preston', bbox: [-78.8, 35.7, -78.79, 35.71], point: [-78.795, 35.705] },
    ])
  })
  it('gives [] for missing or broken documents', () => {
    for (const bad of [undefined, null, 'x', 5, [], {}, { neighborhoods: 'no' }]) expect(parseNeighborhoods(bad)).toEqual([])
  })
  it('drops bad entries and duplicate ids', () => {
    const out = parseNeighborhoods(
      doc(
        hood('a', 'Good'),
        hood('a', 'Duplicate'),
        hood('b', ' '),
        hood('c', 'NoBox', { bbox: [1, 2] }),
        hood('d', 'Inverted', { bbox: [-78.7, 35.7, -78.8, 35.71] }),
        hood('e', 'NaN', { point: [Number.NaN, 1] }),
        hood('f', 'Far', { bbox: [-78.8, 35.7, -78.79, 95] }),
        null,
        'x',
      ),
    )
    expect(out.map((h) => h.name)).toEqual(['Good'])
  })
})

describe('matchNeighborhoods', () => {
  it('matches a name prefix, ignoring case', () => {
    expect(names('pres')).toEqual(['Preston'])
    expect(names('LOCHM')).toEqual(['Lochmere'])
  })
  it('matches a later word', () => {
    expect(names('highlands')).toEqual(['The Highlands'])
    expect(names('the high')).toEqual(['The Highlands'])
  })
  it('ignores punctuation', () => {
    expect(names('st andrews')).toEqual(["St. Andrew's Pointe"])
    expect(names("st. andrew's")).toEqual(["St. Andrew's Pointe"])
  })
  it('gives nothing for empty, punctuation-only or unrelated text', () => {
    expect(names('')).toEqual([])
    expect(names(' - ')).toEqual([])
    expect(names('zzz')).toEqual([])
  })
  it('caps at 3 and puts name-prefix hits before later-word hits', () => {
    const list = parseNeighborhoods(
      doc(hood('a', 'Bond Lakes'), hood('b', 'Lake Pine'), hood('c', 'Lakeside'), hood('d', 'Lake Crest'), hood('e', 'Lakewood')),
    )
    const out = names('lake', list)
    expect(out).toHaveLength(3)
    expect(out).toEqual(['Lake Pine', 'Lakeside', 'Lake Crest'])
  })
})

describe('intents keep winning', () => {
  it('"parks in Cary" parses as an intent, and the neighbourhood named Cary Park does not match it', () => {
    const categories = Object.keys(CATEGORY_THEME) as CategoryId[]
    expect(parseIntent('parks in Cary', { towns: TOWNS, categories, places: [] })?.kind).toBe('category-in-town')
    expect(names('parks in cary', parseNeighborhoods(doc(hood('p', 'Cary Park'))))).toEqual([])
  })
})

describe('manifest and loading', () => {
  const base = (extra: Record<string, unknown> = {}) => ({
    version: 'abcdef0123456789',
    artifacts: { catalog: 'c.json', relationships: 'r.json', places: 'places/', ...extra },
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    resetNeighborhoods()
    resetRelease()
  })
  it('reads artifacts.neighborhoods, and ignores a missing or unsafe one', () => {
    expect(parseManifest(base({ neighborhoods: 'neighborhoods.abc.json' })).neighborhoodsUrl).toBe('/data/neighborhoods.abc.json')
    expect(parseManifest(base()).neighborhoodsUrl).toBeUndefined()
    expect(parseManifest(base({ neighborhoods: '../x.json' })).neighborhoodsUrl).toBeUndefined()
  })
  it('loads to [] without error when the release has no artifact or the file is broken', async () => {
    const respond = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } })
    vi.stubGlobal('fetch', vi.fn(async () => respond(base())))
    expect(await getNeighborhoods()).toEqual([])
    resetNeighborhoods()
    resetRelease()
    vi.stubGlobal('fetch', vi.fn(async (u: string) => (String(u).includes('manifest') ? respond(base({ neighborhoods: 'n.json' })) : new Response('nope', { status: 500 }))))
    expect(await getNeighborhoods()).toEqual([])
  })
  it('loads and parses a valid artifact', async () => {
    const respond = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } })
    vi.stubGlobal('fetch', vi.fn(async (u: string) => (String(u).includes('manifest') ? respond(base({ neighborhoods: 'n.json' })) : respond(doc(hood('a', 'Preston'))))))
    expect((await getNeighborhoods()).map((h) => h.name)).toEqual(['Preston'])
  })
})
