import type { Color } from 'chess.js'
import { PIECE_GLYPHS } from '../lib/chessUtils'
import type { CapturedPiece } from '../types'

type CapturedPiecesProps = {
  color: Color
  pieces: CapturedPiece[]
  advantage: number
}

export function CapturedPieces({ color, pieces, advantage }: CapturedPiecesProps) {
  return (
    <div className="captured-row" aria-label={`${color === 'w' ? 'White' : 'Black'} captures`}>
      <div className="captured-glyphs">
        {pieces.length === 0 ? (
          <span className="captured-empty">No captures</span>
        ) : (
          pieces.map((piece, index) => (
            <span key={`${piece.color}${piece.type}${index}`} className="captured-glyph">
              {PIECE_GLYPHS[piece.color][piece.type]}
            </span>
          ))
        )}
      </div>
      {advantage > 0 ? <span className="material-plus">+{advantage}</span> : null}
    </div>
  )
}
