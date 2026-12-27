import type { CSSProperties } from 'react'
import type { BoardTheme } from '../data/themes'
import type { LastMove } from '../types'

const FILES = 'abcdefgh'
const SQUARES = FILES.split('').flatMap((file) => [1, 2, 3, 4, 5, 6, 7, 8].map((rank) => `${file}${rank}`))

const LAST_FROM = 'linear-gradient(rgba(232, 184, 74, 0.48), rgba(232, 184, 74, 0.48))'
const LAST_TO = 'linear-gradient(rgba(232, 184, 74, 0.62), rgba(232, 184, 74, 0.62))'
const CHECK = 'linear-gradient(rgba(196, 52, 44, 0.74), rgba(196, 52, 44, 0.74))'
const DOT =
  'radial-gradient(circle, rgba(255, 248, 230, 0.96) 15%, rgba(24, 18, 12, 0.78) 18%, transparent 21%)'
const RING_CAPTURE =
  'radial-gradient(circle, transparent 54%, rgba(255, 248, 230, 0.95) 56%, rgba(24, 18, 12, 0.72) 64%, transparent 66%)'

export function isDarkSquare(square: string): boolean {
  const file = FILES.indexOf(square[0] ?? '')
  const rank = Number(square[1])
  return (file + rank) % 2 === 1
}

function textureCrop(theme: BoardTheme, square: string) {
  const texture = isDarkSquare(square) ? theme.darkTexture : theme.lightTexture
  if (!texture) return null
  const file = FILES.indexOf(square[0] ?? '')
  const rank = Number(square[1])
  return {
    image: `url("${texture}")`,
    size: '220px 220px',
    position: `${-((file * 47 + rank * 29) % 168)}px ${-((rank * 41 + file * 23) % 168)}px`,
  }
}

export function swatchStyle(theme: BoardTheme, tone: 'light' | 'dark'): CSSProperties {
  const color = tone === 'light' ? theme.light : theme.dark
  const texture = tone === 'light' ? theme.lightTexture : theme.darkTexture
  if (!texture) return { background: color }
  return {
    backgroundColor: color,
    backgroundImage: `url("${texture}")`,
    backgroundSize: '72px 72px',
    backgroundPosition: tone === 'light' ? '0 0' : '-22px -14px',
  }
}

type SquareMarks = {
  lastMove: LastMove | null
  selected: string | null
  destinations: string[]
  occupied: Record<string, boolean>
  checkSquare: string | null
}

export function buildSquareStyles(theme: BoardTheme, marks: SquareMarks): Record<string, CSSProperties> {
  const styles: Record<string, CSSProperties> = {}
  const textured = Boolean(theme.lightTexture || theme.darkTexture)
  const destinations = new Set(marks.destinations)

  for (const square of SQUARES) {
    const dark = isDarkSquare(square)
    const crop = textureCrop(theme, square)
    const images: string[] = []
    const sizes: string[] = []
    const positions: string[] = []
    const repeats: string[] = []

    if (destinations.has(square)) {
      images.push(marks.occupied[square] ? RING_CAPTURE : DOT)
      sizes.push('100% 100%')
      positions.push('center')
      repeats.push('no-repeat')
    }

    let wash: string | null = null
    if (marks.checkSquare === square) wash = CHECK
    else if (marks.lastMove?.to === square) wash = LAST_TO
    else if (marks.lastMove?.from === square) wash = LAST_FROM
    if (wash) {
      images.push(wash)
      sizes.push('100% 100%')
      positions.push('center')
      repeats.push('no-repeat')
    }

    if (crop) {
      images.push(crop.image)
      sizes.push(crop.size)
      positions.push(crop.position)
      repeats.push('repeat')
    }

    const marked = Boolean(wash || destinations.has(square) || marks.selected === square)
    if (!textured && !marked) continue

    const style: CSSProperties = {}
    if (textured) style.backgroundColor = dark ? theme.dark : theme.light
    if (images.length) {
      style.backgroundImage = images.join(', ')
      style.backgroundSize = sizes.join(', ')
      style.backgroundPosition = positions.join(', ')
      style.backgroundRepeat = repeats.join(', ')
    }
    if (marks.selected === square) {
      style.boxShadow = dark ? 'inset 0 0 0 3px #ffe7a8' : 'inset 0 0 0 3px #8a5410'
    }
    styles[square] = style
  }

  return styles
}

export function notationStyles(theme: BoardTheme) {
  return {
    lightSquareNotationStyle: { color: theme.lightNotation },
    darkSquareNotationStyle: { color: theme.darkNotation },
  }
}
