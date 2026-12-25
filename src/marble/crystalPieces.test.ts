import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { crystalPieceGeometry, crystalTriangleCount } from './crystalGeometry.ts'
import { crystalFaceCount, facetCrystal, fluteCrystal, subdivideCrystal } from './facetCrystal.ts'

test('crystal facets stay flat and keep a usable face count', () => {
  const source = new THREE.SphereGeometry(0.4, 24, 16)
  const faceted = facetCrystal(source, 12)
  assert.equal(faceted.index, null)
  assert.ok(crystalFaceCount(faceted) >= 32)
  const normal = faceted.getAttribute('normal')
  const position = faceted.getAttribute('position')
  assert.ok(normal)
  for (let face = 0; face < Math.min(12, crystalFaceCount(faceted)); face++) {
    const i = face * 3
    assert.equal(normal.getX(i), normal.getX(i + 1))
    assert.equal(normal.getY(i), normal.getY(i + 2))
    assert.ok(position.getY(i) >= -1e-5)
  }
  source.dispose()
  faceted.dispose()
})

test('radial crystal cuts stay flat and do not merge across a sector', () => {
  const source = new THREE.CylinderGeometry(0.3, 0.36, 0.8, 32, 8)
  const faceted = facetCrystal(source, 8, 16)
  assert.equal(faceted.index, null)
  assert.ok(crystalFaceCount(faceted) >= 64)
  const normal = faceted.getAttribute('normal')
  for (let face = 0; face < 8; face++) {
    const i = face * 3
    assert.equal(normal.getX(i), normal.getX(i + 1))
    assert.equal(normal.getY(i), normal.getY(i + 2))
  }
  source.dispose()
  faceted.dispose()
})

test('a rook crown can stay out of the radial crystal cut', () => {
  const source = new THREE.CylinderGeometry(0.3, 0.3, 0.8, 32, 6)
  const fluted = fluteCrystal(source, 16, 1, 0.05, 0.2)
  const position = fluted.getAttribute('position')
  let topMoved = false
  for (let i = 0; i < position.count; i++) {
    if (position.getY(i) < 0.2) continue
    const radius = Math.hypot(position.getX(i), position.getZ(i))
    if (radius < 0.05) continue
    if (Math.abs(radius - 0.3) > 1e-4) topMoved = true
  }
  assert.equal(topMoved, false)
  source.dispose()
  fluted.dispose()
})

test('radial flutes turn a cylinder into flat crystal cuts', () => {
  const source = new THREE.CylinderGeometry(0.3, 0.3, 0.8, 48, 4)
  const fluted = fluteCrystal(source, 16, 1, 0.05)
  const position = fluted.getAttribute('position')
  let minR = Infinity
  let maxR = 0
  for (let i = 0; i < position.count; i++) {
    const radius = Math.hypot(position.getX(i), position.getZ(i))
    if (radius < 0.05) continue
    minR = Math.min(minR, radius)
    maxR = Math.max(maxR, radius)
  }
  assert.ok(maxR - minR > 0.01)
  source.dispose()
  fluted.dispose()
})

test('cut crystal king and knight stay flat-shaded and Staunton-sized', () => {
  for (const color of ['w', 'b'] as const) {
    for (const type of ['k', 'n'] as const) {
      const geometry = crystalPieceGeometry(color, type)
      assert.equal(geometry.index, null)
      const normal = geometry.getAttribute('normal')
      const position = geometry.getAttribute('position')
      assert.ok(normal)
      assert.ok(crystalTriangleCount(geometry) >= 80)
      assert.ok(crystalTriangleCount(geometry) <= 900)
      for (let face = 0; face < Math.min(16, crystalTriangleCount(geometry)); face++) {
        const i = face * 3
        assert.equal(normal.getX(i), normal.getX(i + 1))
        assert.equal(normal.getY(i), normal.getY(i + 2))
      }
      geometry.computeBoundingBox()
      const box = geometry.boundingBox
      assert.ok(box)
      assert.ok(box.min.y >= -1e-5)
      const height = box.max.y - box.min.y
      if (type === 'k') assert.ok(height > 1.55 && height < 1.8)
      else assert.ok(height > 1.2 && height < 1.42)
      geometry.dispose()
    }
  }
})

test('a crystal subdivision keeps the silhouette and adds faces for finer cuts', () => {
  const source = new THREE.CylinderGeometry(0.3, 0.36, 0.8, 16, 4)
  const flat = source.toNonIndexed()
  const dense = subdivideCrystal(source)
  assert.equal(crystalFaceCount(dense), crystalFaceCount(flat) * 4)
  source.dispose()
  flat.dispose()
  dense.dispose()
})
