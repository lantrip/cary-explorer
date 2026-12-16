// Panel pieces for collections: the entry list (no place selected) and the open collection view.
import { useState } from 'react'
import { useAppStore } from '../../store/useAppStore'
import { PlaceRow } from '../places/PlaceRow'
import { usePlaces } from '../places/usePlaces'
import { ReleaseLine } from '../places/ReleaseLine'
import { useRelease } from '../places/release'
import { publicUrl } from '../../lib/guards'
import { useCollections, useOpenCollection, resolveCollectionPlaces } from './collections'
import { ACTION_BUTTON, PANEL_BODY, PANEL_META, PANEL_TITLE, SECTION_LABEL } from '../../lib/styles'

const BUTTON = `inline-flex items-center justify-center ${ACTION_BUTTON}`

/** "Collections" entry: one button per collection. Renders nothing when the release has none. */
/** `compact`: a collapsed disclosure (used above the list). */
export function CollectionsEntry({ compact = false }: { compact?: boolean }) {
  const [expanded, setExpanded] = useState(!compact)
  const { collections } = useCollections()
  const { places } = usePlaces()
  const setCollectionId = useAppStore((s) => s.setCollectionId)
  // A collection with no place left in the catalog is not offered.
  const shown = places.length === 0 ? collections : collections.filter((c) => resolveCollectionPlaces(c, places).length > 0)
  if (shown.length === 0) return null
  return (
    <section
      aria-labelledby="collections-heading"
      className={`${compact ? 'mb-2 desk:mb-0' : 'mt-4 desk:mt-0'} rounded-card border border-line bg-white p-4 desk:px-3.5 ${expanded ? 'desk:py-3' : 'desk:py-0'}`}
    >
      <h2 id="collections-heading" className={`text-lg ${PANEL_TITLE}`}>
        {compact ? (
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls="collections-list"
            onClick={() => setExpanded((o) => !o)}
            className="flex min-h-11 w-full items-center justify-between gap-2 text-left desk:min-h-[38px] desk:pointer-coarse:min-h-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-link"
          >
            <span>Collections</span>
            <span aria-hidden="true">{expanded ? '−' : '+'}</span>
          </button>
        ) : (
          'Collections'
        )}
      </h2>
      {/* md+: plain rows separated by a top line instead of bordered boxes. */}
      <ul id="collections-list" hidden={!expanded} className="mt-2 space-y-2 desk:space-y-0">
        {shown.map((c) => (
          <li key={c.id}>
            <button
              type="button"
              onClick={() => setCollectionId(c.id)}
              className="w-full rounded-control border border-line px-3 py-2 text-left hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-link desk:rounded-none desk:border-x-0 desk:border-b-0 desk:px-0 desk:py-2"
            >
              <span className="block text-[15px] font-semibold text-ink desk:text-[13px] desk:font-medium desk:leading-[18px]">{c.title}</span>
              <span className={`block text-ink-muted ${PANEL_META}`}>{c.summary}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** The open collection: title, summary, the rule, a close button and its places. Null if the id is unknown. */
export function CollectionView() {
  const collectionId = useAppStore((s) => s.collectionId)
  const setCollectionId = useAppStore((s) => s.setCollectionId)
  const open = useOpenCollection(collectionId)
  const { sources, status } = usePlaces()
  const release = useRelease()
  if (!open) return null
  const { collection, places } = open
  const usedSourceIds = [...new Set(places.flatMap((p) => p.sourceIds))]
  return (
    <section aria-labelledby="collection-title" className="rounded-card border border-line bg-white">
      <div className="space-y-2 p-4 desk:px-3.5 desk:py-3">
        <h2 id="collection-title" className={`text-xl ${PANEL_TITLE}`}>
          {collection.title}
        </h2>
        <p className={`${PANEL_BODY} text-ink-soft`}>{collection.summary}</p>
        <p className={`${PANEL_META} text-ink-muted`}>How we chose these: {collection.curation}</p>
        <button type="button" onClick={() => setCollectionId(null)} className={BUTTON}>
          Close collection
        </button>
      </div>
      {places.length === 0 ? (
        <p className="border-t border-line p-4 text-sm text-ink-muted desk:px-3.5 desk:py-3 desk:text-xs">
          {status === 'ready' ? 'None of this collection’s places are in the current data.' : 'Loading places…'}
        </p>
      ) : (
        <ul aria-label={`Places in ${collection.title}`} className="border-t border-line">
          {places.map((p) => (
            <PlaceRow key={p.id} place={p} />
          ))}
        </ul>
      )}
      <div className="space-y-1 border-t border-line p-4 text-[13px] text-ink-muted desk:px-3.5 desk:py-3 desk:text-xs">
        <h3 className={SECTION_LABEL}>Sources</h3>
        <ul className="space-y-1">
          {usedSourceIds.map((id) => {
            const s = sources.find((x) => x.id === id)
            if (!s) return <li key={id}>{id}</li>
            return (
              <li key={id}>
                {publicUrl(s.url) ? (
                  <a href={s.url} className="font-medium text-link underline underline-offset-2 hover:text-ink">
                    {s.name}
                  </a>
                ) : (
                  <span className="font-medium text-ink">{s.name}</span>
                )}
                {s.license && <span> · Licence: {s.license}</span>}
              </li>
            )
          })}
        </ul>
        <ReleaseLine release={release} />
      </div>
    </section>
  )
}
