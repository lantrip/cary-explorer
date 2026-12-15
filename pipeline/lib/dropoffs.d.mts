import type { Position } from './geo.mjs'
export interface DropoffSite {
  name: string
  address?: string
  hours?: string
  description: string
  pt: Position
}
export function dropoffDescription(p?: Record<string, unknown>): string
export function isBusinessesOnly(opento: unknown): boolean
export function groupDropoffs(features: { properties?: Record<string, unknown> | null; geometry?: { coordinates?: unknown } | null }[]): { sites: DropoffSite[]; skipped: number }
