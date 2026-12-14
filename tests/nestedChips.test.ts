import { beforeEach, describe, expect, it } from 'vitest'
import {
  LAYER_IDS,
  MAX_LAYERS_LENGTH,
  canOpenTheme,
  categoriesWithData,
  countByCategory,
  isThemeChanged,
  parseLayers,
  resolveLayers,
  setThemeLayer,
  setWholeTheme,
  shownLayers,
  themeState,
  type LayerOverrides,
} from '../src/features/themes/layerSelection'
import { CATEGORY_THEME } from '../src/features/themes/themes'
import { ALL_THEME_IDS, MAX_THEMES_LENGTH, parseUrlState, serializeUrlState, type UrlState } from '../src/lib/urlState'
import { useAppStore } from '../src/store/useAppStore'
import type { CategoryId, Place, ThemeId } from '../src/types/place'

const place = (id: string, category: CategoryId): Place => ({
  id,
  name: id,
  aliases: [],
  category,
  theme: CATEGORY_THEME[category],
  municipality: 'Cary',
  coverage: 'core',
  centroid: [-78.8, 35.8],
  description: '',
  sourceIds: [],
})
const ALL = [...ALL_THEME_IDS]
// Every category except art has places, like the live catalog.
const DATA: CategoryId[] = ['park', 'trail', 'history', 'wildlife', 'water', 'community', 'fire-station', 'library']
const AC: ThemeId = 'art-community'
const PT: ThemeId = 'parks-trails'

describe('shownLayers and canOpenTheme', () => {
  it('leaves out categories without data and keeps geometry layers', () => {
    expect(shownLayers(AC, DATA)).toEqual(['community', 'fire-station', 'library'])
    expect(shownLayers(PT, DATA)).toEqual(['park', 'trail', 'park-outlines', 'proposed-trails'])
  })
  it('treats a null catalog as every category having data', () => {
    expect(shownLayers(AC, null)).toEqual(['art', 'community', 'fire-station', 'library'])
  })
  it('returns nothing when no category has data, even for geometry', () => {
    expect(shownLayers(PT, ['water'])).toEqual([])
    expect(shownLayers('history', [])).toEqual([])
  })
  it('opens only with two or more entries', () => {
    expect(canOpenTheme(AC, DATA)).toBe(true)
    expect(canOpenTheme('water', DATA)).toBe(false)
    expect(canOpenTheme('history', DATA)).toBe(false)
    expect(canOpenTheme(PT, ['park'])).toBe(true)
  })
})

describe('themeState', () => {
  it('is off for an inactive theme', () => {
    expect(themeState('water', [], {}, DATA)).toBe('off')
  })
  it('reads on when all categories with data are on, art being ignored', () => {
    expect(themeState('water', ALL, {}, DATA)).toBe('on')
    expect(themeState(AC, ALL, { 'fire-station': true }, DATA)).toBe('on')
  })
  it('reads some for default Art & community because fire stations start off', () => {
    expect(themeState(AC, ALL, {}, DATA)).toBe('some')
  })
  it('reads off when none is on', () => {
    expect(themeState(AC, ALL, { community: false, library: false }, DATA)).toBe('off')
  })
  it('ignores geometry layers', () => {
    expect(themeState(PT, ALL, {}, DATA)).toBe('on')
    expect(themeState(PT, ALL, { 'park-outlines': false, 'proposed-trails': true }, DATA)).toBe('on')
  })
})

describe('setThemeLayer', () => {
  it('sets a layer in an active theme', () => {
    const r = setThemeLayer(ALL, {}, 'fire-station', true, DATA)
    expect(r.themes).toEqual(ALL)
    expect(r.overrides).toEqual({ 'fire-station': true })
  })
  it('turns the theme off when the last category goes off', () => {
    let r = setThemeLayer(ALL, { 'fire-station': true }, 'community', false, DATA)
    r = setThemeLayer(r.themes, r.overrides, 'library', false, DATA)
    r = setThemeLayer(r.themes, r.overrides, 'fire-station', false, DATA)
    expect(r.themes).not.toContain(AC)
    expect(r.overrides).toEqual({})
  })
  it('does not turn the theme off for a geometry switch', () => {
    const r = setThemeLayer(ALL, {}, 'park-outlines', false, DATA)
    expect(r.themes).toContain(PT)
    expect(r.overrides).toEqual({ 'park-outlines': false })
  })
  it('shows only the chosen category when the theme was inactive', () => {
    const themes = ALL.filter((t) => t !== AC)
    const r = setThemeLayer(themes, {}, 'library', true, DATA)
    expect(r.themes).toEqual([...themes, AC])
    expect(resolveLayers(r.themes, r.overrides).filter((id) => ['art', 'community', 'fire-station', 'library'].includes(id))).toEqual(['library'])
  })
  it('keeps geometry defaults when opening a theme from a category', () => {
    const themes = ALL.filter((t) => t !== PT)
    const r = setThemeLayer(themes, {}, 'trail', true, DATA)
    expect(resolveLayers(r.themes, r.overrides).filter((id) => ['park', 'trail', 'park-outlines', 'proposed-trails'].includes(id))).toEqual([
      'trail',
      'park-outlines',
    ])
  })
  it('adds a geometry layer to the defaults when the theme was inactive', () => {
    const themes = ALL.filter((t) => t !== PT)
    const r = setThemeLayer(themes, {}, 'proposed-trails', true, DATA)
    expect(r.themes.at(-1)).toBe(PT)
    expect(r.overrides).toEqual({ 'proposed-trails': true })
  })
  it('changes nothing when turning something off in an inactive theme', () => {
    const themes = ALL.filter((t) => t !== AC)
    const r = setThemeLayer(themes, {}, 'library', false, DATA)
    expect(r).toEqual({ themes, overrides: {} })
  })
  it('leaves other themes alone', () => {
    const themes = ALL.filter((t) => t !== AC)
    const r = setThemeLayer(themes, { 'proposed-trails': true }, 'library', true, DATA)
    expect(r.overrides['proposed-trails']).toBe(true)
    expect(r.themes.slice(0, themes.length)).toEqual(themes)
  })
  it('does not mutate its inputs', () => {
    const themes = ALL.filter((t) => t !== AC)
    const overrides: LayerOverrides = { 'proposed-trails': true }
    const t0 = [...themes]
    setThemeLayer(themes, overrides, 'library', true, DATA)
    setThemeLayer(ALL, overrides, 'trail', false, DATA)
    expect(themes).toEqual(t0)
    expect(overrides).toEqual({ 'proposed-trails': true })
  })
})

describe('setWholeTheme', () => {
  it('turns every category on and leaves proposed trails off', () => {
    const r = setWholeTheme(ALL, { park: false }, PT, true)
    expect(r.overrides).toEqual({})
    expect(resolveLayers(r.themes, r.overrides)).not.toContain('proposed-trails')
  })
  it('keeps geometry switches as they are', () => {
    const r = setWholeTheme(ALL, { 'proposed-trails': true, 'park-outlines': false, trail: false }, PT, true)
    expect(r.overrides).toEqual({ 'proposed-trails': true, 'park-outlines': false })
  })
  it('activates an inactive theme at the end and turns fire stations on', () => {
    const themes = ALL.filter((t) => t !== AC)
    const r = setWholeTheme(themes, {}, AC, true)
    expect(r.themes.at(-1)).toBe(AC)
    expect(themeState(AC, r.themes, r.overrides, DATA)).toBe('on')
  })
  it('turning off removes the theme and clears its overrides only', () => {
    const r = setWholeTheme(ALL, { 'fire-station': true, 'proposed-trails': true }, AC, false)
    expect(r.themes).not.toContain(AC)
    expect(r.overrides).toEqual({ 'proposed-trails': true })
  })
  it('does not mutate its inputs', () => {
    const overrides: LayerOverrides = { trail: false }
    setWholeTheme(ALL, overrides, PT, true)
    setWholeTheme(ALL, overrides, PT, false)
    expect(overrides).toEqual({ trail: false })
    expect(ALL).toHaveLength(5)
  })
})

describe('isThemeChanged', () => {
  it('is false for inactive themes and untouched defaults', () => {
    expect(isThemeChanged(AC, ALL, {}, DATA)).toBe(false)
    expect(isThemeChanged(AC, [], { library: false }, DATA)).toBe(false)
  })
  it('is true when a shown layer differs from its default', () => {
    expect(isThemeChanged(AC, ALL, { 'fire-station': true }, DATA)).toBe(true)
    expect(isThemeChanged(PT, ALL, { 'proposed-trails': true }, DATA)).toBe(true)
  })
  it('ignores a differing layer that is not shown', () => {
    expect(isThemeChanged(AC, ALL, { art: false }, DATA)).toBe(false)
  })
})

describe('counts', () => {
  it('counts places per category', () => {
    const places = [place('a', 'park'), place('b', 'park'), place('c', 'library')]
    expect(countByCategory(places)).toEqual({ park: 2, library: 1 })
    expect(categoriesWithData(places)).toEqual(['park', 'library'])
  })
})

describe('store actions fire subscribers once', () => {
  beforeEach(() => useAppStore.setState({ activeThemes: [...ALL], layerOverrides: {} }))
  const calls = () => {
    let n = 0
    const off = useAppStore.subscribe(() => n++)
    return { count: () => n, off }
  }
  it('switchThemeLayer', () => {
    const c = calls()
    useAppStore.getState().switchThemeLayer('fire-station', true, DATA)
    c.off()
    expect(c.count()).toBe(1)
    expect(useAppStore.getState().layerOverrides).toEqual({ 'fire-station': true })
  })
  it('switchWholeTheme, including activating a theme', () => {
    useAppStore.setState({ activeThemes: ALL.filter((t) => t !== AC) })
    const c = calls()
    useAppStore.getState().switchWholeTheme(AC, true)
    c.off()
    expect(c.count()).toBe(1)
    expect(useAppStore.getState().activeThemes).toContain(AC)
  })
  it('resetThemeLayers', () => {
    useAppStore.setState({ layerOverrides: { 'fire-station': true, 'proposed-trails': true } })
    const c = calls()
    useAppStore.getState().resetThemeLayers(AC)
    c.off()
    expect(c.count()).toBe(1)
    expect(useAppStore.getState().layerOverrides).toEqual({ 'proposed-trails': true })
  })
})

describe('URL limits', () => {
  const base: UrlState = { place: null, themes: [...ALL_THEME_IDS], view: 'map', q: '', town: null, map: null }
  it('round-trips a URL with every layer flipped', () => {
    const layers: LayerOverrides = {}
    for (const id of LAYER_IDS) layers[id] = !(resolveLayers(ALL, {}).includes(id))
    const url = serializeUrlState({ ...base, layers })
    expect(parseUrlState(url).layers).toEqual(layers)
  })
  it('still ignores over-long values', () => {
    const long = Array.from({ length: 200 }, () => 'proposed-trails').join(',')
    expect(long.length).toBeGreaterThan(MAX_LAYERS_LENGTH)
    expect(parseLayers(long)).toEqual({})
    expect(parseLayers(long.slice(0, MAX_LAYERS_LENGTH - 20))).toEqual({ 'proposed-trails': true })
    const themes = Array.from({ length: 100 }, () => 'water').join(',')
    expect(themes.length).toBeGreaterThan(MAX_THEMES_LENGTH)
    expect(parseUrlState(`?themes=${themes}`).themes).toBeUndefined()
    expect(parseUrlState('?themes=water').themes).toEqual(['water'])
  })
})
