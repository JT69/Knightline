import assert from 'node:assert/strict'
import test from 'node:test'
import { hintForPosition, hintResultIsCurrent, type HintMark } from './hint.ts'

const start = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const afterMove = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'
const afterReply = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2'
const hint: HintMark = { fen: start, startSquare: 'e2', endSquare: 'e4', color: '#e0b33a' }

test('a hint stays visible only for the position it was calculated for', () => {
  assert.deepEqual(hintForPosition(hint, start, true), hint)
  assert.equal(hintForPosition(hint, afterMove, true), null)
  assert.equal(hintForPosition(hint, start, false), null)
})

test('a hint disappears after any move and stays gone after the reply', () => {
  let shown = hintForPosition(hint, start, true)
  assert.equal(shown?.endSquare, 'e4')

  shown = hintForPosition(hint, afterMove, true)
  assert.equal(shown, null)

  shown = hintForPosition(hint, afterReply, true)
  assert.equal(shown, null)
})

test('a hint calculated for an earlier position is ignored after a move', () => {
  assert.equal(hintResultIsCurrent(start, start, 3, 3), true)
  assert.equal(hintResultIsCurrent(start, afterMove, 3, 3), false)
  assert.equal(hintResultIsCurrent(start, start, 3, 4), false)
})

test('a hint still being calculated must not appear after the position changes', () => {
  const requestId = 4
  assert.equal(hintResultIsCurrent(start, afterMove, requestId, requestId), false)
  assert.equal(hintResultIsCurrent(start, afterReply, requestId, requestId + 1), false)
})

test('undo, a new game, a rematch, or a changed resume does not revive the previous hint', () => {
  const cleared: HintMark | null = null
  assert.equal(hintForPosition(cleared, start, true), null)
  assert.equal(hintForPosition(hint, afterMove, true), null)
  assert.equal(hintForPosition(hint, start, false), null)
  assert.equal(hintResultIsCurrent(start, afterMove, 1, 2), false)
  assert.equal(hintResultIsCurrent(start, start, 1, 2), false)
})

test('a new hint request still works on the next turn', () => {
  const nextHint: HintMark = { fen: afterReply, startSquare: 'g1', endSquare: 'f3', color: '#e0b33a' }
  assert.equal(hintForPosition(hint, afterReply, true), null)
  assert.deepEqual(hintForPosition(nextHint, afterReply, true), nextHint)
})
