import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js'
import type { CapturedPiece, LastMove } from '../types'

const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
}

const PIECE_ORDER: PieceSymbol[] = ['q', 'r', 'b', 'n', 'p']

export const PIECE_GLYPHS: Record<Color, Record<PieceSymbol, string>> = {
  w: { k: '♔', q: '♕', r: '♖', b: '♗', n: '♘', p: '♙' },
  b: { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' },
}

export function colorName(color: Color): 'White' | 'Black' {
  return color === 'w' ? 'White' : 'Black'
}

/** "You" takes "win". Every other name takes "wins". */
export function winsLine(name: string): string {
  return name.trim().toLowerCase() === 'you' ? 'You win' : `${name} wins`
}

export function opposite(color: Color): Color {
  return color === 'w' ? 'b' : 'w'
}

export function findKingSquare(game: Chess, color: Color): Square | null {
  for (const row of game.board()) {
    for (const cell of row) {
      if (cell && cell.type === 'k' && cell.color === color) {
        return cell.square
      }
    }
  }
  return null
}

export function lastMoveOf(game: Chess): LastMove | null {
  const history = game.history({ verbose: true })
  const last = history.at(-1)
  if (!last) return null
  return { from: last.from, to: last.to }
}

export function capturedPieces(game: Chess): {
  byWhite: CapturedPiece[]
  byBlack: CapturedPiece[]
} {
  const byWhite: CapturedPiece[] = []
  const byBlack: CapturedPiece[] = []

  for (const move of game.history({ verbose: true })) {
    if (!move.captured) continue
    const captured: CapturedPiece = {
      type: move.captured,
      color: opposite(move.color),
    }
    if (move.color === 'w') byWhite.push(captured)
    else byBlack.push(captured)
  }

  const sortPieces = (pieces: CapturedPiece[]) =>
    [...pieces].sort(
      (a, b) => PIECE_ORDER.indexOf(a.type) - PIECE_ORDER.indexOf(b.type),
    )

  return { byWhite: sortPieces(byWhite), byBlack: sortPieces(byBlack) }
}

export function materialBalance(game: Chess): number {
  let score = 0
  for (const row of game.board()) {
    for (const cell of row) {
      if (!cell) continue
      const value = PIECE_VALUES[cell.type]
      score += cell.color === 'w' ? value : -value
    }
  }
  return score
}

export function isPromotionMove(game: Chess, from: string, to: string): boolean {
  const piece = game.get(from as Square)
  if (!piece || piece.type !== 'p') return false
  const rank = to[1]
  return (piece.color === 'w' && rank === '8') || (piece.color === 'b' && rank === '1')
}

export function legalTargets(game: Chess, square: Square): Square[] {
  return game.moves({ square, verbose: true }).map((move) => move.to)
}

export function gameStatus(game: Chess, resigned: boolean, playerColor: Color): {
  over: boolean
  headline: string
  detail: string
} {
  if (resigned) {
    const winner = colorName(opposite(playerColor))
    return {
      over: true,
      headline: 'Resignation',
      detail: `${winner} wins`,
    }
  }

  if (game.isCheckmate()) {
    const winner = colorName(opposite(game.turn()))
    return {
      over: true,
      headline: 'Checkmate',
      detail: `${winner} wins`,
    }
  }

  if (game.isStalemate()) {
    return { over: true, headline: 'Stalemate', detail: 'Draw' }
  }

  if (game.isThreefoldRepetition()) {
    return {
      over: true,
      headline: 'Threefold repetition',
      detail: 'Draw',
    }
  }

  if (game.isDrawByFiftyMoves()) {
    return { over: true, headline: '50-move rule', detail: 'Draw' }
  }

  if (game.isInsufficientMaterial()) {
    return {
      over: true,
      headline: 'Insufficient material',
      detail: 'Draw',
    }
  }

  if (game.isCheck()) {
    return {
      over: false,
      headline: 'Check',
      detail: `${colorName(game.turn())} to move`,
    }
  }

  return {
    over: false,
    headline: `${colorName(game.turn())} to move`,
    detail: '',
  }
}

export function parseUciMove(uci: string): {
  from: Square
  to: Square
  promotion?: string
} | null {
  if (!uci || uci === '(none)') return null
  const from = uci.slice(0, 2) as Square
  const to = uci.slice(2, 4) as Square
  const promotion = uci.length > 4 ? uci[4] : undefined
  return { from, to, promotion }
}

export function formatScore(cp: number | null, mate: number | null): string {
  if (mate !== null) {
    const prefix = mate > 0 ? 'M' : '-M'
    return `${prefix}${Math.abs(mate)}`
  }
  if (cp === null) return '0.0'
  const pawns = cp / 100
  const formatted = Math.abs(pawns).toFixed(1)
  if (pawns > 0) return `+${formatted}`
  if (pawns < 0) return `-${formatted}`
  return '0.0'
}

export function whiteShare(cp: number | null, mate: number | null): number {
  if (mate !== null) return mate > 0 ? 100 : 0
  const value = cp ?? 0
  const clamped = Math.max(-1000, Math.min(1000, value))
  return 50 + 50 * Math.tanh(clamped / 350)
}

export function sideToMoveFromFen(fen: string): Color {
  return fen.split(' ')[1] === 'b' ? 'b' : 'w'
}
