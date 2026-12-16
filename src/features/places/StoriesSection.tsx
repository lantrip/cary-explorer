// "Stories" section on the place card: links to our videos, broadcasts and articles about the place. Links only; nothing loads from the linked site until a tap.
import { formatUtcLongDate } from '../../lib/dates'
import { SECTION_LABEL, TEXT_LINK } from '../../lib/styles'
import { STORY_TYPE_LABEL, storyHost, useStories } from '../stories/stories'
import type { Place } from '../../types/place'

export function StoriesSection({ place }: { place: Place }) {
  const stories = useStories(place.id)
  if (!stories.length) return null
  const headingId = `place-${place.id}-stories`
  return (
    <section aria-labelledby={headingId} className="space-y-2 desk:space-y-1.5">
      <h3 id={headingId} className={SECTION_LABEL}>
        Stories
      </h3>
      <ul className="text-[14px] desk:text-[13px]">
        {stories.map((s) => {
          const host = storyHost(s.url)
          return (
            <li key={`${s.row}-${s.url}`}>
              <a
                href={s.url}
                target="_blank"
                rel="noopener noreferrer"
                className={`flex min-h-11 flex-col justify-center py-1 desk:min-h-0 desk:pointer-coarse:min-h-11 ${TEXT_LINK}`}
              >
                <span>
                  {s.title}
                  <span className="sr-only"> (opens {host || 'the link'} in a new tab)</span>
                </span>
                <span className="text-[13px] font-normal text-ink-muted no-underline desk:text-xs">
                  {[STORY_TYPE_LABEL[s.type], formatUtcLongDate(s.date), host].filter(Boolean).join(' · ')}
                </span>
              </a>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
