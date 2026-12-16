// "Near me" toggle and its status message for the list header. Location is requested only when pressed.
import { COMPACT_CONTROL, PANEL_META } from '../../lib/styles'
import { WatershedLine } from '../watersheds/WatershedLine'
import { NEAR_ME_UNAVAILABLE_TEXT, useLocationStore } from './locationStore'

export function NearMeBar() {
  const status = useLocationStore((s) => s.status)
  const request = useLocationStore((s) => s.request)
  const stop = useLocationStore((s) => s.stop)
  const coords = useLocationStore((s) => s.coords)
  const on = status === 'on'
  const requesting = status === 'requesting'
  const failed = status === 'denied' || status === 'unavailable' || status === 'error'

  return (
    <div className="space-y-2 border-b border-line px-6 py-3 desk:px-0 desk:pt-0 desk:pb-2.5">
      <button
        type="button"
        aria-pressed={on}
        onClick={() => (on || requesting ? stop() : request())}
        className={`inline-flex ${COMPACT_CONTROL} items-center gap-2 rounded-control border border-forest px-4 text-sm font-semibold text-forest desk:rounded-lg desk:px-2.5 desk:text-[13px] hover:bg-forest-tint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-link ${
          on ? 'bg-forest-tint' : 'bg-white'
        }`}
      >
        <svg
          aria-hidden="true"
          focusable="false"
          viewBox="0 0 24 24"
          width={16}
          height={16}
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="shrink-0 desk:h-3.5 desk:w-3.5"
        >
          <circle cx="12" cy="12" r="3" />
          <circle cx="12" cy="12" r="8" />
          <path d="M12 2v2M12 20v2M2 12h2M20 12h2" />
        </svg>
        Near me
      </button>
      <div role="status" className={`${PANEL_META} text-ink-muted`}>
        {requesting
          ? 'Finding your location…'
          : failed
            ? NEAR_ME_UNAVAILABLE_TEXT
            : on
              ? 'Sorted by straight-line distance from you.'
              : null}
      </div>
      {on && <WatershedLine point={coords} />}
    </div>
  )
}
