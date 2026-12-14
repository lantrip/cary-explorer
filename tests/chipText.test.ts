// Wording and numbers for the nested category chips (pure functions, no DOM).
import { describe, expect, it } from 'vitest'
import { formatCount, openLevelLabel, placesText, sumCounts, switchName } from '../src/features/themes/chipText'

describe('chip text', () => {
  it('formats counts with thousands separators', () => {
    expect(formatCount(0)).toBe('0')
    expect(formatCount(999)).toBe('999')
    expect(formatCount(1204)).toBe('1,204')
  })

  it('says "1 place" and "n places"', () => {
    expect(placesText(1)).toBe('1 place')
    expect(placesText(0)).toBe('0 places')
    expect(placesText(1204)).toBe('1,204 places')
  })

  it('names a switch with its count, or the bare label when there is none', () => {
    expect(switchName('Libraries', 23)).toBe('Libraries, 23 places')
    expect(switchName('Libraries', 1)).toBe('Libraries, 1 place')
    expect(switchName('Libraries', 0)).toBe('Libraries, 0 places')
    expect(switchName('Park outlines', null)).toBe('Park outlines')
  })

  it('names the arrow with the theme label', () => {
    expect(openLevelLabel('Parks & trails')).toBe('Choose Parks & trails categories')
  })

  it('sums category counts and ignores geometry layers', () => {
    const counts = { park: 10, trail: 5 }
    expect(sumCounts(['park', 'trail', 'park-outlines', 'proposed-trails'], counts)).toBe(15)
    expect(sumCounts(['library'], counts)).toBe(0)
    expect(sumCounts([], counts)).toBe(0)
  })
})
