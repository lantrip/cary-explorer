import type { SheetRow } from './team-content.mjs'
export const STORIES_SOURCE_ID: string
export const TITLE_MAX: number
export const URL_MAX: number
export const PER_PLACE_MAX: number
export const STORY_TYPES: string[]
export const STORIES_COLUMNS: string[]
export const STORIES_REQUIRED: string[]
export function isSafeLink(value: unknown): boolean
export interface StoryProblem {
  row: number
  column: string
  reason: string
}
export interface Story {
  title: string
  type: string
  date: string
  url: string
  row: number
}
export function validateStoryRows(
  rows: SheetRow[],
  opts?: { placeIds?: Set<string>; today?: string },
): { stories: Record<string, Story[]>; problems: StoryProblem[] }
export function validateStoriesFile(data: unknown, placeIds: Set<string>): string[]
