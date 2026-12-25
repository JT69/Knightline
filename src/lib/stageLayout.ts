/** Laptop stage starts here so a phone in landscape never qualifies. */
export const LAPTOP_MIN_WIDTH = 1024
export const LAPTOP_MIN_HEIGHT = 600

/** Keep the framed board between the corner bars and clear of the menu handle. */
export const STAGE_FIT_INSET = { top: 52, right: 16, bottom: 62, left: 16 }

/** Side panel used by Game Review on the laptop stage. */
export const STAGE_REVIEW_WIDTH = 340

export function laptopStageMatches(width: number, height: number): boolean {
  return width >= LAPTOP_MIN_WIDTH && height >= LAPTOP_MIN_HEIGHT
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
