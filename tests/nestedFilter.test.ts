// Rules of the nested category filter: which layers show, category switches, counts, Reset and URL limits.
import { beforeEach, describe, expect, it } from 'vitest'
import {
  LAYER_IDS,
  MAX_LAYERS_LENGTH,
  canOpenTheme,
  categoriesWithData,
  countByCategory,
  isFilterChanged,
  parseLayers,
  resolveLayers,
  setThemeLayer,
  shownLayers,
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
const DATA: CategoryId[] = ['park', 'trail', 'history', 'wildlife', 'creek', 'watershed', 'community', 'fire-station', 'library', 'drop-off']
const AC: ThemeId = 'art-community'
const PT: ThemeId = 'parks-trails'

describe('shownLayers and canOpenTheme', () => {
  it('leaves out categories without data and keeps geometry layers', () => {
    expect(shownLayers(AC, DATA)).toEqual(['community', 'fire-station', 'library', 'drop-off', 'town-limits'])
    expect(shownLayers(PT, DATA)).toEqual(['park', 'trail', 'park-outlines', 'proposed-trails'])
  })
  it('treats a null catalog as every category having data', () => {
    expect(shownLayers(AC, null)).toEqual(['art', 'community', 'fire-station', 'library', 'drop-off', 'town-limits'])
  })
  it('returns nothing when no category has data, even for geometry', () => {
    expect(shownLayers(PT, ['creek', 'watershed'])).toEqual([])
    expect(shownLayers('history', [])).toEqual([])
  })
  it('opens only with two or more entries', () => {
    expect(canOpenTheme(AC, DATA)).toBe(true)
    expect(canOpenTheme('water', DATA)).toBe(true)
    expect(canOpenTheme('water', ['creek'])).toBe(false)
    expect(canOpenTheme('history', DATA)).toBe(false)
    expect(canOpenTheme(PT, ['park'])).toBe(true)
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

describe('isFilterChanged', () => {
  it('is false when every theme is on and nothing overrides a default', () => {
    expect(isFilterChanged(ALL, {})).toBe(false)
  })
  it('is true when a theme is off', () => {
    expect(isFilterChanged(ALL.filter((t) => t !== AC), {})).toBe(true)
    expect(isFilterChanged([], {})).toBe(true)
  })
  it('is true when a layer differs from its default', () => {
    expect(isFilterChanged(ALL, { 'fire-station': true })).toBe(true)
    expect(isFilterChanged(ALL, { 'proposed-trails': true })).toBe(true)
  })
  it('ignores an override that equals the default', () => {
    expect(isFilterChanged(ALL, { park: true, 'fire-station': false })).toBe(false)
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
  beforeEach(() => useAppStore.setState({ activeThemes: [...ALL], layerOverrides: {}, town: null, amenityFilters: [] }))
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
  it('resetFilters puts every theme and default back, and leaves town and amenities alone', () => {
    useAppStore.setState({
      activeThemes: ALL.filter((t) => t !== AC),
      layerOverrides: { 'proposed-trails': true },
      town: 'apex',
      amenityFilters: ['restrooms'],
    })
    const c = calls()
    useAppStore.getState().resetFilters()
    c.off()
    const s = useAppStore.getState()
    expect(c.count()).toBe(1)
    expect(s.activeThemes).toEqual(ALL)
    expect(s.layerOverrides).toEqual({})
    expect(s.town).toBe('apex')
    expect(s.amenityFilters).toEqual(['restrooms'])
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
