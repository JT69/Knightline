import assert from 'node:assert/strict'
import test from 'node:test'
import { BOARD_CHOICES } from './boardChoices.ts'
import { CRYSTAL_ENABLED, DEFAULT_BOARD_VIEW } from '../lib/boardView.ts'

test('the board picker hides Crystal until the release switch is on', () => {
  assert.equal(CRYSTAL_ENABLED, false)
  assert.deepEqual(
    BOARD_CHOICES.map((choice) => choice.id),
    ['3d', 'ebony', 'flat'],
  )
  assert.deepEqual(
    BOARD_CHOICES.map((choice) => choice.name),
    ['3D Day Marble', 'Ebony and Ivory', 'Flat board'],
  )
  assert.equal(
    BOARD_CHOICES.some((choice) => choice.id === 'crystal' || choice.thumb.includes('thumb-crystal')),
    false,
  )
  assert.equal(DEFAULT_BOARD_VIEW, '3d')
  for (const choice of BOARD_CHOICES) {
    assert.match(choice.thumb, /\/boards\/thumb-/)
  }
})
