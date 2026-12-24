import assert from 'node:assert/strict'
import test from 'node:test'
import { BOARD_CHOICES } from './boardChoices.ts'
import { DEFAULT_BOARD_VIEW } from '../lib/boardView.ts'

test('the board picker offers Day Marble, Ebony and Ivory, Crystal, and Flat', () => {
  assert.deepEqual(
    BOARD_CHOICES.map((choice) => choice.id),
    ['3d', 'ebony', 'crystal', 'flat'],
  )
  assert.deepEqual(
    BOARD_CHOICES.map((choice) => choice.name),
    ['3D Day Marble', 'Ebony and Ivory', 'Crystal', 'Flat board'],
  )
  assert.equal(DEFAULT_BOARD_VIEW, '3d')
  for (const choice of BOARD_CHOICES) {
    assert.match(choice.thumb, /\/boards\/thumb-/)
  }
})
