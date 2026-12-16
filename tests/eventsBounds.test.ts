// "Show on map" box around places.
import { describe, expect, it } from 'vitest'
import { placesBounds } from '../src/features/events/eventsBounds'

describe('placesBounds', () => {
  it('returns null for no places', () => expect(placesBounds([])).toBeNull())
  it('boxes one or many places as west, south, east, north', () => {
    expect(placesBounds([{ centroid: [-78.8, 35.7] }])).toEqual([-78.8, 35.7, -78.8, 35.7])
    expect(placesBounds([{ centroid: [-78.8, 35.7] }, { centroid: [-78.7, 35.9] }, { centroid: [-78.9, 35.8] }])).toEqual([-78.9, 35.7, -78.7, 35.9])
  })
})
