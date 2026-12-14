// Text for the nested category chips: counts and accessible names. Pure, so Node tests can pin the wording.
import type { CategoryId } from '../../types/place'
import { isGeometryLayer, type LayerId } from './layerSelection'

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

export function openLevelLabel(themeLabel: string): string {
  return `Choose ${themeLabel} categories`
}

/** Sum of the category counts among these layers; geometry layers hold no places and add nothing. */
export function sumCounts(ids: readonly LayerId[], counts: Partial<Record<CategoryId, number>>): number {
  let total = 0
  for (const id of ids) if (!isGeometryLayer(id)) total += counts[id] ?? 0
  return total
}
