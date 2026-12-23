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

export function pieceSetById(id: PieceSetId): PieceSet {
  return PIECE_SETS.find((set) => set.id === id) ?? PIECE_SETS[0]
}

export function pieceRenderers(id: PieceSetId) {
  const set = pieceSetById(id).id
  return Object.fromEntries(
    CODES.map((code) => [
      code,
      () =>
        createElement('img', {
          src: `${import.meta.env.BASE_URL}pieces/${set}/${code}.svg`,
          alt: '',
          draggable: false,
          style: { width: '100%', height: '100%', pointerEvents: 'none' },
        }),
    ]),
  )
}

export function piecePreviewSrc(id: PieceSetId, code: 'wN' | 'bN' = 'wN'): string {
  return `${import.meta.env.BASE_URL}pieces/${pieceSetById(id).id}/${code}.svg`
}
