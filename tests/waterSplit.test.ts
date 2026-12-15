// Water is split into Creeks and Watersheds: the released "water" category maps by id, and old links still work.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { beforeEach, describe, expect, it } from 'vitest'
import { readRelease } from '../pipeline/lib/release.mjs'
import { appCategory, parseCatalog } from '../src/features/places/catalog'
import { canOpenTheme, closeEmptyThemes, parseLayers, resolveLayers, shownLayers } from '../src/features/themes/layerSelection'
import { useAppStore } from '../src/store/useAppStore'
import { ALL_THEME_IDS, parseUrlState } from '../src/lib/urlState'
import type { ThemeId } from '../src/types/place'

const release = readRelease(fileURLToPath(new URL('../public/data', import.meta.url)))
const raw = JSON.parse(readFileSync(release.catalogPath, 'utf8')) as { places: { id: string; category: string }[] }
const ALL: ThemeId[] = [...ALL_THEME_IDS]

describe('appCategory', () => {
  it('splits released "water" by id prefix and passes everything else through', () => {
    expect(appCategory('water', 'watershed-030202010801')).toBe('watershed')
    expect(appCategory('water', 'creek-swift-creek')).toBe('creek')
    expect(appCategory('park', 'watershed-x')).toBe('park')
    expect(appCategory('creek', 'creek-x')).toBe('creek')
    expect(appCategory('watershed', 'anything')).toBe('watershed')
  })
})

describe('the committed catalog', () => {
  const parsed = parseCatalog(raw)
  it('has 172 creeks and 57 watersheds and no leftover "water"', () => {
    expect(parsed.places.filter((p) => p.category === 'creek')).toHaveLength(172)
    expect(parsed.places.filter((p) => p.category === 'watershed')).toHaveLength(57)
    expect(parsed.places.some((p) => (p.category as string) === 'water')).toBe(false)
  })
  it('keeps every place id in the same order', () => {
    expect(parsed.places.map((p) => p.id)).toEqual(raw.places.map((p) => p.id))
  })
  it('puts the Water theme on both new categories', () => {
    for (const p of parsed.places) if (p.category === 'creek' || p.category === 'watershed') expect(p.theme).toBe('water')
  })
})

describe('old water links', () => {
  it('reads water and -water as both new ids', () => {
    expect(parseLayers('water')).toEqual({ creek: true, watershed: true })
    expect(parseLayers('-water')).toEqual({ creek: false, watershed: false })
    expect(parseLayers('-creek')).toEqual({ creek: false })
  })
  it('lets the last mention win', () => {
    expect(parseLayers('-water,creek')).toEqual({ creek: true, watershed: false })
    expect(parseLayers('water,-creek')).toEqual({ creek: false, watershed: true })
    expect(parseLayers('-creek,water')).toEqual({ creek: true, watershed: true })
  })
})

describe('opening a link that switches the whole Water theme off', () => {
  beforeEach(() => useAppStore.getState().resetFilters())
  const open = (search: string) => {
    const u = parseUrlState(search)
    useAppStore.getState().applyUrlState({ themes: u.themes, layers: u.layers, selectedPlaceId: null, origin: 'user' })
    const s = useAppStore.getState()
    return { themes: s.activeThemes, overrides: s.layerOverrides }
  }
  it('?layers=-water turns the theme off with no leftover override', () => {
    const r = open('?layers=-water')
    expect(r.themes).toEqual(ALL.filter((t) => t !== 'water'))
    expect(r.overrides).toEqual({})
  })
  it('?layers=-water with themes= listing water also closes it', () => {
    const r = open('?themes=parks-trails,water&layers=-water')
    expect(r.themes).toEqual(['parks-trails'])
    expect(r.overrides).toEqual({})
  })
  it('?themes= without water ignores the water override', () => {
    const r = open('?themes=parks-trails&layers=-water')
    expect(r.themes).toEqual(['parks-trails'])
    expect(r.overrides).toEqual({})
  })
  it('?layers=-creek alone leaves watersheds on', () => {
    const r = open('?layers=-creek')
    expect(r.themes).toEqual(ALL)
    expect(r.overrides).toEqual({ creek: false })
    expect(resolveLayers(r.themes, r.overrides)).toContain('watershed')
    expect(resolveLayers(r.themes, r.overrides)).not.toContain('creek')
  })
  it('?layers=water changes nothing', () => {
    const r = open('?layers=water')
    expect(r.themes).toEqual(ALL)
    expect(r.overrides).toEqual({})
  })
  it('closeEmptyThemes leaves other themes and partial overrides alone', () => {
    expect(closeEmptyThemes(ALL, { creek: false, watershed: false, trail: false })).toEqual({
      themes: ALL.filter((t) => t !== 'water'),
      overrides: { trail: false },
    })
  })
})

describe('the Water theme has two switches', () => {
  it('opens with creeks and watersheds', () => {
    expect(canOpenTheme('water', ['creek', 'watershed'])).toBe(true)
    expect(shownLayers('water', ['creek', 'watershed'])).toEqual(['creek', 'watershed'])
    expect(canOpenTheme('water', ['creek'])).toBe(false)
  })
})

describe('built-in object names in a link', () => {
  it('are ignored like any unknown id, and the rest of the link still works', () => {
    expect(parseLayers('constructor,-__proto__,toString,-creek')).toEqual({ creek: false })
    expect(parseUrlState('?layers=constructor&town=cary')).toEqual({ town: 'cary' })
  })
})
