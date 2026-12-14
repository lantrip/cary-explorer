// Row of theme chips that show or hide a theme on the map and list; a theme with categories opens to its own level.
// Desktop wraps the row; below md it scrolls sideways in one line at both levels (the mobile sheet).
import { useEffect, useRef, useState } from 'react'
import { CHIP } from '../../lib/styles'
import { useAppStore } from '../../store/useAppStore'
import { AMENITY_PANEL_ID, AmenityFilters } from '../places/AmenityFilters'
import { useCategoryCounts } from '../places/useFilteredPlaces'
import type { ThemeId } from '../../types/place'
import { canOpenTheme } from './layerSelection'
import { ThemeChips } from './ThemeChips'
import { ThemeLevel } from './ThemeLevel'
import { getTheme } from './themes'

export function ThemeFilter() {
  const amenitiesActive = useAppStore((s) => s.amenityFilters.length > 0)
  const { counts, withData } = useCategoryCounts()
  // Which theme is open is view state only: it never goes in the URL.
  const [opened, setOpened] = useState<ThemeId | null>(null)
  const [amenitiesOpen, setAmenitiesOpen] = useState(false)
  const rowRef = useRef<HTMLDivElement>(null)
  // The theme whose arrow gets focus back once the closed level is drawn again.
  const returnTo = useRef<ThemeId | null>(null)
  // Once data has loaded, a theme that has nothing to choose between falls back to the closed level.
  const open = opened !== null && canOpenTheme(opened, withData) ? opened : null

  // Every level change starts the row at its left edge (phones scroll sideways).
  useEffect(() => {
    const row = rowRef.current
    if (!row) return
    row.scrollLeft = 0
    const target = returnTo.current
    returnTo.current = null
    if (open !== null || target === null) return
    const arrow = row.querySelector<HTMLElement>(`[data-theme-arrow="${target}"]`) ?? row.querySelector<HTMLElement>(`[data-theme-label="${target}"]`)
    if (!arrow) return
    arrow.focus({ preventScroll: true })
    // preventScroll keeps the panel still; bring the arrow into view along the row only.
    const overshoot = arrow.getBoundingClientRect().right - row.getBoundingClientRect().right
    if (overshoot > 0) row.scrollLeft += overshoot + 8
  }, [open])

  return (
    <div>
      <div
        ref={rowRef}
        role="group"
        aria-label={open ? 'Filter places' : 'Filter by theme'}
        className="-m-1 flex items-center gap-2 overflow-x-auto p-1 [scrollbar-width:none] md:flex-wrap md:overflow-visible"
      >
        {open ? (
          <ThemeLevel
            key={open}
            theme={getTheme(open)}
            withData={withData}
            counts={counts}
            onBack={() => {
              returnTo.current = open
              setOpened(null)
            }}
          />
        ) : (
          <ThemeChips withData={withData} onOpen={setOpened} />
        )}
        <button
          type="button"
          aria-expanded={amenitiesOpen}
          aria-controls={amenitiesOpen ? AMENITY_PANEL_ID : undefined}
          onClick={() => setAmenitiesOpen((v) => !v)}
          className={CHIP}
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
            className="shrink-0"
          >
            <path d="M4 6h16M7 12h10M10 18h4" />
          </svg>
          Amenities
          {amenitiesActive && <span className="size-2 rounded-full bg-forest" aria-hidden="true" />}
          {amenitiesActive && <span className="sr-only">(filters on)</span>}
        </button>
      </div>
      {amenitiesOpen && <AmenityFilters />}
    </div>
  )
}
