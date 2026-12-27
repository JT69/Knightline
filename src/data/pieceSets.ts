import { createElement } from 'react'
import type { PieceSetId } from '../types'

export type PieceSet = {
  id: PieceSetId
  name: string
}

export const PIECE_SETS: PieceSet[] = [
  { id: 'classic', name: 'Classic' },
  { id: 'line', name: 'Line' },
  { id: 'bold', name: 'Bold' },
  { id: 'flat', name: 'Flat' },
  { id: 'traditional', name: 'Traditional' },
]

export function isPieceSetId(value: string): value is PieceSetId {
  return PIECE_SETS.some((set) => set.id === value)
}

const CODES = ['wK', 'wQ', 'wR', 'wB', 'wN', 'wP', 'bK', 'bQ', 'bR', 'bB', 'bN', 'bP'] as const

type PieceRenderer = () => ReturnType<typeof createElement>

const rawPieces = import.meta.glob('../../public/pieces/*/*.svg', {
  eager: true,
  query: '?raw',
  import: 'default',
}) as Record<string, string>

function pieceMarkup(set: PieceSetId, code: (typeof CODES)[number]): string {
  const entry = Object.entries(rawPieces).find(([path]) => path.endsWith(`/pieces/${set}/${code}.svg`))
  if (!entry) throw new Error(`Missing piece ${set}/${code}`)
  const svgAt = entry[1].indexOf('<svg')
  if (svgAt < 0) throw new Error(`Piece ${set}/${code} has no SVG root`)
  let markup = entry[1].slice(svgAt).trim()
  const openEnd = markup.indexOf('>')
  const open = markup.slice(0, openEnd)
  // Traditional drawings are 45×45 with no viewBox. As <img> they scale; inlined
  // they stay 45px unless the viewport is declared, so larger squares would
  // leave the pieces undersized.
  if (!/\sviewBox\s*=/.test(open)) {
    const width = open.match(/\swidth="([\d.]+)"/)?.[1]
    const height = open.match(/\sheight="([\d.]+)"/)?.[1]
    if (!width || !height) throw new Error(`Piece ${set}/${code} cannot scale`)
    markup = markup.replace('<svg', `<svg viewBox="0 0 ${width} ${height}"`)
  }
  return markup
}

// react-chessboard mounts these functions as component types. A new function
// each render remounts every piece. Keep one renderer set per piece style.
// The drawings are inlined so a remount, including a board flip, paints in the
// same frame instead of waiting for an image decode.
const rendererCache = new Map<PieceSetId, Record<string, PieceRenderer>>()

export function pieceSetById(id: PieceSetId): PieceSet {
  return PIECE_SETS.find((set) => set.id === id) ?? PIECE_SETS[0]
}

export function pieceRenderers(id: PieceSetId) {
  const set = pieceSetById(id).id
  const cached = rendererCache.get(set)
  if (cached) return cached
  const renderers = Object.fromEntries(
    CODES.map((code) => {
      const markup = pieceMarkup(set, code)
      return [
        code,
        () =>
          createElement('span', {
            className: 'flat-piece',
            'aria-hidden': true,
            dangerouslySetInnerHTML: { __html: markup },
          }),
      ]
    }),
  ) as Record<string, PieceRenderer>
  rendererCache.set(set, renderers)
  return renderers
}

export function piecePreviewSrc(id: PieceSetId, code: 'wN' | 'bN' = 'wN'): string {
  return `${import.meta.env.BASE_URL}pieces/${pieceSetById(id).id}/${code}.svg`
}
