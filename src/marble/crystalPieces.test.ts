import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { auditCrystalMesh, crystalKnightGeometry, crystalPieceGeometry, crystalTriangleCount } from './crystalGeometry.ts'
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

function assertSolid(geometry: THREE.BufferGeometry, label: string) {
  assert.equal(geometry.index, null, label)
  const audit = auditCrystalMesh(geometry)
  assert.equal(audit.openEdges, 0, `${label} has open edges`)
  assert.equal(audit.oddEdges, 0, `${label} has edges shared by more than two faces`)
  assert.ok(audit.volume > 0.01, `${label} volume ${audit.volume}`)
  const normal = geometry.getAttribute('normal')
  assert.ok(normal)
  for (let face = 0; face < Math.min(16, audit.triangles); face++) {
    const i = face * 3
    assert.equal(normal.getX(i), normal.getX(i + 1))
    assert.equal(normal.getY(i), normal.getY(i + 2))
  }
  geometry.computeBoundingBox()
  const box = geometry.boundingBox
  assert.ok(box)
  assert.ok(box.min.y >= -1e-5)
  return box.max.y - box.min.y
}

test('cut crystal lathe pieces stay flat-shaded, closed and Staunton-sized', () => {
  const heights: Record<'k' | 'q' | 'b' | 'r' | 'p', [number, number]> = {
    k: [1.55, 1.8],
    q: [1.42, 1.7],
    b: [1.28, 1.58],
    r: [0.96, 1.2],
    p: [0.82, 1.02],
  }
  for (const type of ['k', 'q', 'b', 'r', 'p'] as const) {
    const geometry = crystalPieceGeometry(type)
    const height = assertSolid(geometry, type)
    assert.ok(crystalTriangleCount(geometry) >= 80)
    assert.ok(crystalTriangleCount(geometry) <= 900)
    assert.ok(height > heights[type][0] && height < heights[type][1], `${type} height ${height}`)
    if (type === 'b') {
      const position = geometry.getAttribute('position')
      let cut = 0.2
      let shell = 0
      for (let i = 0; i < position.count; i++) {
        const y = position.getY(i)
        if (y < 1.22 || y > 1.36) continue
        const radius = Math.hypot(position.getX(i), position.getZ(i))
        if (position.getZ(i) > 0.04) cut = Math.min(cut, radius)
        else shell = Math.max(shell, radius)
      }
      assert.ok(shell - cut > 0.03, `bishop cut ${shell - cut}`)
    }
    geometry.dispose()
  }
})

test('cut crystal knight is a closed Staunton solid with a horse-sized face count', async () => {
  const fs = await import('node:fs')
  const gltf = JSON.parse(fs.readFileSync(new URL('../../public/marble/models/chess_set.gltf', import.meta.url), 'utf8')) as {
    meshes: Array<{ primitives: Array<{ attributes: { POSITION: number }; indices: number }> }>
    accessors: Array<{ bufferView: number; byteOffset?: number; count: number; componentType: number }>
    bufferViews: Array<{ byteOffset?: number; byteStride?: number }>
  }
  const bin = fs.readFileSync(new URL('../../public/marble/models/chess_set.bin', import.meta.url))
  for (const meshIndex of [5, 22]) {
    const prim = gltf.meshes[meshIndex].primitives[0]
    const posA = gltf.accessors[prim.attributes.POSITION]
    const posV = gltf.bufferViews[posA.bufferView]
    const posStart = (posV.byteOffset ?? 0) + (posA.byteOffset ?? 0)
    const positions = new Float32Array(posA.count * 3)
    for (let i = 0; i < posA.count; i++) {
      const offset = posStart + i * (posV.byteStride ?? 12)
      positions[i * 3] = bin.readFloatLE(offset)
      positions[i * 3 + 1] = bin.readFloatLE(offset + 4)
      positions[i * 3 + 2] = bin.readFloatLE(offset + 8)
    }
    const idxA = gltf.accessors[prim.indices]
    const idxV = gltf.bufferViews[idxA.bufferView]
    const idxStart = (idxV.byteOffset ?? 0) + (idxA.byteOffset ?? 0)
    const indices = new Uint32Array(idxA.count)
    for (let i = 0; i < idxA.count; i++) {
      indices[i] = idxA.componentType === 5123 ? bin.readUInt16LE(idxStart + i * 2) : bin.readUInt32LE(idxStart + i * 4)
    }
    const source = new THREE.BufferGeometry()
    source.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    source.setIndex(new THREE.BufferAttribute(indices, 1))
    const geometry = await crystalKnightGeometry(source, 1 / 0.057888)
    const height = assertSolid(geometry, `knight ${meshIndex}`)
    assert.ok(crystalTriangleCount(geometry) >= 200)
    assert.ok(crystalTriangleCount(geometry) <= 500)
    assert.ok(height > 1.2 && height < 1.42)
    geometry.dispose()
    source.dispose()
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
