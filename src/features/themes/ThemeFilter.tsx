// Desktop filter block: town picker and Amenities button on one line, then the "Show on the map" list.
// Phones use PhoneFilters instead. Compact sizes are for a mouse; a touch screen at desktop width gets 44px.
import { useState } from 'react'
import { FOCUS_RING } from '../../lib/styles'
import { useAppStore } from '../../store/useAppStore'
import { AMENITY_PANEL_ID, AmenityFilters } from '../places/AmenityFilters'
import { TownFilter } from '../towns/TownFilter'
import { useTownNote } from '../towns/useTownNote'
import { ThemeList } from './ThemeList'

export function ThemeFilter() {
  const amenitiesActive = useAppStore((s) => s.amenityFilters.length > 0)
  const [amenitiesOpen, setAmenitiesOpen] = useState(false)
  const note = useTownNote()

  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-2">
        <div className="min-w-0 flex-1">
          <TownFilter />
        </div>
        <button
          type="button"
          aria-expanded={amenitiesOpen}
          aria-controls={amenitiesOpen ? AMENITY_PANEL_ID : undefined}
          onClick={() => setAmenitiesOpen((v) => !v)}
          className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-line bg-white px-3 text-[13px] font-medium text-ink hover:bg-ground pointer-coarse:h-11 ${FOCUS_RING}`}
        >
          <svg
            aria-hidden="true"
            focusable="false"
            width={13}
            height={13}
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
          Amenities
          {amenitiesActive && <span className="size-2 rounded-full bg-forest" aria-hidden="true" />}
          {amenitiesActive && <span className="sr-only">(filters on)</span>}
        </button>
      </div>
      {note && <p className="-mt-1 text-xs leading-snug text-ink-muted">{note}</p>}
      {amenitiesOpen && <AmenityFilters />}
      <ThemeList />
    </div>
  )
}
