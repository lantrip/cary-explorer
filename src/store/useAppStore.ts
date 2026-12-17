// Zustand store for global UI state: selection, theme filters, search query, view mode and mobile sheet state.
import { create } from 'zustand'
import type { AmenityKey, ThemeId } from '../types/place'
import { normalizeAmenities } from '../features/places/amenities'
import { THEMES } from '../features/themes/themes'
import { resolveRoute } from '../lib/route'
import {
  normalizeOverrides,
  closeEmptyThemes,
  reconcileOverrides,
  setThemeLayer,
  showAllOverrides,
  type WithData,
  type LayerId,
  type LayerOverrides,
} from '../features/themes/layerSelection'

export type ViewMode = 'map' | 'list'
export type SheetState = 'peek' | 'half' | 'full'

export interface CameraRequest {
  center: [number, number]
  zoom: number
  seq: number
}
export interface BoundsRequest {
  bbox: [number, number, number, number]
  seq: number
}

export interface FitRequest {
  seq: number
}
export interface UrlApply {
  themes?: ThemeId[]
  layers?: LayerOverrides
  amenities?: AmenityKey[]
  view?: ViewMode
  searchQuery?: string
  town?: string | null
  about?: boolean
  collectionId?: string | null
  /** Whether the welcome page shows after this URL is applied (the route is `/`); absent means closed. */
  home?: boolean
  selectedPlaceId: string | null
  missingPlaceId?: string | null
  origin: SelectionOrigin
}
export type SelectionOrigin = 'user' | 'url'

/** The welcome page is the `/` route: no window (tests, SSR) means the map. */
function initialHome(): boolean {
  return typeof window !== 'undefined' && resolveRoute(window.location.pathname, window.location.search).route === 'home'
}

interface AppState {
  // Welcome page open above the map: true exactly when the route is `/` (the map is `/map`). Real state or a place, collection, events list or point leaves it.
  homeOpen: boolean
  closeHome: () => void
  // Back to the welcome page: clears the selected place, open collection and events list.
  openHome: () => void
  // Welcome-page theme card: only this theme on at its defaults, map view, and the map frames its places. One `set`, so Back undoes it in one step.
  showOnlyTheme: (id: ThemeId) => void
  selectedPlaceId: string | null
  activeThemes: ThemeId[]
  // Layer switches that differ from the theme defaults (see features/themes/layerSelection.ts).
  layerOverrides: LayerOverrides
  // Visit-field filters (AND). A place passes only if the field is known for it; unknown never counts as "no".
  amenityFilters: AmenityKey[]
  searchQuery: string
  // Town slug (see features/towns/coverage.ts); null = all towns.
  town: string | null
  view: ViewMode
  sheetState: SheetState
  // Desktop side panel hidden. Transient UI state: deliberately not part of the shareable URL state.
  panelCollapsed: boolean
  // Where the current selection came from. 'url' (set only when the URL also carries a camera) skips the fly-to.
  selectionOrigin: SelectionOrigin
  // A place id from the URL that is not in the catalog: the panel shows a "not found" note.
  missingPlaceId: string | null
  // Credits & privacy dialog open (URL `about=1`).
  aboutOpen: boolean
  // Open curated collection (URL `collection=<id>`); the map and panel show only its places.
  collectionId: string | null
  setCollectionId: (id: string | null) => void
  // Upcoming-events list open. Transient panel state, not in the URL; opening it closes the place card and any collection.
  eventsOpen: boolean
  setEventsOpen: (open: boolean) => void
  openAbout: () => void
  closeAbout: () => void
  // One-shot camera move for the map (applied by `seq`, no animation).
  cameraRequest: CameraRequest | null
  // One-shot request to fit the map to the filtered places of the chosen town (applied by `seq`).
  fitRequest: FitRequest | null
  requestFit: () => void
  // One-shot request to fit the map to a lon/lat box (applied by `seq`).
  boundsRequest: BoundsRequest | null
  requestBounds: (bbox: [number, number, number, number]) => void
  requestCamera: (center: [number, number], zoom: number) => void
  dismissMissingPlace: () => void
  applyUrlState: (apply: UrlApply) => void
  setSelectedPlaceId: (id: string | null) => void
  // Temporary pin from coordinate search or a long-press on the map; never a place, not in the URL, cleared when a place is selected.
  droppedPin: { lat: number; lon: number } | null
  setDroppedPin: (pin: { lat: number; lon: number } | null) => void
  // Show a point (typed coordinates or a spot picked on the map); `recenter` also moves the camera to it.
  showPoint: (pin: { lat: number; lon: number }, recenter: boolean, zoom?: number) => void
  setActiveThemes: (themes: ThemeId[]) => void
  toggleTheme: (id: ThemeId) => void
  // Every theme on or off in one `set` ("Show all" / "Hide all"), so Back undoes it in one step; layers return to defaults.
  setAllThemes: (visible: boolean) => void
  setLayer: (id: LayerId, on: boolean) => void
  // Turns on every layer of the active themes.
  showAllLayers: () => void
  // One category switch in one `set`, so Back undoes it in one step.
  switchThemeLayer: (id: LayerId, on: boolean, withData: WithData) => void
  // Every theme on and every layer at its default; town and amenities stay as they are.
  resetFilters: () => void
  toggleAmenity: (key: AmenityKey) => void
  clearAmenities: () => void
  setSearchQuery: (query: string) => void
  setTown: (town: string | null) => void
  setView: (view: ViewMode) => void
  setSheetState: (state: SheetState) => void
  setPanelCollapsed: (collapsed: boolean) => void
  togglePanel: () => void
}

export const useAppStore = create<AppState>()((set) => ({
  homeOpen: initialHome(),
  closeHome: () => set({ homeOpen: false }),
  openHome: () => set({ homeOpen: true, selectedPlaceId: null, collectionId: null, eventsOpen: false, missingPlaceId: null }),
  showOnlyTheme: (id) =>
    set((s) => ({
      homeOpen: false,
      activeThemes: [id],
      layerOverrides: {},
      view: 'map' as ViewMode,
      sheetState: s.sheetState === 'full' ? 'half' : s.sheetState,
      selectedPlaceId: null,
      collectionId: null,
      eventsOpen: false,
      fitRequest: { seq: (s.fitRequest?.seq ?? 0) + 1 },
    })),
  selectedPlaceId: null,
  droppedPin: null,
  setDroppedPin: (droppedPin) => set({ droppedPin }),
  showPoint: (pin, recenter, zoom = 16) =>
    set((s) => ({
      droppedPin: pin,
      homeOpen: false,
      ...(recenter ? { cameraRequest: { center: [pin.lon, pin.lat] as [number, number], zoom, seq: (s.cameraRequest?.seq ?? 0) + 1 } } : {}),
    })),
  activeThemes: THEMES.map((t) => t.id),
  layerOverrides: {},
  amenityFilters: [],
  searchQuery: '',
  town: null,
  view: 'map',
  sheetState: 'peek',
  panelCollapsed: false,
  selectionOrigin: 'user',
  missingPlaceId: null,
  aboutOpen: false,
  collectionId: null,
  eventsOpen: false,
  setEventsOpen: (eventsOpen) =>
    set((s) => ({
      eventsOpen,
      homeOpen: eventsOpen ? false : s.homeOpen,
      // The list replaces the card and the collection view; the map goes back to the whole catalog.
      selectedPlaceId: eventsOpen ? null : s.selectedPlaceId,
      collectionId: eventsOpen ? null : s.collectionId,
      panelCollapsed: eventsOpen ? false : s.panelCollapsed,
      sheetState: eventsOpen && s.sheetState === 'peek' ? 'half' : s.sheetState,
    })),
  setCollectionId: (collectionId) =>
    set((s) => ({
      collectionId,
      homeOpen: collectionId !== null ? false : s.homeOpen,
      eventsOpen: collectionId !== null ? false : s.eventsOpen,
      // Opening shows the panel again; the list is the collection's own, so stay in the current view.
      panelCollapsed: collectionId !== null ? false : s.panelCollapsed,
      sheetState: collectionId !== null && s.sheetState === 'peek' ? 'half' : s.sheetState,
      // Opening a collection frames its places on the map.
      fitRequest: collectionId !== null ? { seq: (s.fitRequest?.seq ?? 0) + 1 } : s.fitRequest,
    })),
  openAbout: () => set({ aboutOpen: true }),
  closeAbout: () => set({ aboutOpen: false }),
  cameraRequest: null,
  fitRequest: null,
  boundsRequest: null,
  requestBounds: (bbox) => set((s) => ({ homeOpen: false, boundsRequest: { bbox, seq: (s.boundsRequest?.seq ?? 0) + 1 } })),
  requestFit: () => set((s) => ({ fitRequest: { seq: (s.fitRequest?.seq ?? 0) + 1 } })),
  requestCamera: (center, zoom) =>
    set((s) => ({ cameraRequest: { center, zoom, seq: (s.cameraRequest?.seq ?? 0) + 1 } })),
  dismissMissingPlace: () => set({ missingPlaceId: null }),
  applyUrlState: (a) =>
    set((s) => {
      const view = a.view ?? 'map'
      // A link that switches off every category of a theme (old `layers=-water`) opens with that theme off.
      const { themes, overrides } = closeEmptyThemes(a.themes ?? THEMES.map((t) => t.id), a.layers ?? {})
      return {
        activeThemes: themes,
        layerOverrides: overrides,
        amenityFilters: normalizeAmenities(a.amenities ?? []),
        searchQuery: a.searchQuery ?? '',
        town: a.town ?? null,
        aboutOpen: a.about ?? false,
        collectionId: a.collectionId ?? null,
        eventsOpen: false,
        homeOpen: a.home ?? false,
        view,
        selectedPlaceId: a.selectedPlaceId,
        missingPlaceId: a.missingPlaceId ?? null,
        selectionOrigin: a.origin,
        panelCollapsed: a.selectedPlaceId !== null ? false : s.panelCollapsed,
        // Same sheet rules as user actions: list is full, a restored selection opens a peeking sheet at half.
        sheetState:
          view === 'list'
            ? 'full'
            : a.selectedPlaceId !== null && s.sheetState === 'peek'
              ? 'half'
              : s.sheetState === 'full'
                ? 'half'
                : s.sheetState,
      }
    }),
  setSelectedPlaceId: (id) =>
    set((s) => ({
      selectedPlaceId: id,
      homeOpen: id !== null ? false : s.homeOpen,
      eventsOpen: id !== null ? false : s.eventsOpen,
      droppedPin: id !== null ? null : s.droppedPin,
      selectionOrigin: 'user' as SelectionOrigin,
      missingPlaceId: null,
      // Selecting a place re-opens a collapsed desktop panel so its card is visible.
      panelCollapsed: id !== null ? false : s.panelCollapsed,
      sheetState: id !== null && s.sheetState === 'peek' ? 'half' : s.sheetState,
    })),
  // Changing a theme switch resets that theme's layers to its defaults.
  setActiveThemes: (themes) =>
    set((s) => ({ activeThemes: themes, layerOverrides: reconcileOverrides(s.activeThemes, themes, s.layerOverrides) })),
  setAllThemes: (visible) =>
    set((s) => {
      const next = visible ? THEMES.map((t) => t.id) : []
      return { activeThemes: next, layerOverrides: reconcileOverrides(s.activeThemes, next, s.layerOverrides) }
    }),
  toggleTheme: (id) =>
    set((s) => {
      const next = s.activeThemes.includes(id) ? s.activeThemes.filter((t) => t !== id) : [...s.activeThemes, id]
      return { activeThemes: next, layerOverrides: reconcileOverrides(s.activeThemes, next, s.layerOverrides) }
    }),
  setLayer: (id, on) => set((s) => ({ layerOverrides: normalizeOverrides(s.activeThemes, { ...s.layerOverrides, [id]: on }) })),
  showAllLayers: () => set((s) => ({ layerOverrides: showAllOverrides(s.activeThemes) })),
  switchThemeLayer: (id, on, withData) =>
    set((s) => {
      const next = setThemeLayer(s.activeThemes, s.layerOverrides, id, on, withData)
      return { activeThemes: next.themes, layerOverrides: next.overrides }
    }),
  resetFilters: () => set({ activeThemes: THEMES.map((t) => t.id), layerOverrides: {} }),
  toggleAmenity: (key) =>
    set((s) => ({
      amenityFilters: normalizeAmenities(
        s.amenityFilters.includes(key) ? s.amenityFilters.filter((k) => k !== key) : [...s.amenityFilters, key],
      ),
    })),
  clearAmenities: () => set({ amenityFilters: [] }),
  setSearchQuery: (query) => set({ searchQuery: query }),
  // Like themes, changing the town never clears the selection: the card stays even if the place is filtered out.
  // Choosing a town (not "all towns") also asks the map to fit its places.
  setTown: (town) =>
    set((s) => ({ town, fitRequest: town ? { seq: (s.fitRequest?.seq ?? 0) + 1 } : s.fitRequest })),
  // Switching views keeps the selection: the list highlights it and the map shows its card.
  setView: (view) =>
    set((s) => ({
      view,
      // On mobile the list lives in the sheet, so opening it shows it in full.
      sheetState: view === 'list' ? 'full' : s.sheetState === 'full' ? 'half' : s.sheetState,
    })),
  setSheetState: (sheetState) => set({ sheetState }),
  setPanelCollapsed: (panelCollapsed) => set({ panelCollapsed }),
  togglePanel: () => set((s) => ({ panelCollapsed: !s.panelCollapsed })),
}))
