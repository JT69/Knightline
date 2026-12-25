import * as THREE from 'three'

const SIDES = 10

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
  const turn = ((side + (ring.twist ? 0.5 : 0)) / sides) * Math.PI * 2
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
      // Outward winding. A twisted ring makes diamond faces between the bands.
      builder.quad(a, d, c, b)
    }
  }
  const bottom = rings[0]
  const top = rings[rings.length - 1]
  const bottomCenter = new THREE.Vector3(0, bottom.y, 0)
  const topCenter = new THREE.Vector3(0, top.y, 0)
  for (let side = 0; side < sides; side++) {
    builder.tri(bottomCenter, ringPoint(bottom, side + 1, sides), ringPoint(bottom, side, sides))
    if (top.r > 0.004) builder.tri(topCenter, ringPoint(top, side, sides), ringPoint(top, side + 1, sides))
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

function finish(builder: FacetBuilder): THREE.BufferGeometry {
  const positions = new Float32Array(builder.positions)
  const normals = new Float32Array(positions.length)
  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  const c = new THREE.Vector3()
  const normal = new THREE.Vector3()
  for (let i = 0; i < positions.length; i += 9) {
    a.fromArray(positions, i)
    b.fromArray(positions, i + 3)
    c.fromArray(positions, i + 6)
    normal.subVectors(b, a).cross(c.clone().sub(a))
    if (normal.lengthSq() < 1e-16) normal.set(0, 1, 0)
    else normal.normalize()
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

function kingGeometry(): THREE.BufferGeometry {
  const builder = new FacetBuilder()
  addLathe(builder, [
    { y: 0.0, r: 0.332 },
    { y: 0.028, r: 0.352 },
    { y: 0.062, r: 0.338 },
    { y: 0.088, r: 0.278, twist: true },
    { y: 0.132, r: 0.328 },
    { y: 0.168, r: 0.268 },
    { y: 0.22, r: 0.214 },
    { y: 0.34, r: 0.176 },
    { y: 0.62, r: 0.152 },
    { y: 0.84, r: 0.146 },
    { y: 0.9, r: 0.188 },
    { y: 0.96, r: 0.206 },
    { y: 1.02, r: 0.176 },
    { y: 1.08, r: 0.142 },
    { y: 1.14, r: 0.178, twist: true },
    { y: 1.24, r: 0.198 },
    { y: 1.34, r: 0.162 },
    { y: 1.42, r: 0.092 },
    { y: 1.48, r: 0.042 },
  ])
  // Cross. The upright and the arms stay separate cuts so the head reads at phone size.
  addBox(builder, 0, 1.555, 0, 0.07, 0.22, 0.07)
  addBox(builder, 0, 1.59, 0, 0.24, 0.062, 0.062)
  return finish(builder)
}

function knightGeometry(color: 'w' | 'b'): THREE.BufferGeometry {
  const builder = new FacetBuilder()
  const face = color === 'w' ? 1 : -1
  addLathe(builder, [
    { y: 0.0, r: 0.318 },
    { y: 0.03, r: 0.338 },
    { y: 0.064, r: 0.322 },
    { y: 0.096, r: 0.278, twist: true },
    { y: 0.132, r: 0.302 },
    { y: 0.172, r: 0.248 },
    { y: 0.22, r: 0.198 },
  ])

  // Horse profile, muzzle toward the opponent. Points run around the silhouette.
  const outline: Array<[number, number]> = [
    [-0.15, 0.2],
    [0.16, 0.2],
    [0.2, 0.38],
    [0.16, 0.54],
    [0.22, 0.64],
    [0.34, 0.7],
    [0.46, 0.76],
    [0.48, 0.84],
    [0.4, 0.9],
    [0.28, 0.94],
    [0.16, 1.02],
    [0.08, 1.1],
    [0.02, 1.32],
    [-0.04, 1.12],
    [-0.1, 1.06],
    [-0.16, 0.98],
    [-0.24, 0.84],
    [-0.26, 0.68],
    [-0.22, 0.52],
    [-0.16, 0.36],
  ]
  // Three widths make a bevel around the profile, so the cheek is its own cut.
  const widths = [0.168, 0.118, 0.062]
  const point = (z: number, y: number, x: number) => new THREE.Vector3(x, y, z * face)

  for (let band = 0; band < widths.length - 1; band++) {
    const outer = widths[band]
    const inner = widths[band + 1]
    for (let i = 0; i < outline.length; i++) {
      const [z0, y0] = outline[i]
      const [z1, y1] = outline[(i + 1) % outline.length]
      builder.quad(
        point(z0, y0, outer),
        point(z1, y1, outer),
        point(z1, y1, inner),
        point(z0, y0, inner),
      )
      builder.quad(
        point(z0, y0, -outer),
        point(z0, y0, -inner),
        point(z1, y1, -inner),
        point(z1, y1, -outer),
      )
    }
  }

  const core = widths[widths.length - 1]
  const left = outline.map(([z, y]) => point(z, y, core))
  const right = outline.map(([z, y]) => point(z, y, -core))
  for (let i = 1; i < outline.length - 1; i++) {
    builder.tri(left[0], left[i + 1], left[i])
    builder.tri(right[0], right[i], right[i + 1])
  }

  // A second ear, set beside the profile so the head reads from the front and the back.
  const ear = (side: number) => {
    const x = side * 0.055
    builder.tri(point(0.0, 1.1, x), point(-0.02, 1.32, x + side * 0.012), point(-0.07, 1.1, x))
    builder.tri(point(0.0, 1.1, x), point(-0.07, 1.1, x), point(-0.02, 1.32, x + side * 0.012))
  }
  ear(1)
  ear(-1)

  return finish(builder)
}

export function crystalPieceGeometry(color: 'w' | 'b', type: 'k' | 'n'): THREE.BufferGeometry {
  return type === 'k' ? kingGeometry() : knightGeometry(color)
}

export function crystalTriangleCount(geometry: THREE.BufferGeometry): number {
  return geometry.getAttribute('position').count / 3
}
