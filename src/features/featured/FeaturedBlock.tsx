// "Featured" block in the start panel: today's featured place, when one is active and in the catalog.
import { PANEL_META, ROW_NAME, SECTION_LABEL } from '../../lib/styles'
import { useAppStore } from '../../store/useAppStore'
import { usePlaces } from '../places/usePlaces'
import { CategoryBadge } from '../themes/CategoryIcon'
import { categoryLabel, getTheme } from '../themes/themes'
import { useFeatured } from './featured'

export function FeaturedBlock() {
  const entry = useFeatured()
  const { places } = usePlaces()
  const setSelectedPlaceId = useAppStore((s) => s.setSelectedPlaceId)
  const setSheetState = useAppStore((s) => s.setSheetState)
  const setView = useAppStore((s) => s.setView)
  const place = entry ? places.find((p) => p.id === entry.placeId) : undefined
  if (!entry || !place) return null
  return (
    <section aria-labelledby="featured-heading" className="mt-4 rounded-card border border-line bg-white desk:mt-0">
      <h2 id="featured-heading" className={`px-4 pt-3 desk:px-3.5 desk:pt-2.5 ${SECTION_LABEL}`}>
        Featured
      </h2>
      <button
        type="button"
        data-place-id={place.id}
        onClick={() => {
          setSelectedPlaceId(place.id)
          setView('map')
          setSheetState('half')
        }}
        className="grid min-h-16 w-full grid-cols-[28px_1fr] items-start gap-3 rounded-card px-4 py-2 text-left hover:bg-ground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-link desk:min-h-[46px] desk:gap-2.5 desk:px-3.5"
      >
        <CategoryBadge category={place.category} color={getTheme(place.theme).color} size="sm" />
        <span className="min-w-0">
          <span className={`block ${ROW_NAME}`}>{place.name}</span>
          <span className={`block text-ink-muted ${PANEL_META}`}>
            {categoryLabel[place.category]} · {place.municipality}
          </span>
          {entry.note ? <span className={`mt-1 block text-ink-soft ${PANEL_META}`}>{entry.note}</span> : null}
        </span>
      </button>
    </section>
  )
}
