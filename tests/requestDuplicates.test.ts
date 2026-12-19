// Tests for the "is it one of these?" matching: names are compared without case, accents, punctuation and generic words.
import { describe, expect, it } from 'vitest'
import { findDuplicates, significantWords } from '../src/features/request/duplicates'
import type { Place } from '../src/types/place'

const place = (id: string, name: string, centroid: [number, number] = [-78.78, 35.79], aliases: string[] = []) =>
  ({ id, name, aliases, centroid }) as unknown as Place
const ids = (r: Place[]) => r.map((p) => p.id)

describe('significantWords', () => {
  it('drops case, accents, punctuation and generic words', () => {
    expect(significantWords("The Café-Noir  Park at O'Neil's")).toEqual(['cafe', 'noir', 'o', 'neil', 's'])
    expect(significantWords('THE PARK')).toEqual([])
    expect(significantWords('')).toEqual([])
  })
})

describe('findDuplicates, extra rules', () => {
  it('treats "cary" as a generic word', () => {
    expect(significantWords('Cary')).toEqual([])
    expect(findDuplicates('Cary', null, [place('t', 'Cary Town Hall'), place('u', 'Cary Library')])).toEqual([])
  })
  it('matches when two or more typed words are all in a longer name', () => {
    const arts = place('pw', 'Page-Walker Arts & History Center')
    expect(ids(findDuplicates('Page Walker', null, [arts, place('o', 'Walker Park Cafe')]))).toEqual(['pw'])
    expect(findDuplicates('Walker', null, [arts])).toEqual([])
    expect(findDuplicates('Page Walker Zoo', null, [arts])).toEqual([])
  })
})

describe('findDuplicates', () => {
  const places = [
    place('a', 'Umstead State Park'),
    place('b', 'Crabtree Creek Trail'),
    place('c', 'Café Fake', [-78.78, 35.79]),
    place('d', 'Fake Cafe', [-78.78, 35.9]),
  ]
  it('matches the same name ignoring case, accents and generic words', () => {
    expect(ids(findDuplicates('cafe fake', null, places))).toEqual(['c', 'd'])
    expect(ids(findDuplicates('THE Crabtree Creek', null, places))).toEqual(['b'])
  })
  it('matches when most of the significant words are shared', () => {
    expect(ids(findDuplicates('Umstead Park', null, places))).toEqual(['a'])
    expect(ids(findDuplicates('Umstead State Forest', null, places))).toEqual(['a'])
    expect(findDuplicates('Crabtree Lake', null, places)).toEqual([])
  })
  it('uses aliases', () => {
    expect(ids(findDuplicates('Old Mill', null, [place('x', 'Mill Site', undefined, ['Old Mill'])]))).toEqual(['x'])
  })
  it('returns nothing for an empty name or one made only of generic words', () => {
    expect(findDuplicates('', null, places)).toEqual([])
    expect(findDuplicates('   ', null, places)).toEqual([])
    expect(findDuplicates('The Park', null, places)).toEqual([])
    expect(findDuplicates('Trail of the', null, [place('p', 'Park Trail'), place('q', 'The')])).toEqual([])
  })
  it('keeps only places within 2 km when a point is set, nearest first', () => {
    const set = [place('far', 'Fake Cafe', [-78.7, 35.79]), place('near', 'Fake Cafe', [-78.781, 35.79]), place('mid', 'Fake Cafe', [-78.77, 35.79])]
    expect(ids(findDuplicates('Fake Cafe', [-78.78, 35.79], set))).toEqual(['near', 'mid'])
    expect(ids(findDuplicates('Fake Cafe', null, set))).toHaveLength(3)
  })
  it('shows at most 3, the best match first when there is no point', () => {
    const many = [place('p1', 'Fake Cafe Annex'), ...['p2', 'p3', 'p4', 'p5'].map((id) => place(id, 'Fake Cafe'))]
    const r = findDuplicates('fake cafe', null, many)
    expect(r).toHaveLength(3)
    expect(ids(r)).not.toContain('p1')
  })
})
