import type { Color, PieceSymbol } from 'chess.js'
import { PIECE_GLYPHS } from '../lib/chessUtils'
import type { BoardViewId, CapturedPiece } from '../types'

type CapturedPiecesProps = {
  color: Color
  pieces: CapturedPiece[]
  advantage: number
  boardView?: BoardViewId
}

const JADE_FILL: Record<Color, string> = {
  w: '#b8d8b0',
  b: '#1f6b3a',
}

function JadeIcon({ color, type }: { color: Color; type: PieceSymbol }) {
  const fill = JADE_FILL[color]
  const stroke = color === 'w' ? '#6fa56c' : '#0f4a28'
  return (
    <svg className="captured-jade" viewBox="0 0 24 24" aria-hidden="true">
      <ellipse cx="12" cy="20.2" rx="6.2" ry="1.7" fill={fill} stroke={stroke} strokeWidth="0.7" />
      {type === 'p' ? <circle cx="12" cy="9.2" r="3.3" fill={fill} stroke={stroke} strokeWidth="0.7" /> : null}
      {type === 'r' ? <path d="M7.2 8.2h9.6v2.2H15v6.2H9V10.4H7.2z" fill={fill} stroke={stroke} strokeWidth="0.7" /> : null}
      {type === 'n' ? <path d="M8 18.4c.4-4.2 1.2-6.4 3.2-8.2 1.2-1 1.4-2.6.4-3.6 2.6.2 4.6 2.2 4.8 5.2.2 2.4-1 4.2-2.2 6.6z" fill={fill} stroke={stroke} strokeWidth="0.7" /> : null}
      {type === 'b' ? <path d="M12 4.4c2.4 2.2 3.4 4.4 3.2 6.6-.2 1.8-1.4 2.8-3.2 3.4-1.8-.6-3-1.6-3.2-3.4C8.6 8.8 9.6 6.6 12 4.4z" fill={fill} stroke={stroke} strokeWidth="0.7" /> : null}
      {type === 'q' ? <path d="M6.4 9.2 8.2 16h7.6l1.8-6.8-3.2 2.2L12 6.2 9.6 11.4z" fill={fill} stroke={stroke} strokeWidth="0.7" /> : null}
      {type === 'k' ? <path d="M11.2 4.2h1.6v2.2H15v1.6h-2.2V11h-1.6V8H9V6.4h2.2zM8.2 12.2h7.6l-.8 5.2H9z" fill={fill} stroke={stroke} strokeWidth="0.7" /> : null}
      {type !== 'p' ? <rect x="8.2" y="16.4" width="7.6" height="2.2" rx="0.6" fill={fill} stroke={stroke} strokeWidth="0.6" /> : <rect x="9" y="13.2" width="6" height="5.2" rx="1.2" fill={fill} stroke={stroke} strokeWidth="0.6" />}
    </svg>
  )
}

export function CapturedPieces({ color, pieces, advantage, boardView }: CapturedPiecesProps) {
  const jade = boardView === 'jade'
  return (
    <div className="captured-row" aria-label={`${color === 'w' ? 'White' : 'Black'} captures`}>
      <div className="captured-glyphs">
        {pieces.length === 0 ? (
          <span className="captured-empty">No captures</span>
        ) : (
          pieces.map((piece, index) => (
            <span key={`${piece.color}${piece.type}${index}`} className={jade ? 'captured-glyph is-jade' : 'captured-glyph'}>
              {jade ? <JadeIcon color={piece.color} type={piece.type} /> : PIECE_GLYPHS[piece.color][piece.type]}
            </span>
          ))
        )}
      </div>
      {advantage > 0 ? <span className="material-plus">+{advantage}</span> : null}
    </div>
  )
}
