import type { Color } from 'chess.js'
import type { EngineScore, MoveQuality } from '../types'

export type ReviewedMove = {
  ply: number
  san: string
  uci: string
  color: Color
  label: MoveQuality
  cpl: number
  accuracy: number
  evalWhite: number
  bestUci: string | null
}

export function betterMoveUci(move: ReviewedMove): string | null {
  if (!move.bestUci) return null
  if (move.bestUci.slice(0, 4) === move.uci.slice(0, 4) && (move.bestUci[4] ?? '') === (move.uci[4] ?? '')) {
    return null
  }
  return move.bestUci
}

export type ReviewSummary = {
  moves: ReviewedMove[]
  whiteAccuracy: number | null
  blackAccuracy: number | null
  counts: Record<MoveQuality, number>
}

const LABELS: MoveQuality[] = ['Book', 'Best', 'Good', 'Inaccuracy', 'Mistake', 'Blunder']

export function scoreToCp(score: EngineScore): number {
  if (score.mate !== null && score.mate !== 0) {
    const sign = score.mate > 0 ? 1 : -1
    return sign * (10000 - Math.min(40, Math.abs(score.mate)) * 20)
  }
  return score.cp ?? 0
}

// Lichess win-percent curve. Chess.com's accuracy formula is proprietary, so
// Knightline uses this published conversion from centipawns to winning chances.
function winPercent(cp: number): number {
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1)
}

export function moveAccuracy(beforeCp: number, afterCp: number, color: Color): number {
  const before = color === 'w' ? beforeCp : -beforeCp
  const after = color === 'w' ? afterCp : -afterCp
  const delta = Math.max(0, winPercent(before) - winPercent(after))
  const value = 103.1668100711649 * Math.exp(-0.04354415386753951 * delta) - 3.166924740191411
  return Math.max(0, Math.min(100, value))
}

export function classifyMove(args: {
  color: Color
  playedUci: string
  bestUci: string | null
  before: EngineScore
  after: EngineScore
  inBook: boolean
}): { label: MoveQuality; cpl: number; accuracy: number } {
  const beforeCp = scoreToCp(args.before)
  const afterCp = scoreToCp(args.after)
  const moverBefore = args.color === 'w' ? beforeCp : -beforeCp
  const moverAfter = args.color === 'w' ? afterCp : -afterCp
  const cpl = Math.max(0, Math.round(moverBefore - moverAfter))
  const accuracy = moveAccuracy(beforeCp, afterCp, args.color)
  const same = args.bestUci !== null && args.playedUci.slice(0, 4) === args.bestUci.slice(0, 4)

  let label: MoveQuality
  if (args.inBook && cpl < 200) label = 'Book'
  else if (same || cpl <= 15) label = 'Best'
  else if (cpl <= 50) label = 'Good'
  else if (cpl <= 100) label = 'Inaccuracy'
  else if (cpl <= 250) label = 'Mistake'
  else label = 'Blunder'

  return { label, cpl, accuracy }
}

export function summarize(moves: ReviewedMove[]): ReviewSummary {
  const counts = Object.fromEntries(LABELS.map((label) => [label, 0])) as Record<MoveQuality, number>
  const buckets: Record<Color, number[]> = { w: [], b: [] }
  for (const move of moves) {
    counts[move.label] += 1
    buckets[move.color].push(move.accuracy)
  }
  const average = (values: number[]) =>
    values.length === 0 ? null : Math.round(values.reduce((sum, value) => sum + value, 0) / values.length)
  return {
    moves,
    whiteAccuracy: average(buckets.w),
    blackAccuracy: average(buckets.b),
    counts,
  }
}

export function graphPoint(cp: number): number {
  const pawns = Math.max(-6, Math.min(6, cp / 100))
  return pawns
}

export function terminalScore(game: {
  isCheckmate: () => boolean
  isDraw: () => boolean
  turn: () => Color
}): EngineScore | null {
  if (game.isCheckmate()) {
    return { cp: null, mate: game.turn() === 'w' ? -1 : 1, depth: null }
  }
  if (game.isDraw()) return { cp: 0, mate: null, depth: null }
  return null
}
