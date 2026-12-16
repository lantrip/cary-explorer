// "Home" entry in the panel: brings the welcome page back. "text" is the desktop footer button (house icon and label); "icon" is the phone header button.
import { useAppStore } from '../../store/useAppStore'

const focusRing = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-link'

function HouseIcon({ size }: { size: number }) {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 11l9-8 9 8" />
      <path d="M5 10v10h5v-6h4v6h5V10" />
    </svg>
  )
}

export function HomeButton({ variant, className = '' }: { variant: 'text' | 'icon'; className?: string }) {
  const openHome = useAppStore((s) => s.openHome)
  if (variant === 'icon') {
    return (
      <button
        type="button"
        aria-label="Home"
        onClick={openHome}
        className={`inline-flex size-11 shrink-0 items-center justify-center rounded-control text-forest hover:bg-subtle ${focusRing} ${className}`}
      >
        <HouseIcon size={20} />
      </button>
    )
  }
  return (
    <button
      type="button"
      onClick={openHome}
      className={`inline-flex h-11 items-center gap-1.5 rounded-control px-3 text-[13px] font-semibold text-forest hover:bg-subtle desk:h-8 desk:text-xs desk:pointer-coarse:h-11 ${focusRing} ${className}`}
    >
      <HouseIcon size={14} />
      Home
    </button>
  )
}
