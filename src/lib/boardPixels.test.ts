import assert from 'node:assert/strict'
import test from 'node:test'
import { boardPixelRatio } from './boardPixels.ts'

test('a phone canvas keeps the existing high and smooth density caps', () => {
  assert.equal(boardPixelRatio(390, 437, 'high', 'marble', 3), 2.5)
  assert.equal(boardPixelRatio(390, 437, 'high', 'theme', 3), 2)
  assert.equal(boardPixelRatio(390, 437, 'smooth', 'theme', 3), 1.5)
})

test('a large laptop canvas lowers density so the drawing buffer stays bounded', () => {
  const ratio = boardPixelRatio(1920, 1080, 'high', 'theme', 2)
  assert.ok(ratio < 2)
  assert.ok(1920 * 1080 * ratio * ratio <= 2560 * 1440)
  assert.equal(boardPixelRatio(1280, 720, 'high', 'theme', 2), 2)
})
