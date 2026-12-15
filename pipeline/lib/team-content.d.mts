import type { Position } from './geo.mjs'
export const SOURCE_ID: string
export const DESCRIPTION_MAX: number
export const COLUMNS: string[]
export const REQUIRED_COLUMNS: string[]
export const CATEGORIES: string[]
export const LINE_OR_AREA_CATEGORIES: string[]
export interface SheetRow {
  row: number
  [column: string]: string | number
}
export interface TeamProblem {
  row: number
  column: string
  reason: string
}
export interface TeamPlace {
  id: string
  sheetId: string
  row: number
  name: string
  category: string
  pt: Position
  description: string
  website?: string
  address?: string
  updated?: string
}
export function parseCsv(input: string): string[][]
export const EMAIL: RegExp
export const PHONE: RegExp
export function readSheet(csvText: string, wanted?: string[], required?: string[]): { columns: string[]; rows: SheetRow[] }
export function validateTeamRows(
  rows: SheetRow[],
  opts?: { existingIds?: Set<string>; coverageOf?: (pt: Position) => 'core' | 'nearby' | 'outside' },
): { places: TeamPlace[]; problems: TeamProblem[]; skipped: number }
