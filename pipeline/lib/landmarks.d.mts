// Types for landmarks.mjs.
import type { Position } from './geo.mjs'
export interface Landmark {
  id: string
  name: string
  address?: string
  description: string
  url: string
  pt: Position
}
export const LANDMARK_FIELDS: string[]
export const LANDMARKS_URL: string
export const LANDMARK_DESCRIPTION_MAX: number
export function landmarkName(v: unknown): string
export function landmarkUrl(v: unknown): string
export function landmarkDescription(m: { designated?: unknown; built?: unknown }): string
export function groupLandmarks(features: { properties?: Record<string, unknown> | null; geometry?: { coordinates?: unknown } | null }[]): { landmarks: Landmark[]; skipped: number }
export const DUPLICATE_RADIUS_M: number
export function significantTokens(name: unknown): Set<string>
export function duplicatesExisting(landmark: { name: string; pt: Position }, places: { name: string; centroid: Position }[]): boolean
