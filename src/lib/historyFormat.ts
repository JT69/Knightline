import { Chess } from 'chess.js'
import { detectOpening } from '../data/openings'

export type HistoryGame = {
  code: string
  result: string | null
  result_reason: string | null
  pgn: string
  opponent_name: string
  played_at: string
  kind: 'bot' | 'online'
  move_count: number
  opening: string | null
  player_color: 'w' | 'b' | null
}

export const HISTORY_PAGE_SIZE = 8

export function pgnFromSans(sans: string[]): string {
  const chess = new Chess()
  for (const san of sans) chess.move(san)
  return chess.pgn()
}

export function openingFromPgn(pgn: string): string | null {
  try {
    const game = new Chess()
    game.loadPgn(pgn)
    return detectOpening(game.history())
  } catch {
    return null
  }
}

export function historyResultLabel(game: HistoryGame): string {
  if (game.result === '1/2-1/2') return 'Draw'
  if (!game.result || !game.player_color) return game.result ?? 'Finished'
  const won = (game.result === '1-0' && game.player_color === 'w') || (game.result === '0-1' && game.player_color === 'b')
  return won ? 'Win' : 'Loss'
}
