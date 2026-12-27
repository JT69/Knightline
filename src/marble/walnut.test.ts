import assert from 'node:assert/strict'
import test from 'node:test'
import { walnutCrop } from './walnut.ts'

test('walnut squares crop different windows so the grain does not repeat', () => {
  const seen = new Set<string>()
  for (let rank = 0; rank < 8; rank++) {
    for (let file = 0; file < 8; file++) {
      const crop = walnutCrop(file, rank)
      const key = `${crop.sx},${crop.sy},${crop.flip},${crop.turn}`
      assert.ok(crop.turn >= 0 && crop.turn <= 3)
      assert.equal(seen.has(key), false)
      seen.add(key)
    }
  }
  assert.equal(seen.size, 64)
})
