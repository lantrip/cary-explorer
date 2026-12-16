import { describe, expect, it } from 'vitest'
import { pathFor, resolveRoute } from '../src/lib/route'

describe('pathFor', () => {
  it('maps routes to paths', () => {
    expect(pathFor('home')).toBe('/')
    expect(pathFor('map')).toBe('/map')
  })
})

describe('resolveRoute', () => {
  it('shows the welcome page on a plain /', () => {
    expect(resolveRoute('/', '')).toEqual({ route: 'home' })
    expect(resolveRoute('/', '?')).toEqual({ route: 'home' })
  })
  it('treats junk or invalid params on / as no state and leaves them alone', () => {
    expect(resolveRoute('/', '?utm_source=x&fbclid=1')).toEqual({ route: 'home' })
    expect(resolveRoute('/', '?place=NOT%20VALID!')).toEqual({ route: 'home' })
  })
  it('forwards an old link with any app state on / to /map, keeping query and hash', () => {
    for (const search of ['?place=park-1', '?q=trail', '?map=12.00/35.79150/-78.70000', '?layers=-park', '?themes=water', '?themes=none', '?collection=family-walks', '?view=list', '?about=1', '?town=apex', '?amenities=restrooms']) {
      expect(resolveRoute('/', search), search).toEqual({ route: 'map', replaceWith: `/map${search}` })
    }
    expect(resolveRoute('/', '?place=p-1&utm_source=x', '#top')).toEqual({ route: 'map', replaceWith: '/map?place=p-1&utm_source=x#top' })
  })
  it('always shows the map on /map, with or without a query', () => {
    expect(resolveRoute('/map', '')).toEqual({ route: 'map' })
    expect(resolveRoute('/map', '?themes=water')).toEqual({ route: 'map' })
    expect(resolveRoute('/map', '?utm_source=x')).toEqual({ route: 'map' })
  })
  it('tidies a trailing slash on /map and keeps query and hash', () => {
    expect(resolveRoute('/map/', '')).toEqual({ route: 'map', replaceWith: '/map' })
    expect(resolveRoute('/map/', '?q=duck', '#x')).toEqual({ route: 'map', replaceWith: '/map?q=duck#x' })
    expect(resolveRoute('/map//', '')).toEqual({ route: 'map', replaceWith: '/map' })
  })
  it('sends any other path to the welcome page at /', () => {
    expect(resolveRoute('/foo', '')).toEqual({ route: 'home', replaceWith: '/' })
    expect(resolveRoute('/foo/bar', '?place=p-1')).toEqual({ route: 'home', replaceWith: '/' })
    expect(resolveRoute('/mapx', '')).toEqual({ route: 'home', replaceWith: '/' })
    expect(resolveRoute('/map/extra', '')).toEqual({ route: 'home', replaceWith: '/' })
  })
  it('does not touch requests for files', () => {
    for (const p of ['/data/manifest.json', '/assets/index-abc.js', '/__local/x.json']) {
      expect(resolveRoute(p, ''), p).toEqual({ route: 'home' })
    }
  })
})
