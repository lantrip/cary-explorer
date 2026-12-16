// Pure: the lon/lat box around some places, for "Show on map" in the events list.
import type { Place } from '../../types/place'

/** [west, south, east, north] around the places' centres, or null when there are none. */
export function placesBounds(places: readonly Pick<Place, 'centroid'>[]): [number, number, number, number] | null {
  if (!places.length) return null
  let w = Infinity
  let s = Infinity
  let e = -Infinity
  let n = -Infinity
  for (const { centroid } of places) {
    const [lon, lat] = centroid
    if (lon < w) w = lon
    if (lon > e) e = lon
    if (lat < s) s = lat
    if (lat > n) n = lat
  }
  return [w, s, e, n]
}
