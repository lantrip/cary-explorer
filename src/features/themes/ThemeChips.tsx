// Closed level of the theme chips: one chip per theme. A theme with categories to choose from is two buttons side by side.
import { FOCUS_RING as focusRing } from '../../lib/styles'
import { useAppStore } from '../../store/useAppStore'
import { canOpenTheme, themeState, type WithData } from './layerSelection'
import { openLevelLabel } from './chipText'
import { ChipMark } from './ChipMark'
import { THEMES } from './themes'
import type { ThemeId } from '../../types/place'

export function ThemeChips({ withData, onOpen }: { withData: WithData; onOpen: (theme: ThemeId) => void }) {
  const activeThemes = useAppStore((s) => s.activeThemes)
  const overrides = useAppStore((s) => s.layerOverrides)
  const toggleTheme = useAppStore((s) => s.toggleTheme)

  return (
    <>
      {THEMES.map((theme) => {
        const pressed = activeThemes.includes(theme.id)
        const some = pressed && themeState(theme.id, activeThemes, overrides, withData) === 'some'
        const openable = canOpenTheme(theme.id, withData)
        // The buttons reach over the shell's 1px border (-my-px) so each target is the full 44px.
        const shell = `inline-flex h-11 shrink-0 items-stretch rounded-full border text-sm font-medium whitespace-nowrap ${
          pressed ? 'text-ink' : 'border-line bg-white text-ink-muted'
        }`
        const style = pressed ? { backgroundColor: theme.tint, borderColor: theme.color } : undefined
        const label = (
          <button
            type="button"
            data-theme-label={theme.id}
            aria-pressed={pressed}
            onClick={() => toggleTheme(theme.id)}
            className={`-my-px inline-flex items-center gap-2 pl-3 ${openable ? 'rounded-l-full pr-2' : 'rounded-full pr-3'} ${focusRing}`}
          >
            <ChipMark kind={!pressed ? 'dot' : some ? 'dash' : 'tick'} color={theme.color} />
            {theme.label}
            {some && <span className="sr-only">(some categories off)</span>}
          </button>
        )
        if (!openable) {
          return (
            <span key={theme.id} className={shell} style={style}>
              {label}
            </span>
          )
        }
        return (
          <span key={theme.id} className={shell} style={style}>
            {label}
            <span aria-hidden="true" className={`my-2.5 w-px ${pressed ? '' : 'bg-line'}`} style={pressed ? { backgroundColor: theme.color } : undefined} />
            <button
              type="button"
              data-theme-arrow={theme.id}
              aria-label={openLevelLabel(theme.label)}
              onClick={() => onOpen(theme.id)}
              className={`-my-px inline-flex min-w-11 items-center justify-center rounded-r-full ${focusRing}`}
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
                <path d="M9 6l6 6-6 6" />
              </svg>
            </button>
          </span>
        )
      })}
    </>
  )
}
