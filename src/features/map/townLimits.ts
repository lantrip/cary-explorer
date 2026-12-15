// The Cary town limits outline: one polygon from the optional `town-limits` layer file, loaded only when the layer is on.
import { useEffect, useSyncExternalStore } from 'react'
import Feature from 'ol/Feature'
import { fetchBoundedJson } from '../../lib/boundedJson'
import { isRecord } from '../../lib/guards'
import { formatUtcLongDate } from '../../lib/dates'
import { getRelease } from '../places/release'
import { buildGeometry } from './layers'

export const TOWN_LIMITS_LAYER = 'town-limits'
export const TOWN_LIMITS_SOURCE_ID = 'cary-town-limits'
const MAX_BYTES = 1024 * 1024

export interface TownLimitsState {
  status: 'idle' | 'loading' | 'ready' | 'missing'
  /** The outline (EPSG:3857), or empty when the release has no such file or it could not be read. */
  features: Feature[]
}

const NONE: Feature[] = []

/** The polygon features of a FeatureCollection; anything else is dropped. Throws when it is not a FeatureCollection. */
export function parseTownLimits(raw: unknown): Feature[] {
  if (!isRecord(raw) || !Array.isArray(raw.features)) throw new Error('Town limits layer is not a GeoJSON FeatureCollection.')
  const out: Feature[] = []
  for (const item of raw.features) {
    if (!isRecord(item)) continue
    const built = buildGeometry(item.geometry)
    if (built?.kind === 'area') out.push(new Feature(built.geometry))
  }
  return out
}

export type TownLimitsLoader = (signal: AbortSignal) => Promise<Feature[] | null>

/** Null when the manifest does not list the layer (older releases): the app then behaves as before. */
export async function loadTownLimits(signal: AbortSignal): Promise<Feature[] | null> {
  const release = await getRelease()
  const url = release.layerUrls[TOWN_LIMITS_LAYER]
  if (!url) return null
  const raw = await fetchBoundedJson(url, {
    signal,
    maxBytes: MAX_BYTES,
    label: 'The town limits layer',
    budgetMessage: 'The town limits layer exceeds the download budget.',
  })
  return parseTownLimits(raw)
}

export function createTownLimitsStore(load: TownLimitsLoader = loadTownLimits) {
  let state: TownLimitsState = { status: 'idle', features: NONE }
  const listeners = new Set<() => void>()
  const set = (next: TownLimitsState) => {
    state = next
    listeners.forEach((l) => l())
  }
  return {
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    getSnapshot: () => state,
    /** Loads once. A missing or broken file leaves the layer empty and quiet: it is optional context. */
    ensureLoaded() {
      if (state.status !== 'idle') return
      set({ status: 'loading', features: NONE })
      load(new AbortController().signal).then(
        (features) =>
          set(features && features.length > 0 ? { status: 'ready', features } : { status: 'missing', features: NONE }),
        () => set({ status: 'missing', features: NONE }),
      )
    },
  }
}

export const townLimitsStore = createTownLimitsStore()

/** The outline state; starts the load only when `enabled`. */
export function useTownLimits(enabled: boolean): TownLimitsState {
  const snapshot = useSyncExternalStore(townLimitsStore.subscribe, townLimitsStore.getSnapshot)
  useEffect(() => {
    if (enabled) townLimitsStore.ensureLoaded()
  }, [enabled])
  return snapshot
}

/** The map note for the outline; the date comes from the catalog source and is left out when it is missing or not a date. */
export function townLimitsNoteText(sourceDate?: string): string {
  const base = 'Approximate outline of the Town of Cary, not a legal boundary.'
  const date = sourceDate && Number.isFinite(Date.parse(sourceDate)) ? formatUtcLongDate(sourceDate) : ''
  return date ? `${base} Town data updated ${date}.` : base
}

/** The publisher's own change date when known, else when we fetched it (decision 32 shows the source's date). */
export const sourceDateOf = (s?: { sourceModified?: string; retrievedAt?: string }) => s?.sourceModified ?? s?.retrievedAt
