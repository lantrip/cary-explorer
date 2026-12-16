// True for the desktop sidebar layout: at least md wide (768px) and tall (500px), so landscape phones keep the bottom sheet.
import { useSyncExternalStore } from 'react'

export const DESKTOP_MIN_WIDTH = 768
export const DESKTOP_MIN_HEIGHT = 500
const QUERY = `(min-width: ${DESKTOP_MIN_WIDTH}px) and (min-height: ${DESKTOP_MIN_HEIGHT}px)`

// Pure form of the media query above, so the breakpoint decision can be tested without a browser.
export function isDesktopViewport(width: number, height: number): boolean {
  return width >= DESKTOP_MIN_WIDTH && height >= DESKTOP_MIN_HEIGHT
}

function subscribe(onChange: () => void) {
  const mql = window.matchMedia(QUERY)
  mql.addEventListener('change', onChange)
  return () => mql.removeEventListener('change', onChange)
}

export function useIsDesktop(): boolean {
  return useSyncExternalStore(subscribe, () => window.matchMedia(QUERY).matches)
}
