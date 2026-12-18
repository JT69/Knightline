import type { Color } from 'chess.js'
import { PIECE_GLYPHS } from '../lib/chessUtils'
import type { PromotionPiece } from '../types'

const OPTIONS: Array<{ piece: PromotionPiece; label: string }> = [
  { piece: 'q', label: 'Queen' },
  { piece: 'r', label: 'Rook' },
  { piece: 'b', label: 'Bishop' },
  { piece: 'n', label: 'Knight' },
]

type PromotionDialogProps = {
  color: Color
  onSelect: (piece: PromotionPiece) => void
  onCancel: () => void
}

export function PromotionDialog({ color, onSelect, onCancel }: PromotionDialogProps) {
  return (
    <div className="modal-backdrop" role="presentation" onClick={onCancel}>
      <div
        className="promotion-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="promotion-title"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="promotion-title">Promote pawn</h2>
        <div className="promotion-options">
          {OPTIONS.map((option) => (
            <button
              key={option.piece}
              type="button"
              className="promotion-option"
              onClick={() => onSelect(option.piece)}
            >
              <span aria-hidden="true">{PIECE_GLYPHS[color][option.piece]}</span>
              {option.label}
            </button>
          ))}
        </div>
        <button type="button" className="text-button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  )
}
