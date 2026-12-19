// Welcome page above the map on a plain visit: what the app covers, then a way into the map, the list, a theme, a place or a collection.
import { useEffect, useMemo, useRef, type ReactNode } from 'react'
import { ACTION_BUTTON, FOCUS_RING, PANEL_META, SECTION_LABEL, TEXT_LINK } from '../../lib/styles'
import { useAppStore } from '../../store/useAppStore'
import { AccountControl } from '../auth/AccountControl'
import { authConfig } from '../auth/authConfig'
import { privacyCopy } from '../about/privacyText'
import { FormLinks } from '../about/FormLinks'
import { HOME_FORMS, helpForms, helpIntro, showHelpArea, visibleForms } from '../about/forms'
import { RequestButton } from '../request/RequestButton'
import { requestEnabled } from '../request/requestStore'
import { CollectionsEntry } from '../collections/CollectionsPanel'
import { formatEventDate, formatEventTimes, useUpcomingEvents } from '../events/events'
import { FeaturedBlock } from '../featured/FeaturedBlock'
import { useFeatured } from '../featured/featured'
import { MAP_SELECTOR } from '../places/focusReturn'
import { releaseSummary, useRelease } from '../places/release'
import { usePlaces } from '../places/usePlaces'
import { SearchBox } from '../search/SearchBox'
import { storyHost } from '../stories/stories'
import { CategoryBadge, CategoryIcon } from '../themes/CategoryIcon'
import { formatCount, placesText } from '../themes/filterText'
import { THEMES } from '../themes/themes'
import { placesPerTheme, themeBlurb, themeIconCategory, townsWithPlaces } from './home'

const H2 = 'font-display text-2xl font-semibold text-ink'
const PRIMARY =
  'inline-flex min-h-11 items-center justify-center rounded-control bg-forest px-5 text-sm font-semibold text-white hover:bg-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-link focus-visible:ring-offset-2'

/** Focus lands once the map (or list) is no longer inert, which is after React has committed the close. */
function focusAfterClose(target: 'map' | 'list') {
  window.setTimeout(() => {
    const el =
      target === 'list'
        ? document.querySelector<HTMLElement>('ul[aria-label="Places"] button, ul[aria-label="Places"] a')
        : document.querySelector<HTMLElement>(MAP_SELECTOR)
    ;(el ?? document.querySelector<HTMLElement>('[role="combobox"]'))?.focus({ preventScroll: true })
  }, 60)
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="mt-10 desk:mt-12">
      <h2 id={id} className={`mb-4 ${H2}`}>
        {title}
      </h2>
      {children}
    </section>
  )
}

function Facts() {
  const { places, sources, status } = usePlaces()
  const release = useRelease()
  const date = release ? releaseSummary(release).date : undefined
  const ready = status === 'ready'
  const towns = useMemo(() => townsWithPlaces(places), [places])
  const facts: { value: string; label: string }[] = []
  if (ready && places.length > 0) facts.push({ value: formatCount(places.length), label: 'places to explore' })
  if (ready && sources.length > 0) facts.push({ value: formatCount(sources.length), label: 'open data sources' })
  if (ready && towns > 0) facts.push({ value: formatCount(towns), label: 'towns and cities' })
  if (date) facts.push({ value: date, label: 'data updated' })
  if (facts.length === 0) return null
  return (
    <dl className="mt-8 grid grid-cols-2 gap-3 desk:grid-cols-4">
      {facts.map((f) => (
        <div key={f.label} className="rounded-card border border-line bg-white p-4">
          <dd className="font-display text-2xl leading-tight font-semibold text-ink desk:text-3xl">{f.value}</dd>
          <dt className={`mt-1 text-ink-muted ${PANEL_META}`}>{f.label}</dt>
        </div>
      ))}
    </dl>
  )
}

const HISTORY_LINKS = [
  { label: 'Wake County Historical Society', href: 'https://wakehistory.com' },
  { label: 'Cary historic preservation', href: 'https://www.carync.gov/services-publications/historic-preservation/historic-landmarks' },
]

function Themes() {
  const { places, status } = usePlaces()
  const showOnlyTheme = useAppStore((s) => s.showOnlyTheme)
  const counts = useMemo(() => placesPerTheme(places), [places])
  const ready = status === 'ready'
  return (
    <Section id="home-themes" title="Start with a theme">
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {THEMES.map((t) => {
          const count = counts[t.id]
          const soon = ready && count === 0
          const blurb = themeBlurb(t.id)
          const body = (
            <>
              <span className="flex items-center gap-3">
                <CategoryBadge category={themeIconCategory(t.id)} color={soon ? '#8A938B' : t.color} size="md" />
                <span className="min-w-0">
                  <span className="block font-display text-lg leading-tight font-semibold text-ink">{t.label}</span>
                  <span className={`block text-ink-muted ${PANEL_META}`}>
                    {soon ? 'Coming soon' : ready ? placesText(count) : ''}
                  </span>
                </span>
              </span>
              {blurb && <span className="mt-2 block text-sm leading-relaxed text-ink-soft">{blurb}</span>}
            </>
          )
          return (
            <li key={t.id}>
              {soon ? (
                <div className="h-full rounded-card border border-dashed border-placeholder-line bg-subtle p-4 opacity-80">{body}</div>
              ) : (
                <button
                  type="button"
                  onClick={() => showOnlyTheme(t.id)}
                  className={`block h-full min-h-11 w-full rounded-card border border-line bg-white p-4 text-left hover:bg-ground ${FOCUS_RING}`}
                >
                  {body}
                </button>
              )}
            </li>
          )
        })}
      </ul>
      <p className="mt-3 flex flex-wrap items-center gap-x-4 text-sm text-ink-soft">
        <span>More local history:</span>
        {HISTORY_LINKS.map((l) => (
          <a key={l.href} href={l.href} target="_blank" rel="noopener noreferrer" className={`inline-flex min-h-11 items-center desk:min-h-0 ${TEXT_LINK}`}>
            {l.label}
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        ))}
      </p>
    </Section>
  )
}

function EventsTeaser() {
  const upcoming = useUpcomingEvents()
  const { places } = usePlaces()
  const setSelectedPlaceId = useAppStore((s) => s.setSelectedPlaceId)
  const setEventsOpen = useAppStore((s) => s.setEventsOpen)
  if (upcoming.length === 0) return null
  const next = upcoming.slice(0, 3)
  return (
    <section aria-labelledby="home-events-heading" className="mt-4 rounded-card border border-line bg-white desk:mt-0">
      <h3 id="home-events-heading" className={`px-4 pt-3 ${SECTION_LABEL}`}>
        Upcoming events
      </h3>
      <ul className="px-4">
        {next.map((e) => {
          const name = places.find((p) => p.id === e.placeId)?.name
          const times = formatEventTimes(e)
          return (
            <li key={`${e.row}-${e.url}`} className="border-b border-line py-2 last:border-b-0">
              <a href={e.url} target="_blank" rel="noopener noreferrer" className={`flex min-h-11 flex-col justify-center text-[15px] ${TEXT_LINK}`}>
                <span>
                  {e.title}
                  <span className="sr-only"> (opens {storyHost(e.url) || 'the link'} in a new tab)</span>
                </span>
              </a>
              <p className={`text-ink-muted ${PANEL_META}`}>{[formatEventDate(e.date), times].filter(Boolean).join(' · ')}</p>
              {name && (
                <button
                  type="button"
                  aria-label={`Show ${name} on the map`}
                  onClick={() => setSelectedPlaceId(e.placeId)}
                  className={`flex min-h-11 items-center text-left text-[15px] font-medium text-link ${FOCUS_RING}`}
                >
                  {name}
                  <span aria-hidden="true" className="ml-1">›</span>
                </button>
              )}
            </li>
          )
        })}
      </ul>
      <div className="border-t border-line px-4 py-1">
        <button type="button" onClick={() => setEventsOpen(true)} className={`min-h-11 text-sm font-semibold text-link underline underline-offset-2 ${FOCUS_RING}`}>
          See all {upcoming.length} upcoming events
        </button>
      </div>
    </section>
  )
}

const POINTS: { title: string; text: string }[] = [
  {
    title: 'Built on open data',
    text: 'Places come from public data by the Town of Cary, Wake County, USGS and others. Every card credits where its facts came from.',
  },
  {
    title: 'A pin is not permission',
    text: 'The map shows where things are, not whether you may go in. Before you visit, check the official page for hours, closures and rules.',
  },
  {
    title: 'Nothing about you is tracked',
    text: privacyCopy(authConfig !== null).homePoint,
  },
]

export function HomePage() {
  const closeHome = useAppStore((s) => s.closeHome)
  const setView = useAppStore((s) => s.setView)
  const setSearchQuery = useAppStore((s) => s.setSearchQuery)
  const openAbout = useAppStore((s) => s.openAbout)
  const heading = useRef<HTMLHeadingElement>(null)

  // Home opens with focus on its heading, so a screen reader starts at the top of the page.
  useEffect(() => {
    heading.current?.focus({ preventScroll: true })
    // Leaving through a card, a collection or a place removes the focused control; fall back to the map.
    return () => {
      window.setTimeout(() => {
        if (document.activeElement === document.body) focusAfterClose('map')
      }, 60)
    }
  }, [])

  const leave = (view: 'map' | 'list') => {
    // Text typed in the search box but never submitted would otherwise filter the map.
    setSearchQuery('')
    setView(view)
    closeHome()
    focusAfterClose(view)
  }
  // Shared with the search box: a chosen suggestion has already set what the map shows.
  const searchDone = () => {
    closeHome()
    focusAfterClose('map')
  }

  return (
    <div className="fixed inset-0 z-40 overflow-y-auto overscroll-contain bg-ground">
      <main className="mx-auto w-full max-w-[1040px] px-5 pt-8 pb-[max(2.5rem,env(safe-area-inset-bottom))] desk:px-8 desk:pt-14 desk:pb-16">
        <header>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <p className="flex items-center gap-2 text-sm font-semibold text-forest">
              <span aria-hidden="true" className="inline-flex size-7 items-center justify-center rounded-[8px] bg-forest">
                <CategoryIcon category="park" size={16} color="#FFFFFF" strokeWidth={1.8} />
              </span>
              Cary Explorer
            </p>
            <AccountControl />
          </div>
          <h1
            ref={heading}
            tabIndex={-1}
            className="mt-4 font-display text-4xl leading-tight font-semibold text-ink focus:outline-none desk:text-6xl"
          >
            Explore Cary
          </h1>
          <p className="mt-3 max-w-2xl text-lg leading-relaxed text-ink-soft">
            A free field guide to parks, trails, creeks, birds and local history in Cary and the rest of Wake County.
          </p>
          <div className="mt-6 max-w-xl">
            <SearchBox onDone={searchDone} />
          </div>
          <div className="mt-4 flex flex-wrap gap-3">
            <button type="button" onClick={() => leave('map')} className={PRIMARY}>
              Open the map
            </button>
            <button type="button" onClick={() => leave('list')} className={`inline-flex items-center justify-center ${ACTION_BUTTON} desk:min-h-11 desk:px-5 desk:text-sm`}>
              Browse the list
            </button>
          </div>
        </header>

        <Facts />
        <Themes />

        <ThisWeek />

        <Section id="home-collections" title="Collections">
          {/* The entry brings its own card and heading; the heading above is the page's, so this one is hidden from view. */}
          <div className="[&_#collections-heading]:sr-only [&>section]:mt-0">
            <CollectionsEntry />
          </div>
        </Section>

        <Section id="home-how" title="How it works">
          <ul className="grid gap-3 desk:grid-cols-3">
            {POINTS.map((p) => (
              <li key={p.title} className="rounded-card border border-line bg-white p-4">
                <p className="font-display text-lg font-semibold text-ink">{p.title}</p>
                <p className="mt-1 text-sm leading-relaxed text-ink-soft">{p.text}</p>
              </li>
            ))}
          </ul>
        </Section>

        {showHelpArea(undefined, requestEnabled) && (
          <Section id="home-help" title="Help build Cary Explorer">
            <p className="mb-2 max-w-2xl text-sm leading-relaxed text-ink-soft">
              {helpIntro(requestEnabled, visibleForms(helpForms(HOME_FORMS, requestEnabled)).length > 0)}
            </p>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
              <RequestButton />
              <FormLinks ids={helpForms(HOME_FORMS, requestEnabled)} />
            </div>
          </Section>
        )}

        <p className="mt-8">
          <button type="button" aria-haspopup="dialog" onClick={openAbout} className={`min-h-11 text-sm font-semibold text-link underline underline-offset-2 ${FOCUS_RING}`}>
            Credits and privacy
          </button>
        </p>
      </main>
    </div>
  )
}

/** "Coming up": the featured place and the next events; hidden altogether when neither has anything. */
function ThisWeek() {
  const entry = useFeatured()
  const { places } = usePlaces()
  const featuredShown = entry !== null && places.some((p) => p.id === entry.placeId)
  const events = useUpcomingEvents()
  if (!featuredShown && events.length === 0) return null
  return (
    <Section id="home-week" title="Coming up">
      <div className="grid gap-3 desk:grid-cols-2 desk:items-start">
        <FeaturedBlock />
        <EventsTeaser />
      </div>
    </Section>
  )
}
