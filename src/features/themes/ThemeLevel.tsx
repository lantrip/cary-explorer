// Open level of one theme: back, name, "All", one switch per category, Reset. Replaces the theme chips in the same row.
import { useEffect, useRef } from 'react'
import type { CategoryId } from '../../types/place'
import { FOCUS_RING as focusRing } from '../../lib/styles'
import { useAppStore } from '../../store/useAppStore'
import { useLayerSelection } from '../places/useFilteredPlaces'
import { LAYER_LABEL, isGeometryLayer, isThemeChanged, shownLayers, themeState, type WithData } from './layerSelection'
import { formatCount, sumCounts, switchName } from './chipText'
import { ChipMark } from './ChipMark'
import type { Theme } from './themes'

const base = `inline-flex h-11 shrink-0 items-center gap-2 rounded-full border px-3 text-sm font-medium whitespace-nowrap ${focusRing}`

function Count({ n }: { n: number }) {
  return (
    <span aria-hidden="true" className="text-ink-muted tabular-nums">
      {formatCount(n)}
    </span>
  )
}

export function ThemeLevel({
  theme,
  withData,
  counts,
  onBack,
}: {
  theme: Theme
  withData: WithData
  counts: Partial<Record<CategoryId, number>>
  onBack: () => void
}) {
  const activeThemes = useAppStore((s) => s.activeThemes)
  const overrides = useAppStore((s) => s.layerOverrides)
  const switchWholeTheme = useAppStore((s) => s.switchWholeTheme)
  const switchThemeLayer = useAppStore((s) => s.switchThemeLayer)
  const resetThemeLayers = useAppStore((s) => s.resetThemeLayers)
  const selection = useLayerSelection()
  const backRef = useRef<HTMLButtonElement>(null)
  const allRef = useRef<HTMLButtonElement>(null)

  // This level only mounts after a tap, so taking focus here never happens on page load.
  useEffect(() => backRef.current?.focus({ preventScroll: true }), [])

  const state = themeState(theme.id, activeThemes, overrides, withData)
  const layers = shownLayers(theme.id, withData)
  const changed = isThemeChanged(theme.id, activeThemes, overrides, withData)
  const showCounts = withData !== null
  const total = sumCounts(layers, counts)
  const onStyle = { backgroundColor: theme.tint, borderColor: theme.color }
  const onClass = 'text-ink'
  const offClass = 'border-line bg-white text-ink-muted hover:bg-ground'

  return (
    <>
      <button
        ref={backRef}
        type="button"
        aria-label="Back to all themes"
        onClick={onBack}
        className={`${base} ${offClass} min-w-11 justify-center`}
      >
        <svg
          aria-hidden="true"
          focusable="false"
          width={16}
          height={16}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M15 6l-6 6 6 6" />
        </svg>
        {/* Phones show the arrow only, so the switches are in view without scrolling. */}
        <span aria-hidden="true" className="hidden md:inline">
          All themes
        </span>
      </button>
      {/* Not a button: no border, and only phones need a background (the row sits over the map there). */}
      <span className="inline-flex h-11 shrink-0 items-center gap-2 rounded-full bg-white px-3 text-sm font-semibold whitespace-nowrap text-ink md:bg-transparent md:px-1">
        <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ backgroundColor: theme.color }} />
        {theme.label}
      </span>
      <button
        ref={allRef}
        type="button"
        aria-pressed={state === 'on' ? 'true' : state === 'some' ? 'mixed' : 'false'}
        aria-label={showCounts ? switchName('All', total) : undefined}
        onClick={() => switchWholeTheme(theme.id, state !== 'on')}
        className={`${base} ${state === 'off' ? offClass : onClass}`}
        style={state === 'off' ? undefined : onStyle}
      >
        <ChipMark kind={state === 'on' ? 'tick' : state === 'some' ? 'dash' : 'dot'} color={theme.color} />
        All
        {showCounts && <Count n={total} />}
      </button>
      <div role="group" aria-label={`${theme.label} categories`} className="contents">
        {layers.map((id) => {
          const on = selection.includes(id)
          const count = showCounts && !isGeometryLayer(id) ? (counts[id] ?? 0) : null
          return (
            <button
              key={id}
              type="button"
              aria-pressed={on}
              aria-label={count === null ? undefined : switchName(LAYER_LABEL[id], count)}
              onClick={() => switchThemeLayer(id, !on, withData)}
              className={`${base} ${on ? onClass : offClass}`}
              style={on ? onStyle : undefined}
            >
              <ChipMark kind={on ? 'tick' : 'dot'} color={theme.color} />
              {LAYER_LABEL[id]}
              {count !== null && <Count n={count} />}
            </button>
          )
        })}
      </div>
      {changed && (
        <button
          type="button"
          onClick={() => {
            // Reset disappears once it has run, so hand focus to a button that stays.
            allRef.current?.focus({ preventScroll: true })
            resetThemeLayers(theme.id)
          }}
          className={`${base} border-line bg-white font-semibold text-link hover:bg-ground`}
        >
          Reset
        </button>
      )}
    </>
  )
}
