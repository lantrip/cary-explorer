// Text and numbers for the theme list: counts, "31 of 120" and accessible names. Pure, so Node tests can pin the wording.
import type { CategoryId, ThemeId } from '../../types/place'
import { isGeometryLayer, shownLayers, type LayerId, type WithData } from './layerSelection'

type Counts = Partial<Record<CategoryId, number>>

/** Thousands separators; fixed locale so the text does not change with the visitor's settings. */
export function formatCount(n: number): string {
  return n.toLocaleString('en-US')
}

/** "1 place", "23 places", "1,204 places". */
export function placesText(n: number): string {
  return `${formatCount(n)} ${n === 1 ? 'place' : 'places'}`
}

/** Accessible name of a switch: the label, plus the count when there is one ("Libraries, 23 places"). */
export function switchName(label: string, count: number | null): string {
  return count === null ? label : `${label}, ${placesText(count)}`
}

/** Sum of the category counts among these layers; geometry layers hold no places and add nothing. */
export function sumCounts(ids: readonly LayerId[], counts: Counts): number {
  let total = 0
  for (const id of ids) if (!isGeometryLayer(id)) total += counts[id] ?? 0
  return total
}

/** Places a theme shows now (0 while the theme is off) and places it has in all (town and amenity filters applied). */
export function themePlaces(
  theme: ThemeId,
  withData: WithData,
  selection: readonly LayerId[],
  counts: Counts,
): { shown: number; total: number } {
  const layers = shownLayers(theme, withData)
  return { shown: sumCounts(layers.filter((id) => selection.includes(id)), counts), total: sumCounts(layers, counts) }
}

/** A theme with only some of its places on reads "31 of 120"; an off or fully on theme reads just the total. */
export function themeCountText(shown: number, total: number): string {
  return shown > 0 && shown < total ? `${formatCount(shown)} of ${formatCount(total)}` : formatCount(total)
}

/** Accessible name of a theme switch: "Water, 229 places" or "Art & community, 31 of 120 places". */
export function themeSwitchName(label: string, shown: number, total: number): string {
  const partial = shown > 0 && shown < total
  return partial ? `${label}, ${formatCount(shown)} of ${placesText(total)}` : switchName(label, total)
}

export type ThemesState = 'all-on' | 'some' | 'all-off'

/** Whether every theme, some, or none are switched on. */
export function allThemesState(active: readonly ThemeId[], all: readonly ThemeId[]): ThemesState {
  const on = all.filter((id) => active.includes(id)).length
  return on === 0 ? 'all-off' : on === all.length ? 'all-on' : 'some'
}

/** The one control above the theme switches: "Hide all" while any theme is on, "Show all" once all are off. */
export function allThemesAction(state: ThemesState): { label: string; ariaLabel: string; visible: boolean } {
  return state === 'all-off'
    ? { label: 'Show all', ariaLabel: 'Show all themes', visible: true }
    : { label: 'Hide all', ariaLabel: 'Hide all themes', visible: false }
}
