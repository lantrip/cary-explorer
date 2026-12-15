import type { SheetRow } from './team-content.mjs'
export const FEATURED_SOURCE_ID: string
export const NOTE_MAX: number
export const SPAN_MAX_DAYS: number
export const FEATURED_COLUMNS: string[]
export const FEATURED_REQUIRED: string[]
export interface FeaturedProblem {
  row: number
  column: string
  reason: string
}
export interface FeaturedEntry {
  placeId: string
  start: string
  end: string
  note?: string
  row: number
}
export function easternDate(now?: Date): string
export function validateFeaturedRows(
  rows: SheetRow[],
  opts?: { placeIds?: Set<string>; today?: string },
): { entries: FeaturedEntry[]; problems: FeaturedProblem[]; expired: number }
export function validateFeaturedFile(data: unknown, placeIds: Set<string>): string[]
