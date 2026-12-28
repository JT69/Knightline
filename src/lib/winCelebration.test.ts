import assert from 'node:assert/strict'
import test from 'node:test'
import { Chess } from 'chess.js'
import {
  decisiveWinFromBotGame,
  decisiveWinFromOnline,
  shouldTriggerWinCelebration,
} from './winCelebration.ts'

test('checkmate, resignation, and timeout trigger a decisive win celebration', () => {
  const mate = new Chess()
  for (const san of ['f3', 'e5', 'g4', 'Qh4#']) mate.move(san)
  const mateWin = decisiveWinFromBotGame(mate, false, null, 'w')
  assert.equal(mateWin?.reason, 'checkmate')
  assert.equal(mateWin?.youWon, false)
  assert.equal(mateWin?.headline, 'Black wins')
  assert.equal(mateWin?.reasonLabel, 'Checkmate')

  const resign = new Chess()
  resign.move('e4')
  const resignWin = decisiveWinFromBotGame(resign, true, null, 'w')
  assert.equal(resignWin?.reason, 'resign')
  assert.equal(resignWin?.youWon, false)
  assert.equal(resignWin?.headline, 'Black wins')

  // Bot games only flag the human resigning — the player always lost.
  const youResign = decisiveWinFromBotGame(resign, true, null, 'b')
  assert.equal(youResign?.youWon, false)
  assert.equal(youResign?.headline, 'White wins')

  const timeout = decisiveWinFromBotGame(new Chess(), false, 'w', 'b')
  assert.equal(timeout?.reason, 'timeout')
  assert.equal(timeout?.youWon, true)
  assert.equal(timeout?.reasonLabel, 'Time')
})

test('draws and unfinished games do not trigger a win celebration', () => {
  const game = new Chess()
  assert.equal(decisiveWinFromBotGame(game, false, null, 'w'), null)
  assert.equal(decisiveWinFromBotGame(game, false, 'draw', 'w'), null)

  const draw = new Chess('7k/8/6K1/8/8/8/8/8 w - - 0 1')
  assert.equal(decisiveWinFromBotGame(draw, false, null, 'w'), null)

  assert.equal(
    decisiveWinFromOnline({
      result: '1/2-1/2',
      resultReason: 'stalemate',
      seat: 'w',
      whiteName: 'You',
      blackName: 'Pip',
    }),
    null,
  )
})

test('online decisive wins celebrate once per live finished game key', () => {
  const content = decisiveWinFromOnline({
    result: '1-0',
    resultReason: 'checkmate',
    seat: 'w',
    whiteName: 'You',
    blackName: 'Pip',
  })
  assert.equal(content?.headline, 'You win!')
  assert.equal(content?.reason, 'checkmate')

  const key = 'ROOM1:finished:1-0'
  assert.equal(
    shouldTriggerWinCelebration({
      content,
      moveCount: 12,
      historyView: false,
      liveSession: true,
      gameKey: key,
      alreadyShownKey: null,
    }),
    true,
  )
  assert.equal(
    shouldTriggerWinCelebration({
      content,
      moveCount: 12,
      historyView: false,
      liveSession: true,
      gameKey: key,
      alreadyShownKey: key,
    }),
    false,
  )
})

test('history loads and empty games never start the live win animation', () => {
  const mate = new Chess()
  for (const san of ['f3', 'e5', 'g4', 'Qh4#']) mate.move(san)
  const content = decisiveWinFromBotGame(mate, false, null, 'b')
  assert.ok(content)

  assert.equal(
    shouldTriggerWinCelebration({
      content,
      moveCount: 4,
      historyView: true,
      liveSession: true,
      gameKey: 'hist',
      alreadyShownKey: null,
    }),
    false,
  )
  assert.equal(
    shouldTriggerWinCelebration({
      content,
      moveCount: 0,
      historyView: false,
      liveSession: true,
      gameKey: 'empty',
      alreadyShownKey: null,
    }),
    false,
  )
  assert.equal(
    shouldTriggerWinCelebration({
      content,
      moveCount: 4,
      historyView: false,
      liveSession: false,
      gameKey: 'restored',
      alreadyShownKey: null,
    }),
    false,
  )
})

test('a new game key can celebrate again after a reset', () => {
  const content = decisiveWinFromBotGame(new Chess(), true, null, 'w')
  assert.ok(content)
  assert.equal(
    shouldTriggerWinCelebration({
      content,
      moveCount: 2,
      historyView: false,
      liveSession: true,
      gameKey: 'game-a',
      alreadyShownKey: 'game-a',
    }),
    false,
  )
  assert.equal(
    shouldTriggerWinCelebration({
      content,
      moveCount: 2,
      historyView: false,
      liveSession: true,
      gameKey: 'game-b',
      alreadyShownKey: null,
    }),
    true,
  )
})
