/** Laptop stage starts here so a phone in landscape never qualifies. */
export const LAPTOP_MIN_WIDTH = 1024
export const LAPTOP_MIN_HEIGHT = 600

/** Keep the framed board between the corner bars and clear of the menu handle. */
export const STAGE_FIT_INSET = { top: 52, right: 16, bottom: 62, left: 16 }

/** Side panel used by Game Review on the laptop stage. */
export const STAGE_REVIEW_WIDTH = 340

/**
 * Minimum empty margin on each side of the centered flat board before we
 * pin permanent left/right panes there. Narrower viewports keep the Menu.
 */
export const STAGE_SIDE_PANE_MIN_MARGIN = 210

export function laptopStageMatches(width: number, height: number): boolean {
  return width >= LAPTOP_MIN_WIDTH && height >= LAPTOP_MIN_HEIGHT
}

/**
 * Pixel side length for the centered 1:1 flat board on the laptop stage.
 * Matches the STAGE_FIT_INSET used by the 3D camera fit, and shrinks when
 * Game Review claims the right-hand drawer (pull-down Menu layout only).
 */
export function stageFlatBoardSidePx(
  viewWidth: number,
  viewHeight: number,
  options?: { reviewOpen?: boolean; reviewWidth?: number; inset?: typeof STAGE_FIT_INSET },
): number {
  const inset = options?.inset ?? STAGE_FIT_INSET
  const review =
    options?.reviewOpen === true ? (options.reviewWidth ?? STAGE_REVIEW_WIDTH) : 0
  const availW = viewWidth - inset.left - inset.right - Math.max(0, review)
  const availH = viewHeight - inset.top - inset.bottom
  return Math.max(0, Math.floor(Math.min(availW, availH)))
}

/** Empty space on one side of the centered flat board (viewport edge → board). */
export function stageFlatSideMarginPx(
  viewWidth: number,
  viewHeight: number,
  options?: { inset?: typeof STAGE_FIT_INSET },
): number {
  // Side panes never shrink the board for review — measure the full stage board.
  const board = stageFlatBoardSidePx(viewWidth, viewHeight, {
    inset: options?.inset,
    reviewOpen: false,
  })
  return Math.max(0, Math.floor((viewWidth - board) / 2))
}

/** True when desktop flat view has room for permanent left/right panes. */
export function stageFlatSidePanesFit(
  viewWidth: number,
  viewHeight: number,
  minMargin = STAGE_SIDE_PANE_MIN_MARGIN,
): boolean {
  return stageFlatSideMarginPx(viewWidth, viewHeight) >= minMargin
}

export function pullOpens(deltaY: number, threshold = 28): boolean {
  return deltaY >= threshold
}

export function pullCloses(deltaY: number, threshold = 28): boolean {
  return deltaY <= -threshold
}

export function fullscreenSupported(
  doc: { fullscreenEnabled?: boolean } | null = typeof document === 'undefined' ? null : document,
): boolean {
  return Boolean(doc?.fullscreenEnabled)
}
