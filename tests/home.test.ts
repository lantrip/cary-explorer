import { beforeEach, describe, expect, it } from 'vitest'
import { placesPerTheme, themeBlurb, themeIconCategory, townsWithPlaces } from '../src/features/home/home'
import { parseUrlState, shouldShowHome } from '../src/lib/urlState'
import { useAppStore } from '../src/store/useAppStore'
import { THEME_IDS } from '../src/features/themes/taxonomy'

const home = (search: string) => shouldShowHome(parseUrlState(search))

describe('shouldShowHome', () => {
  it('shows home for a plain visit', () => {
    expect(home('')).toBe(true)
    expect(home('?')).toBe(true)
  })
  it('skips home for any deep link', () => {
    for (const search of [
      '?place=park-1',
      '?q=trail',
      '?map=12.00/35.79150/-78.70000',
      '?layers=-park',
      '?themes=water',
      '?themes=none',
      '?amenities=restrooms',
      '?view=list',
      '?view=map',
      '?town=apex',
      '?collection=family-walks',
      '?about=1',
    ]) {
      expect(home(search), search).toBe(false)
    }
  })
  it('still shows home when the URL has only junk or values the app rejects', () => {
    expect(home('?utm_source=news&fbclid=abc')).toBe(true)
    expect(home('?place=NOT%20VALID!')).toBe(true)
    expect(home('?q=%20%20')).toBe(true)
    expect(home('?map=1/2/3')).toBe(true)
    expect(home('?town=atlantis&view=grid')).toBe(true)
  })
  it('a real param next to junk skips home', () => {
    expect(home('?utm_source=x&place=park-1')).toBe(false)
  })
})

describe('home helpers', () => {
  it('counts places per theme and includes empty themes', () => {
    const counts = placesPerTheme([{ theme: 'water' }, { theme: 'water' }, { theme: 'history' }])
    expect(counts.water).toBe(2)
    expect(counts.history).toBe(1)
    expect(counts['art-community']).toBe(0)
    expect(Object.keys(counts).sort()).toEqual([...THEME_IDS].sort())
  })
  it('counts towns with places and ignores the county-wide area', () => {
    const places = [
      { municipality: 'Cary' },
      { municipality: 'Cary' },
      { municipality: 'Apex' },
      { municipality: 'Unincorporated Wake County' },
      { municipality: 'Chatham' },
    ]
    expect(townsWithPlaces(places)).toBe(2)
    expect(townsWithPlaces([])).toBe(0)
  })
  it('has a blurb for every theme and an icon category that belongs to it', () => {
    for (const id of THEME_IDS) {
      expect(themeBlurb(id), id).toBeTruthy()
      expect(themeIconCategory(id)).toBeTruthy()
    }
    expect(themeBlurb('nope' as never)).toBeNull()
  })
})

describe('welcome page state', () => {
  beforeEach(() => {
    useAppStore.setState({ homeOpen: true, selectedPlaceId: null, collectionId: null, eventsOpen: false, view: 'map' })
  })
  const apply = (home?: boolean) =>
    useAppStore.getState().applyUrlState({ selectedPlaceId: null, origin: 'user', home })

  it('starts closed in Node (no URL)', () => {
    expect(typeof window).toBe('undefined')
  })
  it('selecting a place, a collection or the events list closes it', () => {
    useAppStore.getState().setSelectedPlaceId('p1')
    expect(useAppStore.getState().homeOpen).toBe(false)
    useAppStore.setState({ homeOpen: true, selectedPlaceId: null })
    useAppStore.getState().setCollectionId('c1')
    expect(useAppStore.getState().homeOpen).toBe(false)
    useAppStore.setState({ homeOpen: true, collectionId: null })
    useAppStore.getState().setEventsOpen(true)
    expect(useAppStore.getState().homeOpen).toBe(false)
  })
  it('applying a URL opens home only when told it is a plain visit', () => {
    apply(true)
    expect(useAppStore.getState().homeOpen).toBe(true)
    apply(false)
    expect(useAppStore.getState().homeOpen).toBe(false)
    apply()
    expect(useAppStore.getState().homeOpen).toBe(false)
  })
  it('openHome clears the selection, collection and events list', () => {
    useAppStore.setState({ homeOpen: false, selectedPlaceId: 'p1', collectionId: 'c1', eventsOpen: true })
    useAppStore.getState().openHome()
    const s = useAppStore.getState()
    expect([s.homeOpen, s.selectedPlaceId, s.collectionId, s.eventsOpen]).toEqual([true, null, null, false])
  })
  it('a theme card leaves only that theme on, in map view', () => {
    useAppStore.setState({ view: 'list', layerOverrides: { 'proposed-trails': true } })
    useAppStore.getState().showOnlyTheme('water')
    const s = useAppStore.getState()
    expect(s.homeOpen).toBe(false)
    expect(s.activeThemes).toEqual(['water'])
    expect(s.layerOverrides).toEqual({})
    expect(s.view).toBe('map')
  })
})
