// Shared layout sizes: the desktop side panel width, used by the panel itself and by the map's padding and offsets.
export const DESKTOP_PANEL_WIDTH = 400
// DOM id of the desktop side panel, referenced by the collapse / show buttons via aria-controls.
export const DESKTOP_PANEL_ID = 'desktop-panel'

// Desktop map padding [top, right, bottom, left] for fitting a selection: clear of the panel only while it is open.
export function desktopSelectionPadding(panelCollapsed: boolean): [number, number, number, number] {
  return [40, 40, 40, panelCollapsed ? 40 : DESKTOP_PANEL_WIDTH + 40]
}

// Phone top bar (search, then one line with the town picker and Filters button), measured from the top of the screen:
// 16px padding + 48px search + 10px gap + 44px line. Notes over the map and the Filters card start below it.
export const PHONE_BAR_BOTTOM_PX = 118

// Mobile bottom sheet heights. Shared by the sheet (drag snapping) and the map (padding and control offsets).
export type SheetSnap = 'peek' | 'half' | 'full'
// Below this width the sheet header is two rows (title, then toggle and buttons) so the title is never squeezed;
// from this width up it is one row. MobilePanel's classes use the same number as min-[480px]; tests keep them in step.
export const COMPACT_HEADER_MAX_WIDTH = 480
export const PEEK_SHEET_COMPACT_PX = 168
export const PEEK_SHEET_WIDE_PX = 112
export const HALF_SHEET_RATIO = 0.5
export const FULL_SHEET_RATIO = 0.9

// Collapsed (peek) sheet height for a viewport width: taller while the header takes two rows.
export function peekSheetPx(windowWidth: number): number {
  return windowWidth < COMPACT_HEADER_MAX_WIDTH ? PEEK_SHEET_COMPACT_PX : PEEK_SHEET_WIDE_PX
}

// Sheet height in px for a snap state (peek per peekSheetPx, half ~50%, full ~90% of the window).
export function sheetHeightPx(
  state: SheetSnap,
  windowHeight: number = window.innerHeight,
  windowWidth: number = window.innerWidth,
): number {
  switch (state) {
    case 'peek':
      return peekSheetPx(windowWidth)
    case 'half':
      return windowHeight * HALF_SHEET_RATIO
    case 'full':
      return windowHeight * FULL_SHEET_RATIO
  }
}

// Below this window height (the `desk` variant needs 500px) a phone on its side has too little room above the sheet
// for the Filters card, so the open card is allowed to overlay the sheet instead.
export const SHORT_VIEWPORT_MAX_HEIGHT = 499
const FILTERS_CARD_GAP_PX = 8

export function filtersCardOverlaysSheet(windowHeight: number): boolean {
  return windowHeight <= SHORT_VIEWPORT_MAX_HEIGHT
}

// Space kept clear under the Filters card: 8px, plus the peeking sheet unless the card overlays it.
export function filtersCardBottomReservePx(windowHeight: number, windowWidth: number): number {
  return FILTERS_CARD_GAP_PX + (filtersCardOverlaysSheet(windowHeight) ? 0 : peekSheetPx(windowWidth))
}

// Max height of the Filters card: from 8px under the town/Filters line down to the reserve and the bottom safe-area inset.
export function filtersCardMaxPx(windowHeight: number, windowWidth: number, safeInsetBottom = 0): number {
  return windowHeight - (PHONE_BAR_BOTTOM_PX + FILTERS_CARD_GAP_PX) - filtersCardBottomReservePx(windowHeight, windowWidth) - safeInsetBottom
}
