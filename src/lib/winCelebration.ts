import type { Chess, Color } from 'chess.js'
import type { TimeoutResult } from '../types'
import { botGameResult } from './gameResult'
import { winsLine } from './chessUtils'

/** Banner stays up briefly, then fades so review is unblocked. */
export const WIN_CELEBRATION_AUTO_MS = 2400

/** Open Game Review after the celebration lands (unless the user clicks Review sooner). */
export const WIN_CELEBRATION_REVIEW_DELAY_MS = 1400

export type WinReason = 'checkmate' | 'resign' | 'timeout'

export type WinCelebrationContent = {
  headline: string
  reasonLabel: string
  reason: WinReason
  winnerColor: Color
  youWon: boolean
}

const REASON_LABEL: Record<WinReason, string> = {
  checkmate: 'Checkmate',
  resign: 'Resignation',
  timeout: 'Time',
}

function headlineFor(winnerColor: Color, youWon: boolean, winnerName?: string): string {
  if (youWon) return 'You win!'
  if (winnerName && winnerName.trim() && winnerName.trim().toLowerCase() !== 'you') {
    return winsLine(winnerName.trim())
  }
  return winnerColor === 'w' ? 'White wins' : 'Black wins'
}

function contentFromResult(
  result: '1-0' | '0-1',
  reason: WinReason,
  playerColor: Color | null,
  winnerName?: string,
): WinCelebrationContent {
  const winnerColor: Color = result === '1-0' ? 'w' : 'b'
  const youWon = playerColor !== null && playerColor === winnerColor
  return {
    headline: headlineFor(winnerColor, youWon, winnerName),
    reasonLabel: REASON_LABEL[reason],
    reason,
    winnerColor,
    youWon,
  }
}

/** Decisive live wins only — draws and unfinished games return null. */
export function decisiveWinFromBotGame(
  game: Chess,
  resigned: boolean,
  timeout: TimeoutResult | null,
  playerColor: Color,
): WinCelebrationContent | null {
  const saved = botGameResult(game, resigned, timeout, playerColor)
  if (saved.result !== '1-0' && saved.result !== '0-1') return null
  if (saved.reason !== 'checkmate' && saved.reason !== 'resign' && saved.reason !== 'timeout') {
    return null
  }
  return contentFromResult(saved.result, saved.reason, playerColor)
}

/** Decisive online finishes only — draws / abandoned / missing results return null. */
export function decisiveWinFromOnline(input: {
  result: '1-0' | '0-1' | '1/2-1/2' | null
  resultReason: string | null
  seat: 'w' | 'b' | 'spectator'
  whiteName: string
  blackName: string
}): WinCelebrationContent | null {
  if (input.result !== '1-0' && input.result !== '0-1') return null
  const reason =
    input.resultReason === 'checkmate' || input.resultReason === 'resign' || input.resultReason === 'timeout'
      ? input.resultReason
      : null
  if (!reason) return null
  const winnerColor: Color = input.result === '1-0' ? 'w' : 'b'
  const playerColor = input.seat === 'spectator' ? null : input.seat
  const winnerName = winnerColor === 'w' ? input.whiteName : input.blackName
  return contentFromResult(input.result, reason, playerColor, winnerName)
}

/**
 * One-shot gate for the live win banner + auto-review.
 * Historical games, empty games, and repeats of the same finished key are skipped.
 */
export function shouldTriggerWinCelebration(input: {
  content: WinCelebrationContent | null
  moveCount: number
  historyView: boolean
  liveSession: boolean
  gameKey: string
  alreadyShownKey: string | null
}): boolean {
  if (!input.liveSession || input.historyView) return false
  if (!input.content || input.moveCount <= 0) return false
  if (!input.gameKey) return false
  if (input.alreadyShownKey === input.gameKey) return false
  return true
}
