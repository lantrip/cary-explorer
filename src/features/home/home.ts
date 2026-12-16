// Pure helpers for the welcome page: theme blurbs, place counts per theme, towns covered, the icon for a theme. No React.
import type { CategoryId, Place, ThemeId } from '../../types/place'
import { TOWNS } from '../towns/coverage'
import { FLAT_LAYERS, THEME_IDS } from '../themes/taxonomy'

/** One plain line per theme. A theme without an entry shows no line. */
export const THEME_BLURBS: Readonly<Partial<Record<ThemeId, string>>> = {
  'parks-trails': 'Parks, greenways and trails for a walk, a ride or a picnic.',
  history: 'Old buildings, markers and sites that tell how the area grew.',
  'birds-wildlife': 'Places known for birds and other wildlife.',
  water: 'Creeks and the watersheds they drain.',
  'art-community': 'Public art, libraries and gathering places.',
}

export function themeBlurb(id: ThemeId): string | null {
  return THEME_BLURBS[id] ?? null
}

/** Places per theme; every theme is present, with 0 when it has none. */
export function placesPerTheme(places: readonly Pick<Place, 'theme'>[]): Record<ThemeId, number> {
  const out = Object.fromEntries(THEME_IDS.map((id) => [id, 0])) as Record<ThemeId, number>
  for (const p of places) if (p.theme in out) out[p.theme] += 1
  return out
}

/** Towns and cities with at least one place. The county-wide "unincorporated" area is not a town, so it is not counted. */
export function townsWithPlaces(places: readonly Pick<Place, 'municipality'>[]): number {
  const have = new Set(places.map((p) => p.municipality))
  return TOWNS.filter((t) => t.slug !== 'unincorporated-wake' && have.has(t.label)).length
}

/** The first place category of a theme: its icon on the welcome page. */
export function themeIconCategory(id: ThemeId): CategoryId {
  const layer = FLAT_LAYERS.find((l) => l.theme === id && !l.geometry)
  return (layer?.id ?? 'park') as CategoryId
}
