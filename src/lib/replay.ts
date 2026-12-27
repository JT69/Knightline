import { Chess, type Square } from 'chess.js'
import { capturedPieces, findKingSquare, lastMoveOf, materialBalance } from './chessUtils'
import type { CapturedPiece, LastMove } from '../types'

export type ReplayView = {
  fen: string
  lastMove: LastMove | null
  inCheck: boolean
  kingSquare: Square | null
  occupied: Record<string, boolean>
  captures: { byWhite: CapturedPiece[]; byBlack: CapturedPiece[] }
  material: number
}

export function replayTo(startFen: string, moves: string[], ply: number): ReplayView {
  const game = new Chess(startFen)
  const limit = Math.max(0, Math.min(ply, moves.length))
  for (let index = 0; index < limit; index += 1) {
    game.move(moves[index])
  }
  const occupied: Record<string, boolean> = {}
  for (const row of game.board()) {
    for (const cell of row) {
      if (cell) occupied[cell.square] = true
    }
  }
  return {
    fen: game.fen(),
    lastMove: lastMoveOf(game),
    inCheck: game.isCheck(),
    kingSquare: game.isCheck() ? findKingSquare(game, game.turn()) : null,
    occupied,
    captures: capturedPieces(game),
    material: materialBalance(game),
  }
}
