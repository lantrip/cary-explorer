// App side of the waste drop-off category: theme, default, search words, icon and card fields.
import { describe, expect, it } from 'vitest'
import { parseIntent, type IntentContext } from '../src/features/search/intent'
import { selectCardFields, showsParkVisitFields } from '../src/features/places/placeDetails'
import { CATEGORY_ICON } from '../src/features/themes/icons'
import { LAYER_LABEL, LAYER_THEME, defaultLayers, isDefaultOn } from '../src/features/themes/layerSelection'
import { THEME_DEFAULTS } from '../src/features/themes/layerSelection'
import { CATEGORY_THEME, categoryLabel } from '../src/features/themes/themes'
import { TOWNS } from '../src/features/towns/coverage'
import type { VisitField } from '../src/types/data-model'
import type { CategoryId, Place } from '../src/types/place'

const ctx: IntentContext = {
  towns: TOWNS,
  categories: Object.keys(CATEGORY_THEME) as CategoryId[],
  places: [] as Place[],
}

describe('drop-off category', () => {
  it('sits under Art & community, off by default', () => {
    expect(CATEGORY_THEME['drop-off']).toBe('art-community')
    expect(LAYER_THEME['drop-off']).toBe('art-community')
    expect(LAYER_LABEL['drop-off']).toBe('Drop-off sites')
    expect(categoryLabel['drop-off']).toBe('Drop-off site')
    expect(isDefaultOn('drop-off')).toBe(false)
    expect(THEME_DEFAULTS['art-community']).not.toContain('drop-off')
    expect(defaultLayers(['art-community'])).not.toContain('drop-off')
  })

  it('has an icon path', () => {
    expect(CATEGORY_ICON['drop-off']).toMatch(/^M/)
  })

  it('resolves the search words', () => {
    for (const q of ['drop-off', 'drop off', 'drop-off sites', 'drop off site', 'recycling', 'recycling centers', 'convenience center', 'landfills', 'dump']) {
      expect(parseIntent(q, ctx), q).toEqual({ kind: 'category', categoryIds: ['drop-off'] })
    }
  })

  it('reads "<word> in <town>"', () => {
    for (const q of ['recycling in Apex', 'drop-off sites in Cary']) {
      const intent = parseIntent(q, ctx)
      expect(intent?.kind, q).toBe('category-in-town')
      if (intent?.kind === 'category-in-town') expect(intent.categoryIds).toEqual(['drop-off'])
    }
  })

  it('card shows address and hours only', () => {
    expect(showsParkVisitFields('drop-off')).toBe(false)
    const f = (key: string): VisitField => ({ key, value: 'x', status: 'known', sourceId: 's', date: '2026-12-15' }) as unknown as VisitField
    const out = selectCardFields('drop-off', [f('address'), f('hours'), f('parking'), f('restrooms')])
    expect(out.known.map((x) => x.key)).toEqual(['address', 'hours'])
  })
})
