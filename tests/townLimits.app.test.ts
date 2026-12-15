// App side of the Cary town limits outline: layer selection, URL, closing empty themes, parsing, and a missing file.
import { describe, expect, it } from 'vitest'
import Feature from 'ol/Feature'
import {
  LAYER_THEME,
  THEME_DEFAULTS,
  closeEmptyThemes,
  defaultLayers,
  isDefaultOn,
  isGeometryLayer,
  resolveLayers,
  shownLayers,
} from '../src/features/themes/layerSelection'
import { sumCounts } from '../src/features/themes/filterText'
import { parseUrlState, serializeUrlState, type UrlState } from '../src/lib/urlState'
import { LAYER_Z, TOWN_LIMITS_DASH, townLimitsStyle } from '../src/features/map/geometryStyles'
import { createTownLimitsStore, parseTownLimits, sourceDateOf, townLimitsNoteText } from '../src/features/map/townLimits'

const polygon = {
  type: 'Feature',
  properties: {},
  geometry: { type: 'Polygon', coordinates: [[[-78.8, 35.7], [-78.7, 35.7], [-78.7, 35.8], [-78.8, 35.8], [-78.8, 35.7]]] },
}
const tick = () => new Promise((r) => setTimeout(r))

describe('town-limits layer selection', () => {
  it('is a geometry layer under Art & community, off by default', () => {
    expect(isGeometryLayer('town-limits')).toBe(true)
    expect(LAYER_THEME['town-limits']).toBe('art-community')
    expect(isDefaultOn('town-limits')).toBe(false)
    expect(THEME_DEFAULTS['art-community']).not.toContain('town-limits')
    expect(defaultLayers(['art-community'])).not.toContain('town-limits')
  })
  it('turns on with an override and is ignored by counts', () => {
    expect(resolveLayers(['art-community'], { 'town-limits': true })).toContain('town-limits')
    expect(sumCounts(['art', 'town-limits'], { art: 4 })).toBe(4)
  })
  it('is listed with the theme, but never counts as data for it', () => {
    expect(shownLayers('art-community', ['art'])).toEqual(['art', 'town-limits'])
    expect(shownLayers('art-community', [])).toEqual([])
  })
  it('does not stop Art & community closing when every category is off', () => {
    const off = { art: false, community: false, 'fire-station': false, library: false, 'drop-off': false, 'town-limits': true } as const
    expect(closeEmptyThemes(['art-community', 'water'], off).themes).toEqual(['water'])
  })
})

describe('town-limits in the URL', () => {
  const base: UrlState = { place: null, themes: ['art-community'], view: 'map', q: '', town: null, map: null }
  it('round-trips layers=town-limits', () => {
    const url = serializeUrlState({ ...base, layers: { 'town-limits': true } })
    expect(url).toContain('layers=town-limits')
    expect(parseUrlState(url).layers).toEqual({ 'town-limits': true })
  })
})

describe('town limits drawing', () => {
  it('sits under every other layer, and is a slim dashed line with no fill', () => {
    expect(LAYER_Z.townLimits).toBeGreaterThan(LAYER_Z.basemap)
    expect(LAYER_Z.townLimits).toBeLessThan(LAYER_Z.areas)
    expect(townLimitsStyle.getFill()).toBeNull()
    expect(townLimitsStyle.getStroke()?.getLineDash()).toEqual(TOWN_LIMITS_DASH)
    expect(townLimitsStyle.getStroke()?.getWidth()).toBeLessThanOrEqual(2.5)
  })
  it('parses only polygons', () => {
    const line = { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [[-78.8, 35.7], [-78.7, 35.8]] } }
    expect(parseTownLimits({ type: 'FeatureCollection', features: [polygon, line] })).toHaveLength(1)
    expect(() => parseTownLimits({})).toThrow()
  })
})

describe('town limits store', () => {
  it('loads once when asked', async () => {
    let calls = 0
    const store = createTownLimitsStore(async () => {
      calls++
      return parseTownLimits({ features: [polygon] })
    })
    store.ensureLoaded()
    store.ensureLoaded()
    await tick()
    expect(calls).toBe(1)
    expect(store.getSnapshot().status).toBe('ready')
    expect(store.getSnapshot().features[0]).toBeInstanceOf(Feature)
  })
  it('treats a manifest without the layer as fine: no error, no features', async () => {
    const store = createTownLimitsStore(async () => null)
    store.ensureLoaded()
    await tick()
    expect(store.getSnapshot()).toMatchObject({ status: 'missing', features: [] })
  })
  it('stays quiet when the file fails to load', async () => {
    const store = createTownLimitsStore(async () => {
      throw new Error('boom')
    })
    store.ensureLoaded()
    await tick()
    expect(store.getSnapshot().status).toBe('missing')
  })
})

describe('town limits note', () => {
  it('says approximate, not legal, with the source date', () => {
    const text = townLimitsNoteText('2026-12-12')
    expect(text).toMatch(/approximate/i)
    expect(text).toMatch(/not a legal boundary/i)
    expect(text).toContain('December 12, 2026')
  })
  it('leaves the date out when the source is not in the catalog', () => {
    expect(townLimitsNoteText(undefined)).not.toMatch(/updated/)
  })
  it("uses the publisher's change date over the fetch date", () => {
    expect(sourceDateOf({ sourceModified: '2026-12-12T07:00:33+00:00', retrievedAt: '2026-12-15T07:32:21Z' })).toBe('2026-12-12T07:00:33+00:00')
    expect(sourceDateOf({ retrievedAt: '2026-12-15T07:32:21Z' })).toBe('2026-12-15T07:32:21Z')
    expect(sourceDateOf(undefined)).toBeUndefined()
  })
})
