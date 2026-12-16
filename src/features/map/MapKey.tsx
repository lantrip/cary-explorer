// Small map key under the zoom buttons: one line, "Event this week", shown only while a place on the map has one.
import { useMemo } from 'react'
import type { Place } from '../../types/place'
import { EVENT_MARK_COLOR } from './pinStyles'

// Zoom buttons are two 44px squares plus a hairline; the key sits just beyond them.
const ZOOM_STACK_PX = 90
const KEY_GAP_PX = 8
const CONTROL_GAP_PX = 12
const MOBILE_ZOOM_LIFT_PX = 28

interface Props {
  isDesktop: boolean
  /** Bottom inset of the phone sheet, in px. */
  bottomInset: number
  /** Places currently drawn as pins. */
  places: readonly Pick<Place, 'id'>[]
  eventPlaceIds: ReadonlySet<string>
}

export function MapKey({ isDesktop, bottomInset, places, eventPlaceIds }: Props) {
  const any = useMemo(() => eventPlaceIds.size > 0 && places.some((p) => eventPlaceIds.has(p.id)), [places, eventPlaceIds])
  if (!any) return null
  const style = isDesktop
    ? { top: 16 + ZOOM_STACK_PX + KEY_GAP_PX }
    : { bottom: bottomInset + CONTROL_GAP_PX + MOBILE_ZOOM_LIFT_PX + ZOOM_STACK_PX + KEY_GAP_PX }
  return (
    <div
      className="pointer-events-none absolute right-4 z-10 flex items-center gap-1.5 rounded-xl border border-line bg-white px-2.5 py-1.5 text-xs font-medium text-ink shadow-md"
      style={style}
    >
      <span
        aria-hidden="true"
        className="inline-block size-3 rounded-full border-2 border-white"
        style={{ backgroundColor: EVENT_MARK_COLOR, boxShadow: `0 0 0 1px ${EVENT_MARK_COLOR}` }}
      />
      Event this week
    </div>
  )
}
