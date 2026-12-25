import * as THREE from 'three'
import { SimplifyModifier } from 'three/addons/modifiers/SimplifyModifier.js'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'

const SIDES = 9
const KNIGHT_TRIANGLES = 360

type Ring = {
  y: number
  r: number
  /** Rotate this ring by half a side so the band reads as diamond cuts. */
  twist?: boolean
}

class FacetBuilder {
  readonly positions: number[] = []

  tri(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) {
    this.positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z)
  }

  quad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3) {
    this.tri(a, b, c)
    this.tri(a, c, d)
  }
}

function ringPoint(ring: Ring, side: number, sides: number): THREE.Vector3 {
  // side and side + sides must be the same vertex, or the lathe seam stays open.
  const index = ((side % sides) + sides) % sides
  const turn = ((index + (ring.twist ? 0.5 : 0)) / sides) * Math.PI * 2
  return new THREE.Vector3(Math.sin(turn) * ring.r, ring.y, Math.cos(turn) * ring.r)
}

function addLathe(builder: FacetBuilder, rings: Ring[], sides = SIDES) {
  for (let i = 0; i < rings.length - 1; i++) {
    const lower = rings[i]
    const upper = rings[i + 1]
    for (let side = 0; side < sides; side++) {
      const a = ringPoint(lower, side, sides)
      const b = ringPoint(lower, side + 1, sides)
      const c = ringPoint(upper, side + 1, sides)
      const d = ringPoint(upper, side, sides)
      // Outward winding: lower edge, then up the side.
      builder.quad(a, b, c, d)
    }
  }
  const bottom = rings[0]
  const top = rings[rings.length - 1]
  const bottomCenter = new THREE.Vector3(0, bottom.y, 0)
  const topCenter = new THREE.Vector3(0, top.y, 0)
  for (let side = 0; side < sides; side++) {
    builder.tri(bottomCenter, ringPoint(bottom, side, sides), ringPoint(bottom, side + 1, sides))
    if (top.r > 0.004) builder.tri(topCenter, ringPoint(top, side + 1, sides), ringPoint(top, side, sides))
  }
}

function addBox(
  builder: FacetBuilder,
  cx: number,
  cy: number,
  cz: number,
  sx: number,
  sy: number,
  sz: number,
) {
  const hx = sx / 2
  const hy = sy / 2
  const hz = sz / 2
  const p = (x: number, y: number, z: number) => new THREE.Vector3(cx + x, cy + y, cz + z)
  const faces: Array<[THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3]> = [
    [p(-hx, -hy, hz), p(hx, -hy, hz), p(hx, hy, hz), p(-hx, hy, hz)],
    [p(hx, -hy, -hz), p(-hx, -hy, -hz), p(-hx, hy, -hz), p(hx, hy, -hz)],
    [p(-hx, hy, hz), p(hx, hy, hz), p(hx, hy, -hz), p(-hx, hy, -hz)],
    [p(-hx, -hy, -hz), p(hx, -hy, -hz), p(hx, -hy, hz), p(-hx, -hy, hz)],
    [p(hx, -hy, hz), p(hx, -hy, -hz), p(hx, hy, -hz), p(hx, hy, hz)],
    [p(-hx, -hy, -hz), p(-hx, -hy, hz), p(-hx, hy, hz), p(-hx, hy, -hz)],
  ]
  for (const [a, b, c, d] of faces) builder.quad(a, b, c, d)
}

function faceNormal(positions: Float32Array, i: number, target: THREE.Vector3) {
  const ax = positions[i]
  const ay = positions[i + 1]
  const az = positions[i + 2]
  const bx = positions[i + 3]
  const by = positions[i + 4]
  const bz = positions[i + 5]
  const cx = positions[i + 6]
  const cy = positions[i + 7]
  const cz = positions[i + 8]
  target.set(
    (by - ay) * (cz - az) - (bz - az) * (cy - ay),
    (bz - az) * (cx - ax) - (bx - ax) * (cz - az),
    (bx - ax) * (cy - ay) - (by - ay) * (cx - ax),
  )
  if (target.lengthSq() < 1e-16) target.set(0, 1, 0)
  else target.normalize()
}

function signedVolume(positions: Float32Array): number {
  let volume = 0
  for (let i = 0; i < positions.length; i += 9) {
    const ax = positions[i]
    const ay = positions[i + 1]
    const az = positions[i + 2]
    const bx = positions[i + 3]
    const by = positions[i + 4]
    const bz = positions[i + 5]
    const cx = positions[i + 6]
    const cy = positions[i + 7]
    const cz = positions[i + 8]
    volume += ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx)
  }
  return volume / 6
}

function finishPositions(positions: Float32Array): THREE.BufferGeometry {
  if (signedVolume(positions) < 0) {
    for (let i = 0; i < positions.length; i += 9) {
      for (let axis = 0; axis < 3; axis++) {
        const swap = positions[i + 3 + axis]
        positions[i + 3 + axis] = positions[i + 6 + axis]
        positions[i + 6 + axis] = swap
      }
    }
  }
  const normals = new Float32Array(positions.length)
  const normal = new THREE.Vector3()
  for (let i = 0; i < positions.length; i += 9) {
    faceNormal(positions, i, normal)
    for (let slot = 0; slot < 3; slot++) {
      normals[i + slot * 3] = normal.x
      normals[i + slot * 3 + 1] = normal.y
      normals[i + slot * 3 + 2] = normal.z
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3))
  geometry.computeBoundingBox()
  const minY = geometry.boundingBox?.min.y ?? 0
  if (Math.abs(minY) > 1e-6) geometry.translate(0, -minY, 0)
  return geometry
}

function finish(builder: FacetBuilder): THREE.BufferGeometry {
  return finishPositions(new Float32Array(builder.positions))
}

function kingGeometry(): THREE.BufferGeometry {
  const builder = new FacetBuilder()
  addLathe(builder, [
    { y: 0.0, r: 0.292 },
    { y: 0.018, r: 0.338 },
    { y: 0.046, r: 0.348 },
    { y: 0.07, r: 0.318 },
    { y: 0.096, r: 0.268, twist: true },
    { y: 0.128, r: 0.322 },
    { y: 0.158, r: 0.274 },
    { y: 0.2, r: 0.214 },
    { y: 0.32, r: 0.172 },
    { y: 0.62, r: 0.15 },
    { y: 0.82, r: 0.146 },
    { y: 0.88, r: 0.186 },
    { y: 0.94, r: 0.204 },
    { y: 1.0, r: 0.172 },
    { y: 1.06, r: 0.14 },
    { y: 1.12, r: 0.176, twist: true },
    { y: 1.22, r: 0.196 },
    { y: 1.32, r: 0.158 },
    { y: 1.4, r: 0.09 },
    { y: 1.46, r: 0.04 },
  ])
  // Cross. Each bar is its own closed cut, so the head stays solid.
  addBox(builder, 0, 1.545, 0, 0.068, 0.2, 0.068)
  addBox(builder, 0, 1.575, 0, 0.23, 0.058, 0.058)
  return finish(builder)
}

/**
 * Reduce the Staunton knight to a closed, flat-shaded solid.
 * The source mesh is already a full horse, so the cut keeps the muzzle, cheeks and ears.
 */
export async function crystalKnightGeometry(source: THREE.BufferGeometry, scale: number): Promise<THREE.BufferGeometry> {
  const prepared = source.index ? source.clone() : mergeVertices(source.clone())
  prepared.deleteAttribute('normal')
  prepared.deleteAttribute('uv')
  prepared.deleteAttribute('tangent')
  const welded = prepared.index ? mergeVertices(prepared) : prepared
  welded.scale(scale, scale, scale)
  welded.computeBoundingBox()
  const minY = welded.boundingBox?.min.y ?? 0
  if (Math.abs(minY) > 1e-6) welded.translate(0, -minY, 0)

  const triangles = (welded.index?.count ?? welded.getAttribute('position').count) / 3
  const ratio = Math.min(1, KNIGHT_TRIANGLES / Math.max(1, triangles))
  const remove = Math.max(0, Math.floor(welded.getAttribute('position').count * (1 - ratio)))
  const simplified = remove > 0 ? await new SimplifyModifier().modify(welded, remove) : welded
  const flat = simplified.index ? simplified.toNonIndexed() : simplified
  const geometry = finishPositions(new Float32Array(flat.getAttribute('position').array as ArrayLike<number>))
  if (flat !== simplified) flat.dispose()
  if (simplified !== welded) simplified.dispose()
  if (welded !== prepared) welded.dispose()
  prepared.dispose()
  return geometry
}

function baseRings(radius: number): Ring[] {
  return [
    { y: 0.0, r: radius * 0.84 },
    { y: 0.016, r: radius * 0.98 },
    { y: 0.042, r: radius },
    { y: 0.064, r: radius * 0.9 },
    { y: 0.088, r: radius * 0.76, twist: true },
    { y: 0.116, r: radius * 0.92 },
    { y: 0.142, r: radius * 0.78 },
  ]
}

function queenGeometry(): THREE.BufferGeometry {
  const builder = new FacetBuilder()
  addLathe(builder, [
    ...baseRings(0.332),
    { y: 0.19, r: 0.2 },
    { y: 0.34, r: 0.158 },
    { y: 0.62, r: 0.138 },
    { y: 0.86, r: 0.132 },
    { y: 0.94, r: 0.176 },
    { y: 1.02, r: 0.196 },
    { y: 1.1, r: 0.158 },
    { y: 1.18, r: 0.128, twist: true },
    { y: 1.28, r: 0.176 },
    { y: 1.36, r: 0.198 },
    { y: 1.42, r: 0.15 },
  ])
  // Coronet. Each point is a closed cut, so the crown stays readable from above.
  for (let i = 0; i < 8; i++) {
    const turn = (i / 8) * Math.PI * 2
    const x = Math.sin(turn) * 0.145
    const z = Math.cos(turn) * 0.145
    addBox(builder, x, 1.49, z, 0.046, 0.12, 0.046)
  }
  addBox(builder, 0, 1.5, 0, 0.07, 0.08, 0.07)
  return finish(builder)
}

function bishopGeometry(): THREE.BufferGeometry {
  const builder = new FacetBuilder()
  addLathe(builder, [
    ...baseRings(0.292),
    { y: 0.19, r: 0.176 },
    { y: 0.34, r: 0.142 },
    { y: 0.58, r: 0.124 },
    { y: 0.78, r: 0.12 },
    { y: 0.86, r: 0.158 },
    { y: 0.94, r: 0.176 },
    { y: 1.02, r: 0.142 },
    { y: 1.1, r: 0.112, twist: true },
    { y: 1.2, r: 0.15 },
    { y: 1.3, r: 0.132 },
    { y: 1.38, r: 0.078 },
    { y: 1.44, r: 0.036 },
  ])
  // A diagonal mitre cut, kept on the surface so the head stays one solid.
  // The slot faces the default camera and the side, so the bishop reads from both.
  for (let i = 0; i < builder.positions.length; i += 3) {
    const x = builder.positions[i]
    const y = builder.positions[i + 1]
    const z = builder.positions[i + 2]
    if (y < 1.18 || y > 1.46) continue
    const radius = Math.hypot(x, z)
    if (radius < 0.028) continue
    const along = (y - 1.18) / 0.28
    const front = z > 0.01 && Math.abs(x - (0.01 + along * 0.05)) < 0.055
    const side = x > 0.01 && Math.abs(z - (0.01 - along * 0.04)) < 0.05
    if (!front && !side) continue
    const next = Math.max(0.02, radius - 0.062)
    builder.positions[i] = (x * next) / radius
    builder.positions[i + 2] = (z * next) / radius
  }
  addBox(builder, 0, 1.475, 0, 0.055, 0.055, 0.055)
  return finish(builder)
}

function rookGeometry(): THREE.BufferGeometry {
  const builder = new FacetBuilder()
  addLathe(builder, [
    ...baseRings(0.318),
    { y: 0.19, r: 0.196 },
    { y: 0.34, r: 0.168 },
    { y: 0.62, r: 0.158 },
    { y: 0.78, r: 0.156 },
    { y: 0.84, r: 0.196 },
    { y: 0.9, r: 0.214 },
    { y: 0.96, r: 0.2 },
    { y: 1.0, r: 0.188 },
  ])
  for (let i = 0; i < 6; i++) {
    const turn = (i / 6) * Math.PI * 2 + Math.PI / 6
    const x = Math.sin(turn) * 0.148
    const z = Math.cos(turn) * 0.148
    addBox(builder, x, 1.06, z, 0.068, 0.13, 0.068)
  }
  return finish(builder)
}

function pawnGeometry(): THREE.BufferGeometry {
  const builder = new FacetBuilder()
  addLathe(builder, [
    ...baseRings(0.25),
    { y: 0.18, r: 0.15 },
    { y: 0.3, r: 0.118 },
    { y: 0.46, r: 0.108 },
    { y: 0.54, r: 0.142 },
    { y: 0.6, r: 0.156 },
    { y: 0.66, r: 0.12, twist: true },
    { y: 0.74, r: 0.15 },
    { y: 0.82, r: 0.132 },
    { y: 0.88, r: 0.078 },
    { y: 0.92, r: 0.028 },
  ])
  return finish(builder)
}

export type CrystalLatheType = 'k' | 'q' | 'b' | 'r' | 'p'

export function crystalPieceGeometry(type: CrystalLatheType): THREE.BufferGeometry {
  if (type === 'k') return kingGeometry()
  if (type === 'q') return queenGeometry()
  if (type === 'b') return bishopGeometry()
  if (type === 'r') return rookGeometry()
  return pawnGeometry()
}

export function crystalTriangleCount(geometry: THREE.BufferGeometry): number {
  return geometry.getAttribute('position').count / 3
}

export type CrystalMeshAudit = {
  triangles: number
  volume: number
  openEdges: number
  oddEdges: number
}

/** Watertight means every edge is shared by exactly two faces. */
export function auditCrystalMesh(geometry: THREE.BufferGeometry): CrystalMeshAudit {
  const position = geometry.getAttribute('position')
  const key = (index: number) => {
    const part = (value: number) => (Math.abs(value) < 5e-5 ? 0 : value).toFixed(4)
    return `${part(position.getX(index))},${part(position.getY(index))},${part(position.getZ(index))}`
  }
  const edges = new Map<string, number>()
  let volume = 0
  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  const c = new THREE.Vector3()
  for (let i = 0; i < position.count; i += 3) {
    a.fromBufferAttribute(position, i)
    b.fromBufferAttribute(position, i + 1)
    c.fromBufferAttribute(position, i + 2)
    volume += a.dot(new THREE.Vector3().crossVectors(b, c)) / 6
    const keys = [key(i), key(i + 1), key(i + 2)]
    for (const [u, v] of [[0, 1], [1, 2], [2, 0]] as const) {
      const edge = keys[u] < keys[v] ? `${keys[u]}|${keys[v]}` : `${keys[v]}|${keys[u]}`
      edges.set(edge, (edges.get(edge) ?? 0) + 1)
    }
  }
  let openEdges = 0
  let oddEdges = 0
  for (const count of edges.values()) {
    if (count === 1) openEdges++
    else if (count !== 2) oddEdges++
  }
  return { triangles: position.count / 3, volume, openEdges, oddEdges }
}
