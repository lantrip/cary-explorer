// "Events" section on the place card: the place's next upcoming events as links. Nothing loads from the linked site until a tap.
import { useMemo } from 'react'
import { SECTION_LABEL, TEXT_LINK } from '../../lib/styles'
import { eventsForPlace, formatEventWhen, useUpcomingEvents } from '../events/events'
import { storyHost } from '../stories/stories'
import type { Place } from '../../types/place'

const MAX_SHOWN = 5

export function EventsSection({ place }: { place: Place }) {
  const upcoming = useUpcomingEvents()
  const events = useMemo(() => eventsForPlace(upcoming, place.id).slice(0, MAX_SHOWN), [upcoming, place.id])
  if (!events.length) return null
  const headingId = `place-${place.id}-events`
  return (
    <section aria-labelledby={headingId} className="space-y-2 desk:space-y-1.5">
      <h3 id={headingId} className={SECTION_LABEL}>
        Events
      </h3>
      <ul className="text-[14px] desk:text-[13px]">
        {events.map((e) => {
          const host = storyHost(e.url)
          return (
            <li key={`${e.row}-${e.url}`}>
              <a
                href={e.url}
                target="_blank"
                rel="noopener noreferrer"
                className={`flex min-h-11 flex-col justify-center py-1 desk:min-h-0 desk:pointer-coarse:min-h-11 ${TEXT_LINK}`}
              >
                <span>
                  {e.title}
                  <span className="sr-only"> (opens {host || 'the link'} in a new tab)</span>
                </span>
                <span className="text-[13px] font-normal text-ink-muted no-underline desk:text-xs">{formatEventWhen(e)}</span>
              </a>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
