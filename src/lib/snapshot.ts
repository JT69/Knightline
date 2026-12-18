import type { Chess, Color, Square } from 'chess.js'
import {
  capturedPieces,
  findKingSquare,
  gameStatus,
  lastMoveOf,
  materialBalance,
} from './chessUtils'
import type { CapturedPiece, LastMove } from '../types'

export type GameSnapshot = {
  fen: string
  pgn: string
  moves: string[]
  turn: Color
  inCheck: boolean
  lastMove: LastMove | null
  captures: { byWhite: CapturedPiece[]; byBlack: CapturedPiece[] }
  material: number
  kingSquare: Square | null
  occupied: Record<string, boolean>
  status: ReturnType<typeof gameStatus>
}

export function takeSnapshot(
  game: Chess,
  resigned: boolean,
  playerColor: Color,
): GameSnapshot {
  const occupied: Record<string, boolean> = {}
  for (const row of game.board()) {
    for (const cell of row) {
      if (cell) occupied[cell.square] = true
    }
  }

  return {
    fen: game.fen(),
    pgn: game.pgn() || '*',
    moves: game.history(),
    turn: game.turn(),
    inCheck: game.isCheck(),
    lastMove: lastMoveOf(game),
    captures: capturedPieces(game),
    material: materialBalance(game),
    kingSquare: game.isCheck() ? findKingSquare(game, game.turn()) : null,
    occupied,
    status: gameStatus(game, resigned, playerColor),
  }
}
