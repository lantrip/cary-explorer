// Pure routing rules: `/` is the welcome page, `/map` is the map app. No DOM access, so it is safe to unit test in Node.
import { parseUrlState, shouldShowHome } from './urlState'

export type Route = 'home' | 'map'
export interface ResolvedRoute {
  route: Route
  /** When set, replace the address with this (path + query + hash) without adding a history entry. */
  replaceWith?: string
}

export const HOME_PATH = '/'
export const MAP_PATH = '/map'

export function pathFor(route: Route): string {
  return route === 'map' ? MAP_PATH : HOME_PATH
}

// Requests for files are not page visits; leave them alone.
const FILE_PREFIXES = ['/data/', '/assets/', '/__local/']

/** Decides which page an address shows, and the address to swap in when it is not the tidy form. */
export function resolveRoute(pathname: string, search: string, hash = ''): ResolvedRoute {
  if (FILE_PREFIXES.some((p) => pathname.startsWith(p))) return { route: 'home' }
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname
  if (path === MAP_PATH) {
    return pathname === MAP_PATH ? { route: 'map' } : { route: 'map', replaceWith: MAP_PATH + search + hash }
  }
  if (path === HOME_PATH || path === '') {
    // An old shared link carries its state in the query on `/`: forward it to the map.
    if (shouldShowHome(parseUrlState(search))) return pathname === HOME_PATH ? { route: 'home' } : { route: 'home', replaceWith: HOME_PATH + search + hash }
    return { route: 'map', replaceWith: MAP_PATH + search + hash }
  }
  return { route: 'home', replaceWith: HOME_PATH }
}
