// The "Request inclusion" button; renders nothing unless sign-in is built in. From the credits dialog it closes that one first.
import { ACTION_BUTTON } from '../../lib/styles'
import { useAppStore } from '../../store/useAppStore'
import { openRequest, requestEnabled } from './requestStore'

export function RequestButton({ fromAbout = false }: { fromAbout?: boolean }) {
  const closeAbout = useAppStore((s) => s.closeAbout)
  if (!requestEnabled) return null
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      onClick={() => {
        if (fromAbout) closeAbout()
        openRequest()
      }}
      className={ACTION_BUTTON}
    >
      Request inclusion
    </button>
  )
}
