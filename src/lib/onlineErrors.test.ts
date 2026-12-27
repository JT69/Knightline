import assert from 'node:assert/strict'
import test from 'node:test'
import { capacityLabel, friendlyOnlineError, ROOM_FULL_MESSAGE } from './onlineErrors.ts'

test('the full-room error stays the friendly capacity message', () => {
  assert.equal(
    friendlyOnlineError(new Error('The online room is full. Try again shortly or play a bot.'), 'Could not create the game'),
    ROOM_FULL_MESSAGE,
  )
  assert.equal(friendlyOnlineError(new Error('duplicate key'), 'Could not create the game'), 'duplicate key')
  assert.equal(friendlyOnlineError('nope', 'Could not join the game'), 'nope')
})

test('a database error object still shows the full-room message', () => {
  assert.equal(
    friendlyOnlineError({ message: 'The online room is full. Try again shortly or play a bot.' }, 'Could not create the game'),
    ROOM_FULL_MESSAGE,
  )
})

test('players online are shown against the cap of 10', () => {
  assert.equal(capacityLabel(0), '0/10')
  assert.equal(capacityLabel(10), '10/10')
  assert.equal(capacityLabel(14), '10/10')
  assert.equal(capacityLabel(-2), '0/10')
})
