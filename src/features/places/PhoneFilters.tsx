// Phone filters: one line under the search box with the town picker and a Filters button. The button opens a card
// over the map with the theme list and Amenities. The card stays above the bottom sheet's peek height, except on a short sideways phone where it overlays the sheet.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { COMPACT_HEADER_MAX_WIDTH, PHONE_BAR_BOTTOM_PX, SHORT_VIEWPORT_MAX_HEIGHT, filtersCardBottomReservePx, filtersCardOverlaysSheet } from '../../lib/layout'
import { FOCUS_RING } from '../../lib/styles'
import { useAppStore } from '../../store/useAppStore'
import { ThemeList } from '../themes/ThemeList'
import { useFilterChanged } from '../themes/useFilterChanged'
import { TownFilter } from '../towns/TownFilter'
import { AmenityFilters } from './AmenityFilters'

const CARD_ID = 'phone-filters'
const SHADOW = 'shadow-[0_2px_8px_rgba(31,42,36,0.12)]'
// Card top = line bottom + 8px gap; card bottom stays clear of the bottom (the peeking sheet unless overlaying it, and the home-bar inset).
const cardMaxHeight = (reservePx: number) => `calc(100dvh - ${PHONE_BAR_BOTTOM_PX + 8}px - ${reservePx}px - env(safe-area-inset-bottom))`

const QUERIES = [`(min-width: ${COMPACT_HEADER_MAX_WIDTH}px)`, `(max-height: ${SHORT_VIEWPORT_MAX_HEIGHT}px)`]
function subscribeViewport(onChange: () => void) {
  const mqls = QUERIES.map((q) => window.matchMedia(q))
  mqls.forEach((m) => m.addEventListener('change', onChange))
  return () => mqls.forEach((m) => m.removeEventListener('change', onChange))
}
// Space under the card for the current window, kept live across rotation.
function useReservePx(): number {
  return useSyncExternalStore(subscribeViewport, () => filtersCardBottomReservePx(window.innerHeight, window.innerWidth))
}

export function PhoneFilters({ onOverlayChange }: { onOverlayChange?: (overlay: boolean) => void }) {
  const reservePx = useReservePx()
  const [open, setOpen] = useState(false)
  const sheetState = useAppStore((s) => s.sheetState)
  const setSheetState = useAppStore((s) => s.setSheetState)
  const changed = useFilterChanged()
  const amenitiesOn = useAppStore((s) => s.amenityFilters.length > 0)
  const dot = changed || amenitiesOn
  const buttonRef = useRef<HTMLButtonElement>(null)
  const cardRef = useRef<HTMLDivElement>(null)

  // On a short (sideways) phone the open card overlays the sheet; the top bar then rises above it.
  const overlay = open && filtersCardOverlaysSheet(window.innerHeight)
  useEffect(() => {
    onOverlayChange?.(overlay)
    return () => onOverlayChange?.(false)
  }, [overlay, onOverlayChange])

  // The card sits over the map above the peeking sheet; when the sheet grows it would run underneath, so it closes.
  if (open && sheetState !== 'peek') setOpen(false)

  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target
      if (!(target instanceof Node)) return
      if (!buttonRef.current?.contains(target) && !cardRef.current?.contains(target)) setOpen(false)
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      // In the search box Escape keeps its own job (close results, then clear).
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      setOpen(false)
      buttonRef.current?.focus()
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  return (
    <div className="relative">
      <div className="flex gap-2">
        <div className={`min-w-0 flex-1 rounded-control bg-white ${SHADOW}`}>
          <TownFilter compact />
        </div>
        <button
          ref={buttonRef}
          type="button"
          aria-expanded={open}
          aria-controls={open ? CARD_ID : undefined}
          onClick={() => {
            // The sheet at half height would cover the card, so it drops to its peek height first.
            if (!open && sheetState === 'half') setSheetState('peek')
            setOpen((v) => !v)
          }}
          className={`inline-flex h-11 shrink-0 items-center gap-2 rounded-control border border-line bg-white px-3 text-sm font-medium text-ink ${SHADOW} ${FOCUS_RING}`}
        >
          <svg
            aria-hidden="true"
            focusable="false"
            width={16}
            height={16}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="shrink-0 text-ink-muted"
          >
            <path d="M4 6h16M7 12h10M10 18h4" />
          </svg>
          Filters
          {dot && <span aria-hidden="true" className="size-2 rounded-full bg-forest" />}
          {dot && <span className="sr-only">(changed)</span>}
        </button>
      </div>
      {open && (
        <div
          ref={cardRef}
          id={CARD_ID}
          role="group"
          aria-label="Filters"
          style={{ maxHeight: cardMaxHeight(reservePx) }}
          className="absolute inset-x-0 top-full mt-2 overflow-y-auto overscroll-contain rounded-card border border-line bg-white p-3 text-ink shadow-[0_8px_24px_rgba(28,36,32,0.18)]"
        >
          <ThemeList />
          <div className="mt-3 border-t border-line pt-2">
            <h2 className="flex h-11 items-center text-sm font-medium text-ink-muted">Amenities</h2>
            <AmenityFilters inline />
          </div>
        </div>
      )}
    </div>
  )
}
