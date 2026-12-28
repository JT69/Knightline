import { Chess } from 'chess.js'
import { clampElo, MAX_ELO, MIN_ELO } from './difficulty'

/** Minimum total pause from the start of an AI turn before the move lands. */
export const AI_MOVE_MIN_DELAY_MS = 2000

/** Soft upper bound so complex middlegames feel thoughtful without dragging. */
export const AI_MOVE_MAX_DELAY_MS = 5200

export type AiMoveDelaySignals = {
  elo: number
  legalMoveCount: number
  captureMoveCount: number
  checkMoveCount: number
  isInCheck: boolean
  pieceCount: number
  searchDepth: number | null
  engineElapsedMs: number
  movetimeBudgetMs: number
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.min(1, Math.max(0, value))
}

/**
 * Target pause (ms) from when the AI starts thinking until the move is applied.
 * Always at least {@link AI_MOVE_MIN_DELAY_MS}; scales up with position complexity
 * and processing effort toward {@link AI_MOVE_MAX_DELAY_MS}.
 */
export function computeAiMoveDelayMs(signals: AiMoveDelaySignals): number {
  const branch = clamp01((signals.legalMoveCount - 8) / 40)

  const tacticsRaw =
    (signals.captureMoveCount + signals.checkMoveCount * 1.5) / 12 +
    (signals.isInCheck ? 0.25 : 0)
  const tactics = clamp01(tacticsRaw)

  // Middlegame density peaks with many pieces still on the board.
  const pieces = Math.max(0, signals.pieceCount)
  const midgame =
    pieces <= 10 ? 0.12 : pieces >= 30 ? 0.55 : clamp01((pieces - 10) / 18)

  const position = clamp01(0.35 * branch + 0.4 * tactics + 0.25 * midgame)

  const eloT = clamp01((clampElo(signals.elo) - MIN_ELO) / (MAX_ELO - MIN_ELO))
  const depthT =
    signals.searchDepth != null ? clamp01(signals.searchDepth / 18) : eloT
  const budget = Math.max(1, signals.movetimeBudgetMs)
  const effortRatio = clamp01(signals.engineElapsedMs / budget)
  const effort = clamp01(0.35 * eloT + 0.35 * depthT + 0.3 * effortRatio)

  // ~2.0s simple openings → ~4.5–5.2s busy middlegames with a strong bot.
  const extra = Math.round(position * 2200 + effort * 1000)
  return Math.min(
    AI_MOVE_MAX_DELAY_MS,
    Math.max(AI_MOVE_MIN_DELAY_MS, AI_MOVE_MIN_DELAY_MS + extra),
  )
}

/** How long to wait after the engine returns so the total pause hits `targetDelayMs`. */
export function computeRemainingAiDelayMs(
  targetDelayMs: number,
  elapsedMs: number,
): number {
  const target = Math.max(0, Math.round(targetDelayMs))
  const elapsed = Math.max(0, Math.round(elapsedMs))
  return Math.max(0, target - elapsed)
}

export function countPieces(game: Chess): number {
  let count = 0
  for (const row of game.board()) {
    for (const cell of row) {
      if (cell) count += 1
    }
  }
  return count
}

/** Gather delay signals from the position the AI is about to move from. */
export function aiMoveDelaySignalsFromGame(
  game: Chess,
  opts: {
    elo: number
    engineElapsedMs: number
    movetimeBudgetMs: number
    searchDepth: number | null
  },
): AiMoveDelaySignals {
  const legal = game.moves({ verbose: true })
  let captureMoveCount = 0
  let checkMoveCount = 0
  for (const move of legal) {
    if (move.captured) captureMoveCount += 1
    if (move.san.includes('+') || move.san.includes('#')) checkMoveCount += 1
  }

  return {
    elo: opts.elo,
    legalMoveCount: legal.length,
    captureMoveCount,
    checkMoveCount,
    isInCheck: game.isCheck(),
    pieceCount: countPieces(game),
    searchDepth: opts.searchDepth,
    engineElapsedMs: opts.engineElapsedMs,
    movetimeBudgetMs: opts.movetimeBudgetMs,
  }
}
