import { describe, expect, it } from 'vitest'
import { LAYER_IDS, LAYER_LABEL, LAYER_THEME, THEME_DEFAULTS, THEME_ORDER } from '../src/features/themes/layerSelection'
import { CATEGORY_THEME, THEMES, categoryLabel } from '../src/features/themes/themes'
import { TAXONOMY } from '../src/features/themes/taxonomy'

// These literals pin what the app showed before the tree existed. A change here is a visible change.
describe('taxonomy', () => {
  it('lists themes in order', () => {
    expect(THEME_ORDER).toEqual(['parks-trails', 'history', 'birds-wildlife', 'water', 'art-community'])
    expect(THEMES.map((t) => t.id)).toEqual([...THEME_ORDER])
  })

  it('lists layers in order', () => {
    expect(LAYER_IDS).toEqual([
      'park', 'trail', 'park-outlines', 'proposed-trails', 'history', 'wildlife', 'creek', 'watershed', 'art', 'community', 'fire-station', 'library', 'drop-off', 'town-limits',
    ])
  })

  it('never repeats a layer id', () => {
    expect(new Set(LAYER_IDS).size).toBe(LAYER_IDS.length)
    expect(TAXONOMY.reduce((n, t) => n + t.layers.length, 0)).toBe(LAYER_IDS.length)
  })

  it('maps categories to themes', () => {
    expect(CATEGORY_THEME).toEqual({
      park: 'parks-trails',
      trail: 'parks-trails',
      history: 'history',
      wildlife: 'birds-wildlife',
      creek: 'water',
      watershed: 'water',
      art: 'art-community',
      community: 'art-community',
      'fire-station': 'art-community',
      library: 'art-community',
      'drop-off': 'art-community',
    })
    expect(LAYER_THEME).toEqual({ ...CATEGORY_THEME, 'proposed-trails': 'parks-trails', 'park-outlines': 'parks-trails', 'town-limits': 'art-community' })
  })

  it('keeps the switch labels', () => {
    expect(LAYER_LABEL).toEqual({
      park: 'Parks',
      trail: 'Trails',
      'park-outlines': 'Park outlines',
      'proposed-trails': 'Proposed trails',
      history: 'History',
      wildlife: 'Wildlife',
      creek: 'Creeks',
      watershed: 'Watersheds',
      art: 'Art',
      community: 'Community',
      'fire-station': 'Community services',
      library: 'Libraries',
      'drop-off': 'Drop-off sites',
      'town-limits': 'Cary town limits',
    })
  })

  it('keeps the place labels', () => {
    expect(categoryLabel).toEqual({
      park: 'Park',
      trail: 'Trail',
      history: 'History',
      wildlife: 'Wildlife',
      creek: 'Creek',
      watershed: 'Watershed',
      art: 'Art',
      community: 'Community',
      'fire-station': 'Fire station',
      library: 'Library',
      'drop-off': 'Drop-off site',
    })
  })

  it('keeps the default layers', () => {
    expect(THEME_DEFAULTS).toEqual({
      'parks-trails': ['park', 'trail', 'park-outlines'],
      history: ['history'],
      'birds-wildlife': ['wildlife'],
      water: ['creek', 'watershed'],
      'art-community': ['art', 'community', 'library'],
    })
  })

  it('keeps the theme colours, tints and labels', () => {
    expect(THEMES).toEqual([
      { id: 'parks-trails', label: 'Parks & trails', color: '#2F7A4A', tint: '#E7F1EA' },
      { id: 'history', label: 'History', color: '#A3502E', tint: '#F6E9E3' },
      { id: 'birds-wildlife', label: 'Birds & wildlife', color: '#B0650F', tint: '#F8EEDF' },
      { id: 'water', label: 'Water', color: '#2A6CA6', tint: '#E4EEF6' },
      { id: 'art-community', label: 'Art & community', color: '#85509A', tint: '#F1E8F4' },
    ])
  })
})
