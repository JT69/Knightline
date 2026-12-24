export type BoardViewId = '3d' | 'ebony' | 'crystal' | 'flat'
export type BoardQuality = 'high' | 'smooth'
export type ThreeDLook = 'marble' | 'ebony' | 'crystal'

export const DEFAULT_BOARD_VIEW: BoardViewId = '3d'

export function parseBoardView(value: unknown): BoardViewId {
  if (value === 'flat' || value === 'ebony' || value === 'crystal' || value === '3d') return value
  return DEFAULT_BOARD_VIEW
}

export function isBoardViewId(value: unknown): value is BoardViewId {
  return value === '3d' || value === 'ebony' || value === 'crystal' || value === 'flat'
}

export function isThreeDView(value: BoardViewId): boolean {
  return value !== 'flat'
}

export function threeDLook(value: BoardViewId): ThreeDLook | null {
  if (value === '3d') return 'marble'
  if (value === 'ebony' || value === 'crystal') return value
  return null
}

/** The static host answers missing files with the HTML page and status 200. */
export function responseLooksLikeHtml(contentType: string | null, bytes: ArrayBuffer): boolean {
  if (contentType && contentType.toLowerCase().includes('text/html')) return true
  const head = new TextDecoder().decode(bytes.slice(0, 80)).trimStart().slice(0, 15).toLowerCase()
  return head.startsWith('<!doctype') || head.startsWith('<html')
}

export function tapSurvivesMovement(distancePx: number, slopPx = 14): boolean {
  return distancePx <= slopPx
}
