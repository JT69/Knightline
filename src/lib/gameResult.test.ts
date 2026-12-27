import assert from 'node:assert/strict'
import test from 'node:test'
import { Chess } from 'chess.js'
import { botGameResult } from './gameResult.ts'
import { historyResultLabel, openingFromPgn, pgnFromSans } from './historyFormat.ts'

test('a resigned bot game is stored as a loss for the player', () => {
  const game = new Chess()
  game.move('e4')
  assert.deepEqual(botGameResult(game, true, null, 'w'), { result: '0-1', reason: 'resign' })
})

test('fool mate is stored as a black win', () => {
  const game = new Chess()
  for (const san of ['f3', 'e5', 'g4', 'Qh4#']) game.move(san)
  assert.deepEqual(botGameResult(game, false, null, 'w'), { result: '0-1', reason: 'checkmate' })
})

test('history labels use the saved colour and opening', () => {
  assert.equal(
    historyResultLabel({
      code: 'ABC123',
      result: '0-1',
      result_reason: 'checkmate',
      pgn: '',
      opponent_name: 'Pip',
      played_at: '',
      kind: 'online',
      move_count: 4,
      opening: null,
      player_color: 'b',
    }),
    'Win',
  )
  assert.equal(openingFromPgn('1. e4 c5'), 'Sicilian Defence')
})

test('a saved online PGN keeps every move, not only the last one', () => {
  const pgn = pgnFromSans(['f3', 'e5', 'g4', 'Qh4#'])
  assert.match(pgn, /1\. f3 e5 2\. g4 Qh4#/)
  assert.equal(openingFromPgn(pgn), null)
})
