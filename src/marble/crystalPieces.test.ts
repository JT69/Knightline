import assert from 'node:assert/strict'
import test from 'node:test'
import { createCrystalGeometry, crystalFaceCount } from './crystalPieces.ts'

test('crystal pieces are built from flat faces rather than smooth blobs', () => {
  for (const type of ['p', 'r', 'n', 'b', 'q', 'k'] as const) {
    const geometry = createCrystalGeometry(type)
    assert.equal(geometry.index, null)
    assert.ok(crystalFaceCount(geometry) >= 32)
    const normal = geometry.getAttribute('normal')
    assert.ok(normal)
    geometry.dispose()
  }
})
