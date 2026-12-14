// Layer selection: which categories and map geometry layers are on. Pure: no React, no store.
// A "layer" is one category (park, trail, ...) or one of two geometry layers. Each theme has a documented default set;
// the user's changes are kept only as overrides on top of it, so the URL and the store hold just the deviation.
import type { CategoryId, Place, ThemeId } from '../../types/place'
import { FLAT_LAYERS, THEME_IDS, type GeometryLayerId, type LayerId } from './taxonomy'

export type { GeometryLayerId, LayerId }
/** Longest `layers=` value read from a URL; longer ones are ignored whole. Room for the categories still to come. */
export const MAX_LAYERS_LENGTH = 1000
/** Explicit on (true) / off (false) choices; a layer with no entry follows its theme default. */
export type LayerOverrides = Partial<Record<LayerId, boolean>>

/** Theme ids in display order. */
export const THEME_ORDER = THEME_IDS

/** Every layer in display order (grouped by theme). */
export const LAYER_IDS: readonly LayerId[] = FLAT_LAYERS.map((l) => l.id)

export const LAYER_LABEL = Object.fromEntries(FLAT_LAYERS.map((l) => [l.id, l.label])) as Record<LayerId, string>

export const LAYER_THEME = Object.fromEntries(FLAT_LAYERS.map((l) => [l.id, l.theme])) as Record<LayerId, ThemeId>

/** Layers on by default per theme; why each default is on or off is noted in the tree (`taxonomy.ts`). */
export const THEME_DEFAULTS = Object.fromEntries(
  THEME_ORDER.map((t): [ThemeId, readonly LayerId[]] => [t, FLAT_LAYERS.filter((l) => l.theme === t && l.defaultOn).map((l) => l.id)]),
) as Record<ThemeId, readonly LayerId[]>

const isLayerId = (value: string): value is LayerId => (LAYER_IDS as readonly string[]).includes(value)

export const isGeometryLayer = (id: LayerId): id is GeometryLayerId => id === 'proposed-trails' || id === 'park-outlines'

export function layersOfTheme(theme: ThemeId): LayerId[] {
  return LAYER_IDS.filter((id) => LAYER_THEME[id] === theme)
}

export function isDefaultOn(id: LayerId): boolean {
  return THEME_DEFAULTS[LAYER_THEME[id]].includes(id)
}

/** The default layers of the given themes, in display order. */
export function defaultLayers(themes: readonly ThemeId[]): LayerId[] {
  return LAYER_IDS.filter((id) => themes.includes(LAYER_THEME[id]) && isDefaultOn(id))
}

/** The layers that are on: defaults plus overrides, for active themes only. */
export function resolveLayers(themes: readonly ThemeId[], overrides: LayerOverrides): LayerId[] {
  return LAYER_IDS.filter((id) => themes.includes(LAYER_THEME[id]) && (overrides[id] ?? isDefaultOn(id)))
}

/** Drops overrides for inactive themes and those that equal the default. Always returns a new, clean object. */
export function normalizeOverrides(themes: readonly ThemeId[], overrides: LayerOverrides): LayerOverrides {
  const out: LayerOverrides = {}
  for (const id of LAYER_IDS) {
    const value = overrides[id]
    if (typeof value === 'boolean' && themes.includes(LAYER_THEME[id]) && value !== isDefaultOn(id)) out[id] = value
  }
  return out
}

/** Picking a theme chip on (or off) resets that theme's layers to the defaults. */
export function resetThemeLayers(overrides: LayerOverrides, theme: ThemeId): LayerOverrides {
  const out: LayerOverrides = { ...overrides }
  for (const id of layersOfTheme(theme)) delete out[id]
  return out
}

/** After the active themes change, keeps overrides only for themes whose state did not change. */
export function reconcileOverrides(
  prevThemes: readonly ThemeId[],
  nextThemes: readonly ThemeId[],
  overrides: LayerOverrides,
): LayerOverrides {
  let out = overrides
  for (const theme of THEME_ORDER) {
    if (prevThemes.includes(theme) !== nextThemes.includes(theme)) out = resetThemeLayers(out, theme)
  }
  return normalizeOverrides(nextThemes, out)
}

/** Overrides that turn on every layer of the active themes ("Show all layers"). */
export function showAllOverrides(themes: readonly ThemeId[]): LayerOverrides {
  const out: LayerOverrides = {}
  for (const id of LAYER_IDS) if (themes.includes(LAYER_THEME[id]) && !isDefaultOn(id)) out[id] = true
  return out
}

/** Active-theme layers that are switched off. */
export function switchedOffLayers(themes: readonly ThemeId[], selection: readonly LayerId[]): LayerId[] {
  return LAYER_IDS.filter((id) => themes.includes(LAYER_THEME[id]) && !selection.includes(id))
}

/** The category layers in a selection (what pins, list rows and search results are filtered by). */
export function selectedCategories(selection: readonly LayerId[]): CategoryId[] {
  return selection.filter((id): id is CategoryId => !isGeometryLayer(id))
}

/** Active-theme categories that are switched off. */
export function hiddenCategories(themes: readonly ThemeId[], selection: readonly LayerId[]): CategoryId[] {
  return switchedOffLayers(themes, selection).filter((id): id is CategoryId => !isGeometryLayer(id))
}

/** Places whose category layer is on. */
export function filterByLayers<T extends Pick<Place, 'category'>>(places: readonly T[], selection: readonly LayerId[]): T[] {
  return places.filter((p) => selection.includes(p.category))
}

/** Whether a trail line or park area is drawn. Existing trails follow their category only. */
export function isGeometryShown(
  kind: 'line' | 'area',
  status: 'existing' | 'proposed',
  selection: readonly LayerId[],
  theme?: ThemeId,
): boolean {
  // Watershed areas follow the Water theme's own category switch (already applied to the places), not park outlines.
  if (kind === 'area') return theme === 'water' || selection.includes('park-outlines')
  return status === 'proposed' ? selection.includes('proposed-trails') : true
}

/** Switched-off category layers that hold at least one of these places (the layers to name when nothing is left to show). */
export function layersHidingPlaces(
  places: readonly Pick<Place, 'category'>[],
  themes: readonly ThemeId[],
  selection: readonly LayerId[],
): LayerId[] {
  const off = hiddenCategories(themes, selection)
  return LAYER_IDS.filter((id) => (off as readonly string[]).includes(id) && places.some((p) => p.category === id))
}

export function layerNames(ids: readonly LayerId[]): string {
  const names = ids.map((id) => LAYER_LABEL[id])
  if (names.length <= 1) return names.join('')
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

/** The sentence for an empty result caused by layer switches; null when no layer is to blame. */
export function emptyLayersText(ids: readonly LayerId[]): string | null {
  if (ids.length === 0) return null
  return `${layerNames(ids)} ${ids.length === 1 ? 'is' : 'are'} switched off.`
}

/** `layers=` value: only the deviation from the defaults. `-id` = off, bare `id` = on. Empty string when nothing deviates. */
export function serializeLayers(themes: readonly ThemeId[], overrides: LayerOverrides): string {
  const clean = normalizeOverrides(themes, overrides)
  return LAYER_IDS.filter((id) => id in clean)
    .map((id) => (clean[id] ? id : `-${id}`))
    .join(',')
}

/** Reads a `layers=` value. Unknown ids are dropped; if an id appears twice the last wins. Never throws. */
export function parseLayers(raw: string): LayerOverrides {
  const out: LayerOverrides = {}
  if (raw.length > MAX_LAYERS_LENGTH) return out
  for (const part of raw.split(',')) {
    const off = part.startsWith('-')
    const id = off ? part.slice(1) : part
    if (isLayerId(id)) out[id] = !off
  }
  return out
}

// --- Nested chips: one theme opens to "All" plus one switch per child. ---

/** Category ids that have at least one place; `null` = catalog not loaded yet (every category counts as having data). */
export type WithData = readonly CategoryId[] | null

export function categoriesWithData(places: readonly Pick<Place, 'category'>[]): CategoryId[] {
  const seen = new Set<string>(places.map((p) => p.category))
  return LAYER_IDS.filter((id): id is CategoryId => !isGeometryLayer(id) && seen.has(id))
}

export function countByCategory(places: readonly Pick<Place, 'category'>[]): Partial<Record<CategoryId, number>> {
  const out: Partial<Record<CategoryId, number>> = {}
  for (const p of places) out[p.category] = (out[p.category] ?? 0) + 1
  return out
}

const hasData = (id: CategoryId, withData: WithData): boolean => withData === null || withData.includes(id)

/** The theme's categories that have data. Geometry layers never count towards "All". */
function dataCategories(theme: ThemeId, withData: WithData): CategoryId[] {
  return layersOfTheme(theme).filter((id): id is CategoryId => !isGeometryLayer(id) && hasData(id, withData))
}

const isOn = (id: LayerId, overrides: LayerOverrides): boolean => overrides[id] ?? isDefaultOn(id)

/** The theme's layers in tree order, without categories that have no data. Empty when no category has data. */
export function shownLayers(theme: ThemeId, withData: WithData): LayerId[] {
  if (dataCategories(theme, withData).length === 0) return []
  return layersOfTheme(theme).filter((id) => isGeometryLayer(id) || hasData(id, withData))
}

/** A theme opens only when there is something to choose between. */
export function canOpenTheme(theme: ThemeId, withData: WithData): boolean {
  return shownLayers(theme, withData).length >= 2
}

/** Looks only at categories with data: 'off' when the theme is inactive or none is on, 'on' when all are on. */
export function themeState(
  theme: ThemeId,
  themes: readonly ThemeId[],
  overrides: LayerOverrides,
  withData: WithData,
): 'on' | 'some' | 'off' {
  if (!themes.includes(theme)) return 'off'
  const cats = dataCategories(theme, withData)
  const on = cats.filter((id) => isOn(id, overrides)).length
  if (on === 0) return 'off'
  return on === cats.length ? 'on' : 'some'
}

interface Selection {
  themes: ThemeId[]
  overrides: LayerOverrides
}

/** One switch inside an open theme. Never leaves an active theme with no category on. */
export function setThemeLayer(
  themes: readonly ThemeId[],
  overrides: LayerOverrides,
  id: LayerId,
  on: boolean,
  withData: WithData,
): Selection {
  const theme = LAYER_THEME[id]
  if (themes.includes(theme)) {
    const next = normalizeOverrides(themes, { ...overrides, [id]: on })
    const cats = dataCategories(theme, withData)
    if (cats.length > 0 && !cats.some((c) => isOn(c, next))) {
      const rest = themes.filter((t) => t !== theme)
      return { themes: rest, overrides: normalizeOverrides(rest, resetThemeLayers(next, theme)) }
    }
    return { themes: [...themes], overrides: next }
  }
  if (!on) return { themes: [...themes], overrides: normalizeOverrides(themes, overrides) }
  const nextThemes = [...themes, theme]
  const base = resetThemeLayers(overrides, theme)
  if (isGeometryLayer(id)) return { themes: nextThemes, overrides: normalizeOverrides(nextThemes, { ...base, [id]: true }) }
  // Only the chosen category on: switching one on from a closed chip shows just that one.
  for (const other of layersOfTheme(theme)) if (!isGeometryLayer(other)) base[other] = other === id
  return { themes: nextThemes, overrides: normalizeOverrides(nextThemes, base) }
}

/** The "All" switch: every category on (geometry switches stay as they are), or the theme off. */
export function setWholeTheme(themes: readonly ThemeId[], overrides: LayerOverrides, theme: ThemeId, on: boolean): Selection {
  if (!on) {
    const rest = themes.filter((t) => t !== theme)
    return { themes: rest, overrides: normalizeOverrides(rest, resetThemeLayers(overrides, theme)) }
  }
  const nextThemes = themes.includes(theme) ? [...themes] : [...themes, theme]
  const next: LayerOverrides = { ...overrides }
  for (const id of layersOfTheme(theme)) if (!isGeometryLayer(id)) next[id] = true
  return { themes: nextThemes, overrides: normalizeOverrides(nextThemes, next) }
}

/** An active theme with a shown layer that differs from its default (drives the "Reset" link). */
export function isThemeChanged(theme: ThemeId, themes: readonly ThemeId[], overrides: LayerOverrides, withData: WithData): boolean {
  if (!themes.includes(theme)) return false
  return shownLayers(theme, withData).some((id) => isOn(id, overrides) !== isDefaultOn(id))
}
