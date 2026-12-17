// "Show on the map": one bordered list with a switch per theme; a theme with categories opens them under its row.
// Shared by the desktop panel and the phone Filters card. Rows are 44px by default and compact only for a mouse at md+.
import { useRef, useState } from 'react'
import { FOCUS_RING } from '../../lib/styles'
import { useAppStore } from '../../store/useAppStore'
import { useCategoryCounts, useLayerSelection } from '../places/useFilteredPlaces'
import { LAYER_LABEL, canOpenTheme, isGeometryLayer, shownLayers } from './layerSelection'
import { allThemesAction, allThemesState, formatCount, switchName, themeCountText, themePlaces, themeSwitchName } from './filterText'
import { THEMES } from './themes'
import { useFilterChanged } from './useFilterChanged'
import type { ThemeId } from '../../types/place'

// The pointer-coarse variant comes last so a touch screen at desktop width gets 44px back.
const THEME_ROW = 'h-11 desk:h-8 desk:pointer-coarse:h-11'
const CATEGORY_ROW = 'h-11 desk:h-7 desk:pointer-coarse:h-11'
const TEXT = 'text-sm desk:text-[13px]'
const COUNT = 'text-[13px] text-ink-muted tabular-nums desk:text-xs'
// Rows touch their neighbours and the card edge, so the ring sits inside the row and is never clipped.
const RING_INSET = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-link'

/** The switch graphic: colour and knob position both say on or off. Not animated. */
function Track({ on, color }: { on: boolean; color: string }) {
  return (
    <span
      aria-hidden="true"
      className={`relative block h-4 w-[27px] shrink-0 rounded-full ${on ? '' : 'bg-edge'}`}
      style={on ? { backgroundColor: color } : undefined}
    >
      <span className={`absolute top-0.5 block size-3 rounded-full bg-white ${on ? 'left-[13px]' : 'left-0.5'}`} />
    </span>
  )
}

export function ThemeList() {
  const activeThemes = useAppStore((s) => s.activeThemes)
  const toggleTheme = useAppStore((s) => s.toggleTheme)
  const switchThemeLayer = useAppStore((s) => s.switchThemeLayer)
  const setAllThemes = useAppStore((s) => s.setAllThemes)
  const resetFilters = useAppStore((s) => s.resetFilters)
  const changed = useFilterChanged()
  const selection = useLayerSelection()
  const { counts, withData } = useCategoryCounts()
  // Which theme is open is view state only: it never goes in the URL.
  const [opened, setOpened] = useState<ThemeId | null>(null)
  const firstSwitch = useRef<HTMLButtonElement>(null)
  const showCounts = withData !== null
  const allAction = allThemesAction(allThemesState(activeThemes, THEMES.map((t) => t.id)))
  // Once data has loaded, a theme with nothing to choose between cannot stay open.
  const open = opened !== null && canOpenTheme(opened, withData) ? opened : null

  return (
    <div className="flex flex-col gap-1">
      <div className="flex h-11 items-center justify-between desk:h-6 desk:pointer-coarse:h-11">
        <span className="text-sm font-medium text-ink-muted desk:text-xs">Show on the map</span>
        <div className="flex items-center">
          <button
            type="button"
            aria-label={allAction.ariaLabel}
            onClick={() => setAllThemes(allAction.visible)}
            className={`h-11 rounded-md px-2 text-sm font-semibold text-link desk:h-6 desk:px-1 desk:text-xs desk:pointer-coarse:h-11 desk:pointer-coarse:px-2 desk:pointer-coarse:text-sm ${FOCUS_RING}`}
          >
            {allAction.label}
          </button>
          {changed && (
            <button
              type="button"
              onClick={() => {
                // Reset disappears once it has run, so hand focus to a control that stays.
                firstSwitch.current?.focus({ preventScroll: true })
                resetFilters()
              }}
              className={`-mr-1 h-11 rounded-md px-2 text-sm font-semibold text-link desk:h-6 desk:px-1 desk:text-xs desk:pointer-coarse:h-11 desk:pointer-coarse:px-2 desk:pointer-coarse:text-sm ${FOCUS_RING}`}
            >
              Reset
            </button>
          )}
        </div>
      </div>
      <div className="flex flex-col rounded-xl border border-line px-3 py-1">
        {THEMES.map((theme, index) => {
          const on = activeThemes.includes(theme.id)
          const openable = canOpenTheme(theme.id, withData)
          const isOpen = open === theme.id
          const { shown, total } = themePlaces(theme.id, withData, selection, counts)
          const panelId = `theme-categories-${theme.id}`
          const dot = <span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ backgroundColor: theme.color }} />
          return (
            <div key={theme.id} className="flex flex-col">
              <div className={`flex items-center gap-2.5 ${THEME_ROW}`}>
                {openable ? (
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() => setOpened(isOpen ? null : theme.id)}
                    className={`flex h-full min-w-0 flex-1 items-center gap-2 rounded-md text-left font-medium text-ink ${TEXT} ${FOCUS_RING}`}
                  >
                    {dot}
                    <span className="truncate">{theme.label}</span>
                    <svg
                      aria-hidden="true"
                      focusable="false"
                      width={11}
                      height={11}
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={2.5}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className={`shrink-0 text-ink-muted ${isOpen ? 'rotate-90' : ''}`}
                    >
                      <path d="M9 6l6 6-6 6" />
                    </svg>
                  </button>
                ) : (
                  <span className={`flex h-full min-w-0 flex-1 items-center gap-2 font-medium text-ink ${TEXT}`}>
                    {dot}
                    <span className="truncate">{theme.label}</span>
                  </span>
                )}
                {showCounts && (
                  <span aria-hidden="true" className={COUNT}>
                    {themeCountText(shown, total)}
                  </span>
                )}
                <button
                  ref={index === 0 ? firstSwitch : undefined}
                  type="button"
                  role="switch"
                  aria-checked={on}
                  aria-label={showCounts ? themeSwitchName(theme.label, shown, total) : theme.label}
                  onClick={() => toggleTheme(theme.id)}
                  className={`-mr-2 flex h-full min-w-11 items-center justify-center rounded-md desk:-mr-1 desk:min-w-9 desk:pointer-coarse:-mr-2 desk:pointer-coarse:min-w-11 ${RING_INSET}`}
                >
                  <Track on={on} color={theme.color} />
                </button>
              </div>
              {/* Always in the DOM (hidden when closed) so aria-controls points at a real element. */}
              <div id={panelId} hidden={!isOpen} className="pb-1.5 pl-4">
                {isOpen &&
                  shownLayers(theme.id, withData).map((id) => {
                    const layerOn = selection.includes(id)
                    const count = showCounts && !isGeometryLayer(id) ? (counts[id] ?? 0) : null
                    return (
                      <button
                        key={id}
                        type="button"
                        role="switch"
                        aria-checked={layerOn}
                        aria-label={switchName(LAYER_LABEL[id], count)}
                        onClick={() => switchThemeLayer(id, !layerOn, withData)}
                        className={`flex w-full items-center gap-2.5 rounded-md text-left text-ink-soft ${CATEGORY_ROW} ${TEXT} ${RING_INSET}`}
                      >
                        <span className="min-w-0 flex-1">{LAYER_LABEL[id]}</span>
                        {/* The margin matches the padding around a theme row's switch, so both count columns line up. */}
                        {count !== null && (
                          <span aria-hidden="true" className={`mr-2 desk:mr-1 desk:pointer-coarse:mr-2 ${COUNT}`}>
                            {formatCount(count)}
                          </span>
                        )}
                        <Track on={layerOn} color={theme.color} />
                      </button>
                    )
                  })}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
