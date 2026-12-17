// Types for markers.mjs.
import type { Position } from './geo.mjs'
export interface Marker {
  id: string
  name: string
  year?: number
  description: string
  pt: Position
}
export const MARKER_FIELDS: string[]
export const MARKERS_URL: string
export const MARKER_DESCRIPTION_MAX: number
export function titleCase(text: unknown): string
export function castYear(v: unknown): number | undefined
export function markerDescription(m: { id: string; year?: number; location?: unknown }): string
export function groupMarkers(features: { properties?: Record<string, unknown> | null; geometry?: { coordinates?: unknown } | null }[]): { markers: Marker[]; skipped: number }
