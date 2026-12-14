// Catalogue of the five themes that places are grouped under, each with its map/UI colour.
import type { CategoryId, ThemeId } from '../../types/place'
import { FLAT_LAYERS, TAXONOMY, type CategoryLayerNode } from './taxonomy'

export interface Theme {
  id: ThemeId
  label: string
  color: string
  /** Pale tint of the theme colour, for switches and backgrounds. */
  tint: string
}

export const THEMES: readonly Theme[] = TAXONOMY.map(({ id, label, color, tint }) => ({ id, label, color, tint }))

export function getTheme(id: ThemeId): Theme {
  return THEMES.find((t) => t.id === id) ?? THEMES[0]
}

const categoryLayers = FLAT_LAYERS.filter((l): l is CategoryLayerNode & { theme: ThemeId } => !l.geometry)

export const CATEGORY_THEME = Object.fromEntries(categoryLayers.map((l) => [l.id, l.theme])) as Record<CategoryId, ThemeId>

export const categoryLabel = Object.fromEntries(categoryLayers.map((l) => [l.id, l.placeLabel])) as Record<CategoryId, string>
