// The one category tree: themes, and under each theme its layers (categories and geometry layers), in display order.
// Everything else (colours, labels, defaults, theme and layer lists) is derived from TAXONOMY. Types only are imported, so no cycles.
import type { CategoryId, ThemeId } from '../../types/place'

export type GeometryLayerId = 'proposed-trails' | 'park-outlines' | 'town-limits'
export type LayerId = CategoryId | GeometryLayerId

interface LayerBase {
  /** Plural switch label. */
  label: string
  /** Whether the layer is on when its theme is on. */
  defaultOn: boolean
}
/** A category layer holds places, so it needs the singular label a place card shows. */
export interface CategoryLayerNode extends LayerBase {
  id: CategoryId
  placeLabel: string
  geometry?: undefined
}
/** A geometry layer draws lines or areas on the map and holds no places. */
export interface GeometryLayerNode extends LayerBase {
  id: GeometryLayerId
  geometry: true
}
export type LayerNode = CategoryLayerNode | GeometryLayerNode

export interface ThemeNode {
  id: ThemeId
  label: string
  color: string
  /** Pale tint of the theme colour, for switches and backgrounds. */
  tint: string
  layers: readonly LayerNode[]
}

export const TAXONOMY = [
  {
    id: 'parks-trails',
    label: 'Parks & trails',
    color: '#2F7A4A',
    tint: '#E7F1EA',
    layers: [
      { id: 'park', label: 'Parks', placeLabel: 'Park', defaultOn: true },
      { id: 'trail', label: 'Trails', placeLabel: 'Trail', defaultOn: true },
      { id: 'park-outlines', label: 'Park outlines', geometry: true, defaultOn: true },
      // Off: these are dashed segments of greenways that are not built yet; they would read as walkable trails.
      { id: 'proposed-trails', label: 'Proposed trails', geometry: true, defaultOn: false },
    ],
  },
  {
    id: 'history',
    label: 'History',
    color: '#A3502E',
    tint: '#F6E9E3',
    layers: [{ id: 'history', label: 'History', placeLabel: 'History', defaultOn: true }],
  },
  {
    id: 'birds-wildlife',
    label: 'Birds & wildlife',
    color: '#B0650F',
    tint: '#F8EEDF',
    layers: [{ id: 'wildlife', label: 'Wildlife', placeLabel: 'Wildlife', defaultOn: true }],
  },
  {
    id: 'water',
    label: 'Water',
    color: '#2A6CA6',
    tint: '#E4EEF6',
    layers: [
      { id: 'creek', label: 'Creeks', placeLabel: 'Creek', defaultOn: true },
      { id: 'watershed', label: 'Watersheds', placeLabel: 'Watershed', defaultOn: true },
    ],
  },
  {
    id: 'art-community',
    label: 'Art & community',
    color: '#85509A',
    tint: '#F1E8F4',
    layers: [
      { id: 'art', label: 'Art', placeLabel: 'Art', defaultOn: true },
      { id: 'community', label: 'Community', placeLabel: 'Community', defaultOn: true },
      // Off: the county has many stations (89 pins would crowd out parks and art in the first view). This is the
      // "Community services" filter; a search for fire stations switches it on.
      { id: 'fire-station', label: 'Community services', placeLabel: 'Fire station', defaultOn: false },
      // On: libraries are places to visit and there are few of them (about two dozen county-wide).
      { id: 'library', label: 'Libraries', placeLabel: 'Library', defaultOn: true },
      // Off: a utility (where to take recycling and hazardous waste), not a place to explore; a search for recycling switches it on.
      // Sits here for now and moves to Civic when #129 lands.
      { id: 'drop-off', label: 'Drop-off sites', placeLabel: 'Drop-off site', defaultOn: false },
      // Off: an outline for context, not a place to visit. Moves to Civic with #129.
      { id: 'town-limits', label: 'Cary town limits', geometry: true, defaultOn: false },
    ],
  },
] as const satisfies readonly ThemeNode[]

// Compile-time check: typecheck fails if a ThemeId or a LayerId (every CategoryId plus the geometry layers) is missing
// from the tree, or if the tree holds an id the types do not know.
type Equal<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false
type Assert<T extends true> = T
export type TaxonomyIsComplete = [
  Assert<Equal<(typeof TAXONOMY)[number]['id'], ThemeId>>,
  Assert<Equal<(typeof TAXONOMY)[number]['layers'][number]['id'], LayerId>>,
]

/** Theme ids in display order. */
export const THEME_IDS: readonly ThemeId[] = TAXONOMY.map((t) => t.id)

/** A layer together with the theme it sits under. */
export type FlatLayer = LayerNode & { theme: ThemeId }

/** Every layer in display order (grouped by theme). */
export const FLAT_LAYERS: readonly FlatLayer[] = TAXONOMY.flatMap((t) => t.layers.map((layer): FlatLayer => ({ ...layer, theme: t.id })))
