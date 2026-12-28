import assert from 'node:assert/strict'
import test from 'node:test'
import { Chess } from 'chess.js'
import {
  AI_MOVE_MAX_DELAY_MS,
  AI_MOVE_MIN_DELAY_MS,
  aiMoveDelaySignalsFromGame,
  computeAiMoveDelayMs,
  computeRemainingAiDelayMs,
  type AiMoveDelaySignals,
} from './aiMoveDelay.ts'

const simpleOpening: AiMoveDelaySignals = {
  elo: 800,
  legalMoveCount: 20,
  captureMoveCount: 0,
  checkMoveCount: 0,
  isInCheck: false,
  pieceCount: 32,
  searchDepth: 4,
  engineElapsedMs: 40,
  movetimeBudgetMs: 200,
}

const complexMiddlegame: AiMoveDelaySignals = {
  elo: 2200,
  legalMoveCount: 42,
  captureMoveCount: 10,
  checkMoveCount: 6,
  isInCheck: true,
  pieceCount: 26,
  searchDepth: 16,
  engineElapsedMs: 900,
  movetimeBudgetMs: 1000,
}

test('AI move delay is never below the 2 second minimum', () => {
  const tiny: AiMoveDelaySignals = {
    elo: 400,
    legalMoveCount: 1,
    captureMoveCount: 0,
    checkMoveCount: 0,
    isInCheck: false,
    pieceCount: 3,
    searchDepth: 1,
    engineElapsedMs: 1,
    movetimeBudgetMs: 60,
  }
  const tinyDelay = computeAiMoveDelayMs(tiny)
  assert.ok(tinyDelay >= AI_MOVE_MIN_DELAY_MS)
  assert.ok(tinyDelay < AI_MOVE_MIN_DELAY_MS + 200)
  assert.ok(computeAiMoveDelayMs(simpleOpening) >= AI_MOVE_MIN_DELAY_MS)
  assert.ok(computeAiMoveDelayMs(complexMiddlegame) >= AI_MOVE_MIN_DELAY_MS)
})

test('more complex positions and higher effort yield a longer delay within the cap', () => {
  const simple = computeAiMoveDelayMs(simpleOpening)
  const complex = computeAiMoveDelayMs(complexMiddlegame)
  assert.ok(simple >= AI_MOVE_MIN_DELAY_MS)
  assert.ok(complex > simple)
  assert.ok(complex <= AI_MOVE_MAX_DELAY_MS)
  assert.ok(complex >= 4500)
  assert.ok(simple <= 3500)
})

test('remaining wait is zero when the engine already used the full target pause', () => {
  const target = computeAiMoveDelayMs(complexMiddlegame)
  assert.equal(computeRemainingAiDelayMs(target, target), 0)
  assert.equal(computeRemainingAiDelayMs(target, target + 500), 0)
  assert.equal(computeRemainingAiDelayMs(2000, 500), 1500)
  assert.equal(computeRemainingAiDelayMs(2000, 0), 2000)
})

test('signals from a quiet opening stay simpler than a tactical middlegame fen', () => {
  const start = new Chess()
  const quiet = aiMoveDelaySignalsFromGame(start, {
    elo: 1200,
    engineElapsedMs: 80,
    movetimeBudgetMs: 400,
    searchDepth: 8,
  })

  // Sicilian-ish middlegame with many pieces and open lines.
  const busy = new Chess(
    'r1bq1rk1/pp2ppbp/2np1np1/2p5/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 4 8',
  )
  const tactical = aiMoveDelaySignalsFromGame(busy, {
    elo: 2000,
    engineElapsedMs: 700,
    movetimeBudgetMs: 900,
    searchDepth: 14,
  })

  assert.ok(quiet.legalMoveCount > 0)
  assert.ok(tactical.captureMoveCount + tactical.checkMoveCount > quiet.captureMoveCount)
  assert.ok(computeAiMoveDelayMs(tactical) > computeAiMoveDelayMs(quiet))
})
