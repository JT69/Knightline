import assert from 'node:assert/strict'
import test from 'node:test'
import { winsLine } from './chessUtils.ts'

test('a winner named You is written as You win', () => {
  assert.equal(winsLine('You'), 'You win')
  assert.equal(winsLine('you'), 'You win')
  assert.equal(winsLine('Pip'), 'Pip wins')
  assert.equal(winsLine('White'), 'White wins')
})
