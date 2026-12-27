import type { Chess, Color } from 'chess.js'
import type { TimeoutResult } from '../types'

export type SavedResult = {
  result: '1-0' | '0-1' | '1/2-1/2' | null
  reason: string | null
}

export function botGameResult(
  game: Chess,
  resigned: boolean,
  timeout: TimeoutResult | null,
  playerColor: Color,
): SavedResult {
  if (timeout === 'draw') return { result: '1/2-1/2', reason: 'timeout' }
  if (timeout === 'w') return { result: '0-1', reason: 'timeout' }
  if (timeout === 'b') return { result: '1-0', reason: 'timeout' }
  if (resigned) return { result: playerColor === 'w' ? '0-1' : '1-0', reason: 'resign' }
  if (game.isCheckmate()) return { result: game.turn() === 'w' ? '0-1' : '1-0', reason: 'checkmate' }
  if (game.isStalemate()) return { result: '1/2-1/2', reason: 'stalemate' }
  if (game.isThreefoldRepetition()) return { result: '1/2-1/2', reason: 'threefold' }
  if (game.isDrawByFiftyMoves()) return { result: '1/2-1/2', reason: 'fifty_move' }
  if (game.isInsufficientMaterial()) return { result: '1/2-1/2', reason: 'insufficient_material' }
  if (game.isDraw()) return { result: '1/2-1/2', reason: 'draw' }
  return { result: null, reason: null }
}
