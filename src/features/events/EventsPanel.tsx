// Start-panel "Upcoming events" entry and the list it opens: next 50 events grouped by day, each with a link and its place.
import { useMemo } from 'react'
import { PANEL_META, PANEL_TITLE, SECTION_LABEL, TEXT_LINK, ACTION_BUTTON } from '../../lib/styles'
import { useAppStore } from '../../store/useAppStore'
import { usePlaces } from '../places/usePlaces'
import { storyHost } from '../stories/stories'
import { easternNow, formatEventDate, formatEventTimes, placesWithEventsThisWeek, useUpcomingEvents, type TeamEvent } from './events'
import { placesBounds } from './eventsBounds'

const MAX_LISTED = 50

/** "Upcoming events · N" entry, styled like the Collections entry. Renders nothing when there are none. */
export function EventsEntry() {
  const upcoming = useUpcomingEvents()
  const setEventsOpen = useAppStore((s) => s.setEventsOpen)
  if (!upcoming.length) return null
  return (
    <section aria-labelledby="events-heading" className="mt-4 rounded-card border border-line bg-white p-4 desk:mt-0 desk:px-3.5 desk:py-3">
      <h2 id="events-heading" className={`text-lg ${PANEL_TITLE}`}>
        Upcoming events
      </h2>
      <button
        type="button"
        onClick={() => setEventsOpen(true)}
        className="mt-2 w-full rounded-control border border-line px-3 py-2 text-left hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-link desk:min-h-11 desk:rounded-none desk:border-x-0 desk:border-b-0 desk:px-0 desk:py-2"
      >
        <span className="block text-[15px] font-semibold text-ink desk:text-[13px] desk:font-medium desk:leading-[18px]">
          Upcoming events · {upcoming.length}
        </span>
        <span className={`block text-ink-muted ${PANEL_META}`}>From the Cary Explorer team</span>
      </button>
    </section>
  )
}

/** The open events list, grouped by day. */
export function EventsView() {
  const upcoming = useUpcomingEvents()
  const setEventsOpen = useAppStore((s) => s.setEventsOpen)
  const setSelectedPlaceId = useAppStore((s) => s.setSelectedPlaceId)
  const setSheetState = useAppStore((s) => s.setSheetState)
  const setView = useAppStore((s) => s.setView)
  const requestBounds = useAppStore((s) => s.requestBounds)
  const { places } = usePlaces()
  const groups = useMemo(() => {
    const out: { date: string; events: TeamEvent[] }[] = []
    for (const e of upcoming.slice(0, MAX_LISTED)) {
      const last = out[out.length - 1]
      if (last && last.date === e.date) last.events.push(e)
      else out.push({ date: e.date, events: [e] })
    }
    return out
  }, [upcoming])
  const showOnMap = () => {
    // Re-read the Eastern time at the click, so a list left open overnight still picks today's week.
    const week = placesWithEventsThisWeek(upcoming, easternNow())
    const ids = week.size ? week : new Set(upcoming.slice(0, MAX_LISTED).map((e) => e.placeId))
    const bbox = placesBounds(places.filter((p) => ids.has(p.id)))
    if (!bbox) return
    setEventsOpen(false)
    setView('map')
    requestBounds(bbox)
  }
  const nameOf = (id: string) => places.find((p) => p.id === id)?.name
  return (
    <section aria-labelledby="events-view-title" className="rounded-card border border-line bg-white">
      <div className="space-y-2 p-4 desk:px-3.5 desk:py-3">
        <h2 id="events-view-title" className={`text-xl ${PANEL_TITLE}`}>
          Upcoming events
        </h2>
        <button
          type="button"
          onClick={() => setEventsOpen(false)}
          className={`inline-flex items-center justify-center ${ACTION_BUTTON}`}
        >
          Back
        </button>
        {groups.length > 0 ? (
          <button type="button" onClick={showOnMap} className={`ml-2 inline-flex items-center justify-center ${ACTION_BUTTON}`}>
            Show on map
          </button>
        ) : null}
      </div>
      {groups.length === 0 ? (
        <p className="border-t border-line p-4 text-sm text-ink-muted desk:px-3.5 desk:py-3 desk:text-xs">No upcoming events right now.</p>
      ) : (
        groups.map((g) => (
          <div key={g.date} className="border-t border-line px-4 py-3 desk:px-3.5 desk:py-2.5">
            <h3 className={SECTION_LABEL}>{formatEventDate(g.date)}</h3>
            <ul>
              {g.events.map((e) => {
                const host = storyHost(e.url)
                const times = formatEventTimes(e)
                const name = nameOf(e.placeId)
                return (
                  <li key={`${e.row}-${e.url}`} className="py-1">
                    <a
                      href={e.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`flex min-h-11 flex-col justify-center text-[14px] desk:min-h-0 desk:text-[13px] desk:pointer-coarse:min-h-11 ${TEXT_LINK}`}
                    >
                      <span>
                        {e.title}
                        <span className="sr-only"> (opens {host || 'the link'} in a new tab)</span>
                      </span>
                      {times ? <span className="text-[13px] font-normal text-ink-muted no-underline desk:text-xs">{times}</span> : null}
                    </a>
                    {name ? (
                      <button
                        type="button"
                        data-place-id={e.placeId}
                        aria-label={`Show ${name} on the map`}
                        onClick={() => {
                          setSelectedPlaceId(e.placeId)
                          setView('map')
                          setSheetState('half')
                        }}
                        className="flex min-h-11 w-full items-center text-left text-[15px] font-medium text-link hover:bg-ground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-link desk:min-h-8 desk:pointer-coarse:min-h-11 desk:text-[13px] desk:leading-[17px]"
                      >
                        {name}
                        <span aria-hidden="true" className="ml-1">›</span>
                      </button>
                    ) : null}
                  </li>
                )
              })}
            </ul>
          </div>
        ))
      )}
    </section>
  )
}
