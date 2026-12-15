export interface Release {
  manifest: {
    version: string
    generatedFrom: string | null
    artifacts: { catalog: string; relationships: string; layers: Record<string, string>; places: string; collections?: string; neighborhoods?: string; featured?: string; stories?: string; events?: string }
    sources: unknown[]
  }
  catalogPath: string
  relationshipsPath: string
  layerPaths: Record<string, string>
  placesDir: string
  collectionsPath?: string
  neighborhoodsPath?: string
  featuredPath?: string
  storiesPath?: string
  eventsPath?: string
}
export function readRelease(dataDir: string): Release
export function artifactPath(dataDir: string, rel: string): string
