import type { SheetRow } from './team-content.mjs'
export const EVENTS_SOURCE_ID: string
export const TITLE_MAX: number
export const URL_MAX: number
export const PER_PLACE_MAX: number
export const AHEAD_MAX_DAYS: number
export const EVENTS_COLUMNS: string[]
export const EVENTS_REQUIRED: string[]
export interface EventProblem {
  row: number
  column: string
  reason: string
}
export interface TeamEvent {
  placeId: string
  title: string
  date: string
  startTime?: string
  endTime?: string
  url: string
  row: number
}
export function validateEventRows(
  rows: SheetRow[],
  opts?: { placeIds?: Set<string>; today?: string },
): { events: TeamEvent[]; problems: EventProblem[]; past: number }
export function validateEventsFile(data: unknown, placeIds: Set<string>): string[]
