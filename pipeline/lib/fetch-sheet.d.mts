import type { SheetRow } from './team-content.mjs'
export const MAX_CSV_BYTES: number
export function isSheetUrl(value: unknown): boolean
export function fetchSheetCsv(url: string, opts?: { fetch?: typeof fetch }): Promise<string>
export function fetchSheet(
  source: { fields: string[] },
  opts: { url: string; fetch?: typeof fetch },
): Promise<{ columns: string[]; rows: SheetRow[]; drafts: number }>
