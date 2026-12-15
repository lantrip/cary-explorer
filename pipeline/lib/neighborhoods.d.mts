export interface NeighborhoodRecord {
  id: string
  name: string
  bbox: [number, number, number, number]
  point: [number, number]
}
export interface NeighborhoodsFile {
  sourceId: string
  neighborhoods: NeighborhoodRecord[]
}
export const NEIGHBORHOOD_SOURCE_ID: string
export function collapseSpaces(s: unknown): string
export function moveTrailingThe(name: string): string
export function stripTails(name: string): string
export function titleCaseIfShouting(name: string): string
export function isPlaceholder(name: string): boolean
export function isParcelName(name: string): boolean
export function stripTownCode(name: string): string
export function cleanName(raw: unknown): string | null
export function slugOf(name: string): string
export function buildNeighborhoods(features: { properties?: { areaname?: string | null; type?: string | null } | null; geometry?: unknown }[]): NeighborhoodsFile
export function validateNeighborhoods(data: unknown, bounds: { lonMin: number; lonMax: number; latMin: number; latMax: number }): string[]
