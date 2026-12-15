export interface Source {
  id: string
  publisher: string
  title: string
  type: 'ods' | 'arcgis' | 'arcgis-hub' | 'sheet-csv'
  url: string
  licence: string
  licenceStatus: 'open' | 'restricted' | 'unclear'
  attribution: string
  cadence: 'weekly' | 'monthly'
  fields: string[]
  where?: string
  bboxOnly?: boolean
  hubItemId?: string
  hubLayer?: number
  dir: string
  enabled: boolean
}
export interface RunResult { id: string; ok: boolean; recordCount: number | null; expectedCount: number | null; error: string | null; skipped?: boolean }
export const SHEET_ENV: Record<string, string>
export function validateRegistry(sources: unknown): string[]
export function applyAllowlist(feature: any, fields: string[], options?: { bboxOnly?: boolean }): any
export function bboxPolygon(geometry: any): any
export function sortById<T extends { id?: unknown }>(items: T[]): T[]
export function snapshotSource(source: Source, opts: { fetch?: typeof fetch; outRoot: string; now?: () => Date; env?: Record<string, string | undefined> }): Promise<Record<string, unknown> & { recordCount: number; expectedCount: number }>
export function runSnapshots(opts: {
  sources: Source[]
  only?: string
  fetch?: typeof fetch
  outRoot: string
  lastRunPath?: string
  now?: () => Date
  log?: (m: string) => void
  env?: Record<string, string | undefined>
}): Promise<{ ok: boolean; results: RunResult[] }>
export function loadRegistry(path: string): Promise<Source[]>
