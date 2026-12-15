// Stories on the place card: lenient parse, host, labels, date-only formatting.
import { describe, expect, it } from 'vitest'
import { formatUtcLongDate } from '../src/lib/dates'
import { STORY_TYPE_LABEL, parseStories, storyHost } from '../src/features/stories/stories'

const good = { title: 'Made-up story: a test', type: 'video', date: '2026-12-03', url: 'https://example.com/a', row: 2 }

describe('parseStories', () => {
  it('keeps good entries by place', () => {
    expect(parseStories({ places: { a: [good] } }).get('a')).toEqual([good])
  })
  it('drops malformed and non-https entries', () => {
    const out = parseStories({
      places: {
        a: [
          null,
          'x',
          { ...good, title: ' ' },
          { ...good, type: 'podcast' },
          { ...good, date: '12/03/2026' },
          { ...good, url: 'http://example.com/a' },
          { ...good, url: 'javascript:alert(1)' },
          { ...good, url: 'not a url' },
          { ...good, row: 'two' },
          good,
        ],
        b: [{ ...good, url: 'http://example.com/b' }],
        c: 'nope',
      },
    })
    expect(out.get('a')).toEqual([good])
    expect(out.has('b')).toBe(false)
    expect(out.has('c')).toBe(false)
  })
  it('keeps the file order (newest first)', () => {
    const list = [
      { ...good, date: '2026-12-03', url: 'https://example.com/1', row: 5 },
      { ...good, date: '2026-11-20', url: 'https://example.com/2', row: 3 },
      { ...good, date: '2026-01-02', url: 'https://example.com/3', row: 4 },
    ]
    expect(parseStories({ places: { a: list } }).get('a')?.map((s) => s.row)).toEqual([5, 3, 4])
  })
  it('never throws on junk', () => {
    for (const raw of [null, undefined, 3, [], {}, { places: [] }, { places: null }]) {
      expect(parseStories(raw).size).toBe(0)
    }
  })
})

describe('storyHost', () => {
  it('drops www and keeps other subdomains', () => {
    expect(storyHost('https://www.youtube.com/watch?v=FAKE1')).toBe('youtube.com')
    expect(storyHost('https://news.example.com/x')).toBe('news.example.com')
  })
  it('gives an empty string for a bad link', () => {
    expect(storyHost('nope')).toBe('')
  })
})

describe('STORY_TYPE_LABEL', () => {
  it('has a plain label per type', () => {
    expect(STORY_TYPE_LABEL).toEqual({ video: 'Video', broadcast: 'Broadcast', article: 'Article' })
  })
})

describe('story date formatting', () => {
  it('does not shift a date-only string by a day', () => {
    expect(formatUtcLongDate('2026-12-03')).toBe('December 3, 2026')
    expect(formatUtcLongDate('2026-01-01')).toBe('January 1, 2026')
    expect(formatUtcLongDate('2026-12-31')).toBe('December 31, 2026')
  })
  it('holds in a western time zone', () => {
    const was = process.env.TZ
    process.env.TZ = 'Pacific/Honolulu'
    try {
      expect(formatUtcLongDate('2026-12-03')).toBe('December 3, 2026')
    } finally {
      if (was === undefined) delete process.env.TZ
      else process.env.TZ = was
    }
  })
})
