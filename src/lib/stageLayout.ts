/** Laptop stage starts here so a phone in landscape never qualifies. */
export const LAPTOP_MIN_WIDTH = 1024
export const LAPTOP_MIN_HEIGHT = 600

/** Keep the framed board between the corner bars and clear of the menu handle. */
export const STAGE_FIT_INSET = { top: 52, right: 16, bottom: 62, left: 16 }

export type StageFitInset = { top: number; right: number; bottom: number; left: number }

/** Side panel used by Game Review on the laptop stage. */
export const STAGE_REVIEW_WIDTH = 340

/**
 * Minimum empty margin on each side of the centered board before we pin
 * permanent left/right panes. Narrower viewports keep the pull-down Menu.
 */
export const STAGE_SIDE_PANE_MIN_MARGIN = 210

/** Cap for each permanent side pane. */
export const STAGE_SIDE_PANE_MAX_WIDTH = 320

export const STAGE_SIDE_PANE_GAP = 10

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
  options?: { reviewOpen?: boolean; reviewWidth?: number; inset?: StageFitInset },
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
  options?: { inset?: StageFitInset },
): number {
  // Side panes never shrink the board for review — measure the full stage board.
  const board = stageFlatBoardSidePx(viewWidth, viewHeight, {
    inset: options?.inset,
    reviewOpen: false,
  })
  return Math.max(0, Math.floor((viewWidth - board) / 2))
}

/** True when the desktop stage has room for permanent left/right panes. */
export function stageFlatSidePanesFit(
  viewWidth: number,
  viewHeight: number,
  minMargin = STAGE_SIDE_PANE_MIN_MARGIN,
): boolean {
  return stageFlatSideMarginPx(viewWidth, viewHeight) >= minMargin
}

/** Alias used for both flat and 3D desktop side panes. */
export const stageSidePanesFit = stageFlatSidePanesFit

/** Width of one permanent side pane for the current viewport. */
export function stageSidePaneWidthPx(viewWidth: number, viewHeight: number): number {
  const margin = stageFlatSideMarginPx(viewWidth, viewHeight)
  return Math.max(0, Math.min(STAGE_SIDE_PANE_MAX_WIDTH, margin - STAGE_SIDE_PANE_GAP * 2))
}

/**
 * 3D camera fit inset when side panes are pinned — keeps the board framed in
 * the center column so front corners/pieces are never covered by the panes.
 */
export function stageSidePaneFitInset(viewWidth: number, viewHeight: number): StageFitInset {
  const side = stageSidePaneWidthPx(viewWidth, viewHeight) + STAGE_SIDE_PANE_GAP
  return {
    top: STAGE_FIT_INSET.top,
    bottom: STAGE_FIT_INSET.bottom,
    left: Math.max(STAGE_FIT_INSET.left, side),
    right: Math.max(STAGE_FIT_INSET.right, side),
  }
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
