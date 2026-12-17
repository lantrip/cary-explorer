// Wording and numbers for the theme list (pure functions, no DOM).
import { describe, expect, it } from 'vitest'
import { allThemesAction, allThemesState, formatCount, placesText, sumCounts, switchName, themeCountText, themePlaces, themeSwitchName } from '../src/features/themes/filterText'
import { resolveLayers } from '../src/features/themes/layerSelection'
import { ALL_THEME_IDS, parseUrlState, serializeUrlState } from '../src/lib/urlState'
import { useAppStore } from '../src/store/useAppStore'
import type { CategoryId, ThemeId } from '../src/types/place'

const ALL = [...ALL_THEME_IDS]
const DATA: CategoryId[] = ['park', 'trail', 'history', 'wildlife', 'creek', 'watershed', 'community', 'fire-station', 'library', 'drop-off']
const COUNTS = { park: 10, trail: 5, community: 8, 'fire-station': 89, library: 23, creek: 172, watershed: 57 }

describe('filter text', () => {
  it('formats counts with thousands separators', () => {
    expect(formatCount(0)).toBe('0')
    expect(formatCount(999)).toBe('999')
    expect(formatCount(1204)).toBe('1,204')
  })

  it('says "1 place" and "n places"', () => {
    expect(placesText(1)).toBe('1 place')
    expect(placesText(0)).toBe('0 places')
    expect(placesText(1204)).toBe('1,204 places')
  })

  it('names a switch with its count, or the bare label when there is none', () => {
    expect(switchName('Libraries', 23)).toBe('Libraries, 23 places')
    expect(switchName('Libraries', 1)).toBe('Libraries, 1 place')
    expect(switchName('Libraries', 0)).toBe('Libraries, 0 places')
    expect(switchName('Park outlines', null)).toBe('Park outlines')
  })

  it('sums category counts and ignores geometry layers', () => {
    expect(sumCounts(['park', 'trail', 'park-outlines', 'proposed-trails'], { park: 10, trail: 5 })).toBe(15)
    expect(sumCounts(['library'], { park: 10 })).toBe(0)
    expect(sumCounts([], { park: 10 })).toBe(0)
  })
})

describe('theme places and text', () => {
  const AC: ThemeId = 'art-community'
  it('counts what a partly-on theme shows against its total', () => {
    // Fire stations start off, so Art & community shows 8 + 23 of 120.
    const selection = resolveLayers(ALL, {})
    expect(themePlaces(AC, DATA, selection, COUNTS)).toEqual({ shown: 31, total: 120 })
    expect(themeCountText(31, 120)).toBe('31 of 120')
    expect(themeSwitchName('Art & community', 31, 120)).toBe('Art & community, 31 of 120 places')
  })
  it('reads just the total when a theme is fully on', () => {
    const selection = resolveLayers(ALL, {})
    expect(themePlaces('water', DATA, selection, COUNTS)).toEqual({ shown: 229, total: 229 })
    expect(themeCountText(229, 229)).toBe('229')
    expect(themeSwitchName('Water', 229, 229)).toBe('Water, 229 places')
  })
  it('reads just the total when a theme is off, shown being 0', () => {
    const selection = resolveLayers(ALL.filter((t) => t !== AC), {})
    expect(themePlaces(AC, DATA, selection, COUNTS)).toEqual({ shown: 0, total: 120 })
    expect(themeCountText(0, 120)).toBe('120')
    expect(themeSwitchName('Art & community', 0, 120)).toBe('Art & community, 120 places')
  })
  it('ignores geometry layers and categories without data', () => {
    const selection = resolveLayers(ALL, { 'proposed-trails': true })
    expect(themePlaces('parks-trails', DATA, selection, COUNTS)).toEqual({ shown: 15, total: 15 })
    expect(themePlaces('parks-trails', ['creek', 'watershed'], selection, COUNTS)).toEqual({ shown: 0, total: 0 })
  })
  it('says "1 place" for a single place', () => {
    expect(themeSwitchName('History', 1, 1)).toBe('History, 1 place')
    expect(themeSwitchName('Art & community', 1, 2)).toBe('Art & community, 1 of 2 places')
  })
})

describe('show all / hide all', () => {
  it('reads the state of the theme switches', () => {
    expect(allThemesState(ALL, ALL)).toBe('all-on')
    expect(allThemesState([], ALL)).toBe('all-off')
    expect(allThemesState([ALL[0]], ALL)).toBe('some')
  })
  it('offers "Hide all" while any theme is on and "Show all" once all are off', () => {
    expect(allThemesAction('all-on')).toMatchObject({ label: 'Hide all', ariaLabel: 'Hide all themes', visible: false })
    expect(allThemesAction('some')).toMatchObject({ label: 'Hide all', visible: false })
    expect(allThemesAction('all-off')).toMatchObject({ label: 'Show all', ariaLabel: 'Show all themes', visible: true })
  })
  it('the store sets every theme in one update and all-off round-trips through the URL', () => {
    const { setAllThemes } = useAppStore.getState()
    setAllThemes(false)
    expect(useAppStore.getState().activeThemes).toEqual([])
    const search = serializeUrlState({ place: null, view: 'map', q: '', town: null, map: null, themes: useAppStore.getState().activeThemes })
    expect(search).toBe('?themes=none')
    expect(parseUrlState(search).themes).toEqual([])
    setAllThemes(true)
    expect(allThemesState(useAppStore.getState().activeThemes, ALL)).toBe('all-on')
    expect(useAppStore.getState().layerOverrides).toEqual({})
  })
})
