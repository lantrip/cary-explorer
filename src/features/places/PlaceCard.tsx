// Detail card for one place: name, category and theme, location, description, address, sources and a close button.
import { useEffect, useRef, useState } from 'react'
import { useAppStore } from '../../store/useAppStore'
import type { Place } from '../../types/place'
import { CategoryBadge } from '../themes/CategoryIcon'
import { categoryLabel, getTheme } from '../themes/themes'
import { formatUtcLongDate } from '../../lib/dates'
import { publicUrl } from '../../lib/guards'
import {
  MAP_SELECTOR,
  SEARCH_SELECTOR,
  captureFocusOrigin,
  chooseFocusTarget,
} from './focusReturn'
import { FavoriteButton } from '../favorites/FavoriteButton'
import { PANEL_META } from '../../lib/styles'
import { distanceMeters, formatMilesShort } from '../location/distance'
import { useLocationStore } from '../location/locationStore'
import { CoverageLabel } from '../towns/CoverageLabel'
import { ConnectedPlaces } from './ConnectedPlaces'
import { EventsSection } from './EventsSection'
import { StoriesSection } from './StoriesSection'
import { ReleaseLine } from './ReleaseLine'
import { useRelease } from './release'
import { anySourceStale } from './freshness'
import { hasProposedPart, useGeometryLayers } from '../map/layers'
import { usePlaces } from './usePlaces'
import { VisitInfo } from './VisitInfo'
import { FORM_LABELS, formLink } from '../about/forms'

interface PlaceCardProps {
  place: Place
  onClose: () => void
}

export function PlaceCard({ place, onClose }: PlaceCardProps) {
  const theme = getTheme(place.theme)
  const { sources } = usePlaces()
  const release = useRelease()
  const [viewTime] = useState(() => new Date())
  const proposedPart = hasProposedPart(useGeometryLayers().index.get(place.id))
  const userCoords = useLocationStore((s) => s.coords)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const isEbird = place.sourceIds.includes('ebird')
  const officialLinkLabel = isEbird ? 'eBird page' : 'Website'
  const showOfficialLink = Boolean(place.url) && publicUrl(place.url)
  const featureLink = formLink('feature', place.name)
  const reviewLink = formLink('review', place.name)
  const location = [place.municipality, place.county].filter(Boolean).join(', ')
  // Hide the category label when it repeats the theme name (e.g. "History" / "History").
  const categoryName = categoryLabel[place.category]
  const showCategory = categoryName.toLowerCase() !== theme.label.toLowerCase()
  const meta = [showCategory ? categoryName : null, location].filter(Boolean).join(' · ')

  // Remember what had focus when this place became selected (before the heading takes it).
  // PanelBody keys the card by place id, so this runs once per selection, before the heading takes focus.
  const [origin] = useState(captureFocusOrigin)

  // Move focus to the name whenever a place is selected so keyboard and screen reader users land on the card.
  useEffect(() => {
    // preventScroll: on phones the sheet is still growing, so a scrolling focus would leave the card cut off.
    // Instead the card's scroll area starts at the top, so the band and name are visible. On desktop the panel header
    // shares that scroll area; if it is tall enough (Amenities open) to push the card out of view, scroll
    // to the card itself instead.
    const heading = headingRef.current
    heading?.focus({ preventScroll: true })
    const scroller = heading?.closest('.overflow-y-auto')
    const card = heading?.closest('article')
    if (!scroller || !card) return
    const cardTop = card.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop
    // Leave room for the pinned search so it does not cover the card's name.
    const pinned = scroller.querySelector<HTMLElement>(':scope > [data-pinned]')?.offsetHeight ?? 0
    scroller.scrollTo({ top: cardTop > scroller.clientHeight / 2 ? cardTop - pinned - 16 : 0 })
  }, [place.id])

  function handleClose() {
    const { element, rowPlaceId, fromMap } = origin
    const target = chooseFocusTarget({
      rememberedConnected: element?.isConnected ?? false,
      rememberedWasListRow: rowPlaceId !== null,
      fromMap,
    })
    onClose()
    // The card unmounts once the selection clears, so move focus explicitly.
    if (target === 'remembered') element?.focus()
    else if (target === 'row' && rowPlaceId !== null) {
      // The row is not rendered in map view: go back to the list, then focus the row after it renders.
      useAppStore.getState().setView('list')
      requestAnimationFrame(() => {
        const row = document.querySelector<HTMLElement>(
          `[data-place-id="${CSS.escape(rowPlaceId)}"]`,
        )
        ;(row ?? document.querySelector<HTMLElement>(SEARCH_SELECTOR))?.focus()
      })
    } else if (target === 'map') document.querySelector<HTMLElement>(MAP_SELECTOR)?.focus()
    else document.querySelector<HTMLElement>(SEARCH_SELECTOR)?.focus()
  }

  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'fallback'>('idle')
  const [fallbackUrl, setFallbackUrl] = useState('')
  const copyTimer = useRef<number | undefined>(undefined)
  const fallbackInput = useRef<HTMLInputElement>(null)

  // Stop the "Link copied" timer if the card unmounts first.
  useEffect(() => () => window.clearTimeout(copyTimer.current), [])

  // When the clipboard is unavailable, the URL field opens with its text selected for manual copying.
  useEffect(() => {
    if (copyState !== 'fallback') return
    fallbackInput.current?.focus()
    fallbackInput.current?.select()
  }, [copyState])

  async function handleCopyLink() {
    const url = window.location.href
    window.clearTimeout(copyTimer.current)
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(url)
        setCopyState('copied')
        copyTimer.current = window.setTimeout(() => setCopyState('idle'), 2000)
        return
      } catch {
        // Rejected (for example, no permission): fall through to the manual copy field.
      }
    }
    setFallbackUrl(url)
    setCopyState('fallback')
  }

  return (
    <article
      aria-labelledby={`place-${place.id}-name`}
      className="overflow-hidden rounded-card border border-line bg-white shadow-sm"
    >
      <div className="relative h-24 desk:flex desk:h-12 desk:items-center desk:justify-between desk:pr-2.5 desk:pl-4" style={{ backgroundColor: theme.tint }}>
        <div className="flex h-full items-center justify-center desk:justify-start desk:gap-2">
          <span aria-hidden="true" className="desk:hidden">
            <CategoryBadge category={place.category} color={theme.color} size="md" />
          </span>
          <span aria-hidden="true" className="hidden desk:inline-flex">
            <CategoryBadge category={place.category} color={theme.color} size={24} />
          </span>
          {/* At md the theme name sits in the band; the body pill is hidden there so it is read once. */}
          <span className="hidden text-xs font-semibold text-ink desk:inline">{theme.label}</span>
        </div>
        <button
          type="button"
          aria-label="Close"
          onClick={handleClose}
          className="absolute top-2 right-2 inline-flex h-11 w-11 items-center justify-center rounded-full desk:static desk:h-8 desk:w-8 desk:pointer-coarse:h-11 desk:pointer-coarse:w-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-link"
        >
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white desk:h-7 desk:w-7 text-ink shadow-sm">
            <svg
              aria-hidden="true"
              focusable="false"
              viewBox="0 0 24 24"
              width={20}
              height={20}
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              className="desk:h-[13px] desk:w-[13px]"
            >
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </span>
        </button>
      </div>

      <div className="space-y-5 p-5 desk:space-y-3.5 desk:p-4">
        <div className="space-y-2 desk:space-y-0.5">
          <div className={`flex flex-wrap items-center gap-2 text-[13px] ${place.localOnly ? '' : 'desk:hidden'}`}>
            <span className="inline-flex h-7 items-center gap-2 rounded-full px-3 desk:hidden font-semibold text-ink" style={{ backgroundColor: theme.tint }}>
              <span
                aria-hidden="true"
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: theme.color }}
              />
              {theme.label}
            </span>
            {place.localOnly && (
              <span className="rounded-lg bg-subtle px-2 py-1 text-xs font-semibold text-ink-muted">
                Local preview
              </span>
            )}
          </div>
          <h2
            id={`place-${place.id}-name`}
            ref={headingRef}
            tabIndex={-1}
            className="font-display text-[26px] leading-tight font-semibold text-ink desk:text-xl desk:leading-[26px]"
          >
            {place.name}
          </h2>
          {(meta || place.coverage === 'nearby' || place.coverage === 'outside') && (
            <p className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-ink-muted ${PANEL_META}`}>
              {meta}
              <CoverageLabel coverage={place.coverage} />
            </p>
          )}
          {proposedPart && (
            <p className={`text-ink-muted ${PANEL_META}`}>Dashed sections are proposed and not built yet.</p>
          )}
        </div>

        {userCoords && (
          <p className={`text-ink-muted ${PANEL_META}`}>
            About {formatMilesShort(distanceMeters(userCoords, place.centroid))} from you (straight-line)
          </p>
        )}

        <p className="text-[15px] leading-relaxed text-ink-soft desk:text-[13px] desk:leading-[19px]">
          {place.description || 'A description has not been added yet.'}
        </p>

        <div className="space-y-2 desk:space-y-0">
          {/* On desktop the three buttons share one row; desk:contents lets the link and copy button join it. */}
          <div className="space-y-2 desk:flex desk:gap-1.5 desk:space-y-0">
            <FavoriteButton placeId={place.id} />
            <div className={showOfficialLink ? 'grid grid-cols-2 gap-2 desk:contents' : 'desk:contents'}>
              {showOfficialLink && (
                <a
                  href={place.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-control border border-line bg-white px-4 font-semibold text-forest hover:bg-forest-tint desk:h-8 desk:w-auto desk:min-w-0 desk:flex-1 desk:gap-1.5 desk:rounded-lg desk:px-2.5 desk:text-[13px] desk:font-medium desk:whitespace-nowrap desk:pointer-coarse:h-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-link"
                >
                  {officialLinkLabel}
                  <span className="sr-only"> (opens in a new tab)</span>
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
                    <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
                  </svg>
                </a>
              )}
              <button
                type="button"
                onClick={handleCopyLink}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-control border border-line bg-white px-4 font-semibold text-ink hover:bg-subtle desk:h-8 desk:w-auto desk:min-w-0 desk:flex-1 desk:gap-1.5 desk:rounded-lg desk:px-2.5 desk:text-[13px] desk:font-medium desk:whitespace-nowrap desk:pointer-coarse:h-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-link"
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
                  <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
                </svg>
                Copy link
              </button>
            </div>
          </div>
          <div role="status" className="min-h-5 text-[13px] font-semibold text-forest desk:min-h-0 desk:not-empty:mt-2">
            {copyState === 'copied' ? 'Link copied' : null}
          </div>
          {copyState === 'fallback' && (
            <div className="space-y-1 desk:mt-2">
              <label htmlFor={`place-${place.id}-link`} className="text-[13px] text-ink-muted">
                Copy this link
              </label>
              <input
                id={`place-${place.id}-link`}
                ref={fallbackInput}
                type="text"
                readOnly
                value={fallbackUrl}
                className="h-11 w-full rounded-control border border-line bg-white px-3 text-[14px] text-ink"
              />
            </div>
          )}
        </div>

        <ConnectedPlaces place={place} />

        <EventsSection place={place} />

        <StoriesSection place={place} />

        <VisitInfo place={place} sources={sources} />

        {(featureLink || reviewLink) && (
          // Secondary text links at the bottom of the body; min-h-11 keeps a 44px tap target on phones.
          <div className="flex flex-wrap gap-x-4">
            {[
              { id: 'feature', href: featureLink },
              { id: 'review', href: reviewLink },
            ].map(({ id, href }) =>
              href ? (
                <a
                  key={id}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center text-[13px] font-medium text-link underline underline-offset-2 hover:text-ink desk:min-h-0 desk:pointer-coarse:min-h-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-link"
                >
                  {FORM_LABELS[id as 'feature' | 'review']}
                  <span className="sr-only"> (opens a Google Form in a new tab)</span>
                </a>
              ) : null,
            )}
          </div>
        )}

        <div className="space-y-4 border-t border-line pt-4 text-[13px] text-ink-muted desk:text-xs desk:leading-[17px]">
          <section aria-labelledby={`place-${place.id}-sources`} className="space-y-2">
            <h3
              id={`place-${place.id}-sources`}
              className="text-xs font-semibold tracking-wide uppercase desk:text-[11px] desk:leading-4"
            >
              Sources
            </h3>
            <ul className="space-y-1">
              {place.sourceIds.map((id) => {
                const source = sources.find((s) => s.id === id)
                if (!source) return <li key={id}>{id}</li>
                return (
                  <li key={id}>
                    {publicUrl(source.url) ? (
                      <a
                        href={source.url}
                        className="inline-flex min-h-11 items-center font-medium text-link underline underline-offset-2 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-link"
                      >
                        {id === 'ebird' ? 'Data: eBird.org' : source.name}
                      </a>
                    ) : (
                      <span className="font-medium text-ink">{source.name}</span>
                    )}
                    {source.retrievedAt && (
                      <p>
                        {id === 'ebird' ? 'Snapshot ' : 'Retrieved '}
                        <time dateTime={source.retrievedAt}>{formatUtcLongDate(source.retrievedAt)}</time>
                      </p>
                    )}
                    {source.license && <p>Licence: {source.license}</p>}
                  </li>
                )
              })}
            </ul>
            {release && anySourceStale(release.sources, place.sourceIds, viewTime) && (
              <p className="text-xs text-ink-muted desk:leading-[17px]">Some source data is older than expected.</p>
            )}
            <ReleaseLine release={release} />
          </section>
        </div>
      </div>
    </article>
  )
}
