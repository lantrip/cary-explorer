// Class strings shared by more than one component (kept whole so Tailwind can see them).
export const ACTION_BUTTON =
  'min-h-11 rounded-control border border-forest px-4 text-sm font-semibold text-forest hover:bg-forest-tint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-link'

/** Dashed placeholder card for empty states; add spacing or background classes at the call site. */
export const EMPTY_CARD = 'rounded-card border border-dashed border-placeholder-line p-5'

/** Link text in small supporting lists (learn-more links). */
export const TEXT_LINK = 'font-medium text-link underline underline-offset-2 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-link'

/** Focus ring with an offset; the row that holds it keeps padding so the ring is not clipped. */
export const FOCUS_RING = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-link focus-visible:ring-offset-1'
