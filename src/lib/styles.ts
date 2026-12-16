// Class strings shared by more than one component (kept whole so Tailwind can see them).
export const ACTION_BUTTON =
  'min-h-11 rounded-control border border-forest px-4 text-sm font-semibold desk:min-h-8 desk:rounded-lg desk:px-3 desk:text-[13px] desk:pointer-coarse:min-h-11 text-forest hover:bg-forest-tint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-link'

/** Dashed placeholder card for empty states; add spacing or background classes at the call site. */
export const EMPTY_CARD = 'rounded-card border border-dashed border-placeholder-line p-5 desk:px-3.5 desk:py-3'

/** Link text in small supporting lists (learn-more links). */
export const TEXT_LINK = 'font-medium text-link underline underline-offset-2 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-link'

/** Focus ring with an offset; the row that holds it keeps padding so the ring is not clipped. */
export const FOCUS_RING = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-link focus-visible:ring-offset-1'

// --- Panel text sizes. Phones keep the first size; desk: is the compact desktop panel. One set, so every card matches. ---

/** Card and section titles in the display font ("Collections", "Pick a place to start"). Add the phone size at the call site. */
export const PANEL_TITLE = 'font-display font-semibold text-ink desk:text-[15px] desk:leading-5'

/** Small uppercase label above a section ("Discover", "Visit", "Sources"). */
export const SECTION_LABEL = 'text-xs font-semibold tracking-wide text-ink-muted uppercase desk:text-[11px] desk:leading-4'

/** Running text. */
export const PANEL_BODY = 'text-sm leading-relaxed desk:text-[13px] desk:leading-[19px]'

/** Name of a place or collection in a row. */
export const ROW_NAME = 'text-[15px] font-medium text-ink desk:text-[13px] desk:leading-[17px]'

/** Secondary line: type, town, reason, note. */
export const PANEL_META = 'text-[13px] leading-snug desk:text-xs desk:leading-4'

/** Height of a compact control: 32px for a mouse, 44px for touch. */
export const COMPACT_CONTROL = 'min-h-11 desk:min-h-8 desk:pointer-coarse:min-h-11'
