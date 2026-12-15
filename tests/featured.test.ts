// Featured place by date: parse, the Eastern-time day, and which entry is active.
import { describe, expect, it } from 'vitest'
import { activeFeatured, easternToday, parseFeatured, type FeaturedEntry } from '../src/features/featured/featured'

const e = (placeId: string, start: string, end: string, row: number): FeaturedEntry => ({ placeId, start, end, row })

describe('parseFeatured', () => {
  it('keeps good entries and the note', () => {
    expect(parseFeatured({ entries: [{ placeId: 'a', start: '2026-12-01', end: '2026-12-31', note: ' Hi ', row: 2 }] })).toEqual([
      { placeId: 'a', start: '2026-12-01', end: '2026-12-31', note: 'Hi', row: 2 },
    ])
  })
  it('omits an empty note', () => {
    expect(parseFeatured({ entries: [{ placeId: 'a', start: '2026-12-01', end: '2026-12-01', note: ' ', row: 2 }] })[0]).not.toHaveProperty('note')
  })
  it('drops malformed entries', () => {
    const good = { placeId: 'a', start: '2026-12-01', end: '2026-12-02', row: 2 }
    const out = parseFeatured({
      entries: [
        null,
        'x',
        { ...good, placeId: '' },
        { ...good, start: '12/01/2026' },
        { ...good, end: undefined },
        { ...good, start: '2026-12-03' },
        { ...good, row: 'two' },
        good,
      ],
    })
    expect(out).toEqual([good])
  })
  it('gives [] for anything that is not an artifact', () => {
    expect(parseFeatured(null)).toEqual([])
    expect(parseFeatured({})).toEqual([])
    expect(parseFeatured({ entries: 'no' })).toEqual([])
  })
})

describe('easternToday', () => {
  it('uses the New York date', () => {
    expect(easternToday(new Date('2026-12-16T03:30:00Z'))).toBe('2026-12-15')
    expect(easternToday(new Date('2026-07-01T03:59:00Z'))).toBe('2026-06-30')
    expect(easternToday(new Date('2026-07-01T04:00:00Z'))).toBe('2026-07-01')
  })
})

describe('activeFeatured', () => {
  it('is null with no entries or none covering today', () => {
    expect(activeFeatured([], '2026-12-15')).toBeNull()
    expect(activeFeatured([e('a', '2026-12-16', '2026-12-20', 2), e('b', '2026-12-01', '2026-12-14', 3)], '2026-12-15')).toBeNull()
  })
  it('picks the one covering today', () => {
    expect(activeFeatured([e('a', '2026-12-01', '2026-12-20', 2), e('b', '2027-01-01', '2027-01-09', 3)], '2026-12-15')?.placeId).toBe('a')
  })
  it('newest start wins on overlap', () => {
    expect(activeFeatured([e('a', '2026-12-01', '2026-12-31', 5), e('b', '2026-12-10', '2026-12-31', 2)], '2026-12-15')?.placeId).toBe('b')
  })
  it('same start: higher row wins', () => {
    expect(activeFeatured([e('a', '2026-12-10', '2026-12-31', 2), e('b', '2026-12-10', '2026-12-31', 7)], '2026-12-15')?.placeId).toBe('b')
  })
  it('start and end days are inclusive', () => {
    const list = [e('a', '2026-12-15', '2026-12-20', 2)]
    expect(activeFeatured(list, '2026-12-15')?.placeId).toBe('a')
    expect(activeFeatured(list, '2026-12-20')?.placeId).toBe('a')
    expect(activeFeatured(list, '2026-12-14')).toBeNull()
    expect(activeFeatured(list, '2026-12-21')).toBeNull()
  })
})
