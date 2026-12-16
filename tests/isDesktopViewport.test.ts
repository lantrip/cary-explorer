// Tests the pure desktop-vs-phone layout decision: wide and tall is desktop; landscape phones stay on the phone layout.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { DESKTOP_MIN_HEIGHT, DESKTOP_MIN_WIDTH, isDesktopViewport } from '../src/lib/useIsDesktop'

describe('isDesktopViewport', () => {
  it('treats wide and tall windows as desktop', () => {
    expect(isDesktopViewport(1280, 800)).toBe(true)
    expect(isDesktopViewport(768, 500)).toBe(true)
  })
  it('keeps portrait phones and narrow windows on the phone layout', () => {
    expect(isDesktopViewport(375, 812)).toBe(false)
    expect(isDesktopViewport(767, 1024)).toBe(false)
  })
  it('keeps landscape phones on the phone layout', () => {
    expect(isDesktopViewport(812, 375)).toBe(false)
    expect(isDesktopViewport(1024, 499)).toBe(false)
  })
  it('matches the desk: variant defined in index.css', () => {
    const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8')
    expect(css).toContain(`@custom-variant desk (@media (min-width: ${DESKTOP_MIN_WIDTH}px) and (min-height: ${DESKTOP_MIN_HEIGHT}px));`)
  })
})
