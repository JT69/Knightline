import type { BoardQuality } from './boardView'

const MAX_DRAW_PIXELS = 2560 * 1440

/** Keep the phone caps, and lower density only when a large window would exceed the pixel budget. */
export function boardPixelRatio(
  width: number,
  height: number,
  quality: BoardQuality,
  look: 'marble' | 'theme',
  devicePixelRatio = 1,
): number {
  const cap = quality === 'smooth' ? 1.5 : look === 'marble' ? 2.5 : 2
  let dpr = Math.min(devicePixelRatio || 1, cap)
  const area = Math.max(1, width) * Math.max(1, height)
  while (dpr > 1 && area * dpr * dpr > MAX_DRAW_PIXELS) {
    dpr = Math.round((dpr - 0.25) * 100) / 100
  }
  return Math.max(1, Math.min(dpr, cap))
}
