import assert from 'node:assert/strict'
import test from 'node:test'
import { marbleCoordinateLayout } from './board.ts'

test('Day Marble paints White coordinates upside down on the canvas so they land upright', () => {
  const a1 = marbleCoordinateLayout('white', 0, 0)
  assert.equal(a1.flip, true)
  assert.equal(a1.rank, true)
  assert.equal(a1.file, true)

  const h1 = marbleCoordinateLayout('white', 7, 0)
  assert.equal(h1.rank, true)
  assert.equal(h1.file, false)

  const a8 = marbleCoordinateLayout('white', 0, 7)
  assert.equal(a8.rank, false)
  assert.equal(a8.file, true)

  const e4 = marbleCoordinateLayout('white', 4, 3)
  assert.equal(e4.rank, false)
  assert.equal(e4.file, false)
})

test('Day Marble leaves Black coordinates unflipped and places them on the far edges', () => {
  const h8 = marbleCoordinateLayout('black', 7, 7)
  assert.equal(h8.flip, false)
  assert.equal(h8.rank, true)
  assert.equal(h8.file, true)

  const a8 = marbleCoordinateLayout('black', 0, 7)
  assert.equal(a8.rank, true)
  assert.equal(a8.file, false)

  const h1 = marbleCoordinateLayout('black', 7, 0)
  assert.equal(h1.rank, false)
  assert.equal(h1.file, true)

  const e4 = marbleCoordinateLayout('black', 4, 3)
  assert.equal(e4.rank, false)
  assert.equal(e4.file, false)
})
