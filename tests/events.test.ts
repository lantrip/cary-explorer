// Team events: parse, Eastern-time now, upcoming filter, sort order and display text.
import { describe, expect, it } from 'vitest'
import {
  eventsForPlace,
  formatEventWhen,
  isUpcoming,
  parseEvents,
  upcomingEvents,
  type TeamEvent,
} from '../src/features/events/events'
import { easternNow } from '../src/features/featured/featured'

const ev = (over: Partial<TeamEvent> = {}): TeamEvent => ({
  placeId: 'a',
  title: 'Made-up event: x',
  date: '2027-01-09',
  url: 'https://example.com/events/x',
  row: 2,
  ...over,
})

describe('parseEvents', () => {
  it('keeps good entries and optional times', () => {
    const good = { placeId: 'a', title: ' T ', date: '2027-01-09', startTime: '10:00', endTime: '12:00', url: 'https://example.com/e', row: 2 }
    expect(parseEvents({ events: [good, { ...good, startTime: undefined, endTime: undefined, row: 3 }] })).toEqual([
      { ...good, title: 'T' },
      { placeId: 'a', title: 'T', date: '2027-01-09', url: 'https://example.com/e', row: 3 },
    ])
  })
  it('drops malformed entries', () => {
    const good = { placeId: 'a', title: 'T', date: '2027-01-09', url: 'https://example.com/e', row: 2 }
    const out = parseEvents({
      events: [
        null,
        'x',
        { ...good, placeId: '' },
        { ...good, title: ' ' },
        { ...good, date: '2027-02-30' },
        { ...good, date: '01/09/2027' },
        { ...good, startTime: '24:00' },
        { ...good, startTime: '9:00' },
        { ...good, endTime: '11:00' },
        { ...good, url: 'http://example.com/e' },
        { ...good, url: 'not a url' },
        { ...good, row: 'two' },
        good,
      ],
    })
    expect(out).toEqual([good])
  })
  it('gives [] for the wrong shape', () => {
    expect(parseEvents(null)).toEqual([])
    expect(parseEvents({ events: 'x' })).toEqual([])
    expect(parseEvents({})).toEqual([])
  })
})

describe('easternNow', () => {
  it('uses EST in December, across midnight UTC', () => {
    expect(easternNow(new Date('2026-12-15T04:59:00Z'))).toEqual({ date: '2026-12-14', time: '23:59' })
    expect(easternNow(new Date('2026-12-15T05:00:00Z'))).toEqual({ date: '2026-12-15', time: '00:00' })
  })
  it('uses EDT in July, across midnight UTC', () => {
    expect(easternNow(new Date('2026-07-15T03:59:00Z'))).toEqual({ date: '2026-07-14', time: '23:59' })
    expect(easternNow(new Date('2026-07-15T04:00:00Z'))).toEqual({ date: '2026-07-15', time: '00:00' })
  })
})

describe('isUpcoming', () => {
  const now = { date: '2026-12-15', time: '12:00' }
  it('hides yesterday and shows tomorrow', () => {
    expect(isUpcoming(ev({ date: '2026-12-14' }), now)).toBe(false)
    expect(isUpcoming(ev({ date: '2026-12-16' }), now)).toBe(true)
  })
  it('today: ends later shows, ended hides, no end time shows', () => {
    expect(isUpcoming(ev({ date: '2026-12-15', startTime: '10:00', endTime: '12:01' }), now)).toBe(true)
    expect(isUpcoming(ev({ date: '2026-12-15', startTime: '10:00', endTime: '12:00' }), now)).toBe(false)
    expect(isUpcoming(ev({ date: '2026-12-15', startTime: '09:00', endTime: '10:00' }), now)).toBe(false)
    expect(isUpcoming(ev({ date: '2026-12-15', startTime: '09:00' }), now)).toBe(true)
    expect(isUpcoming(ev({ date: '2026-12-15' }), now)).toBe(true)
  })
})

describe('upcomingEvents and eventsForPlace', () => {
  it('sorts by date, then start time (none first), then row, and drops past ones', () => {
    const now = { date: '2026-12-15', time: '12:00' }
    const list = [
      ev({ row: 5, date: '2027-01-02', startTime: '08:00' }),
      ev({ row: 4, date: '2027-01-01', startTime: '09:00' }),
      ev({ row: 3, date: '2027-01-01' }),
      ev({ row: 2, date: '2027-01-01', startTime: '09:00' }),
      ev({ row: 1, date: '2026-12-01' }),
    ]
    expect(upcomingEvents(list, now).map((e) => e.row)).toEqual([3, 2, 4, 5])
  })
  it('filters by place', () => {
    expect(eventsForPlace([ev({ placeId: 'a' }), ev({ placeId: 'b', row: 3 })], 'b').map((e) => e.row)).toEqual([3])
  })
})

describe('formatEventWhen', () => {
  it('date, start and end', () => {
    expect(formatEventWhen(ev({ startTime: '10:00', endTime: '12:00' }))).toBe('Saturday, January 9, 2027 · 10:00 AM – 12:00 PM')
  })
  it('start only', () => {
    expect(formatEventWhen(ev({ startTime: '18:30' }))).toBe('Saturday, January 9, 2027 · 6:30 PM')
  })
  it('date only, with no day shift', () => {
    expect(formatEventWhen(ev())).toBe('Saturday, January 9, 2027')
    expect(formatEventWhen(ev({ date: '2027-01-01' }))).toBe('Friday, January 1, 2027')
  })
  it('handles midnight and noon', () => {
    expect(formatEventWhen(ev({ startTime: '00:05', endTime: '12:00' }))).toBe('Saturday, January 9, 2027 · 12:05 AM – 12:00 PM')
  })
})
