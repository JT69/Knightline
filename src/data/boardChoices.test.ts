import assert from 'node:assert/strict'
import test from 'node:test'
import { BOARD_CHOICES } from './boardChoices.ts'
import { CRYSTAL_ENABLED, DEFAULT_BOARD_VIEW } from '../lib/boardView.ts'

test('the board picker offers Crystal while the release switch is on', () => {
  assert.equal(CRYSTAL_ENABLED, true)
  assert.deepEqual(
    BOARD_CHOICES.map((choice) => choice.id),
    ['3d', 'ebony', 'crystal', 'jade', 'flat'],
  )
  assert.deepEqual(
    BOARD_CHOICES.map((choice) => choice.name),
    ['3D Day Marble', 'Ebony and Ivory', 'Crystal', 'Green Jade', 'Flat board'],
  )
  assert.equal(
    BOARD_CHOICES.some((choice) => choice.id === 'jade' && choice.name === 'Green Jade' && choice.thumb.includes('thumb-jade')),
    true,
  )
  assert.equal(
    BOARD_CHOICES.some((choice) => choice.id === 'crystal' && choice.thumb.includes('thumb-crystal')),
    true,
  )
  assert.equal(DEFAULT_BOARD_VIEW, '3d')
  for (const choice of BOARD_CHOICES) {
    assert.match(choice.thumb, /\/boards\/thumb-/)
  }
})
