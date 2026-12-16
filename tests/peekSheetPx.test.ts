// Tests the collapsed-sheet height decision and that MobilePanel's CSS breakpoint and heights match the layout constants.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { COMPACT_HEADER_MAX_WIDTH, PEEK_SHEET_COMPACT_PX, PEEK_SHEET_WIDE_PX, peekSheetPx, sheetHeightPx } from '../src/lib/layout'

describe('peekSheetPx', () => {
  it('is tall below 480px and short from 480px up', () => {
    expect(peekSheetPx(320)).toBe(168)
    expect(peekSheetPx(375)).toBe(168)
    expect(peekSheetPx(479)).toBe(168)
    expect(peekSheetPx(480)).toBe(112)
    expect(peekSheetPx(812)).toBe(112)
  })
  it('feeds sheetHeightPx for the peek state only', () => {
    expect(sheetHeightPx('peek', 800, 375)).toBe(168)
    expect(sheetHeightPx('peek', 375, 812)).toBe(112)
    expect(sheetHeightPx('half', 800, 375)).toBe(400)
  })
  it('matches the Tailwind classes in MobilePanel', () => {
    const src = readFileSync(new URL('../src/features/places/MobilePanel.tsx', import.meta.url), 'utf8')
    expect(src).toContain(`h-[calc(${PEEK_SHEET_COMPACT_PX}px+env(safe-area-inset-bottom))]`)
    expect(src).toContain(`min-[${COMPACT_HEADER_MAX_WIDTH}px]:h-[calc(${PEEK_SHEET_WIDE_PX}px+env(safe-area-inset-bottom))]`)
    expect(src).toContain(`min-[${COMPACT_HEADER_MAX_WIDTH}px]:grid-cols-`)
  })
})
