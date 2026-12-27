import * as THREE from 'three'

function vertexKey(x: number, y: number, z: number): string {
  return `${Math.round(x * 80000)},${Math.round(y * 80000)},${Math.round(z * 80000)}`
}

/** One midpoint split. The Staunton mesh is too coarse for fine lead-crystal cuts. */
export function subdivideCrystal(source: THREE.BufferGeometry): THREE.BufferGeometry {
  const flat = source.index ? source.toNonIndexed() : source.clone()
  const position = flat.getAttribute('position')
  const next = new Float32Array(position.count * 4 * 3)
  let o = 0
  const ax = new THREE.Vector3()
  const bx = new THREE.Vector3()
  const cx = new THREE.Vector3()
  const ab = new THREE.Vector3()
  const bc = new THREE.Vector3()
  const ca = new THREE.Vector3()
  const push = (v: THREE.Vector3) => {
    next[o++] = v.x
    next[o++] = v.y
    next[o++] = v.z
  }
  for (let i = 0; i < position.count; i += 3) {
    ax.fromBufferAttribute(position, i)
    bx.fromBufferAttribute(position, i + 1)
    cx.fromBufferAttribute(position, i + 2)
    ab.copy(ax).add(bx).multiplyScalar(0.5)
    bc.copy(bx).add(cx).multiplyScalar(0.5)
    ca.copy(cx).add(ax).multiplyScalar(0.5)
    push(ax); push(ab); push(ca)
    push(ab); push(bx); push(bc)
    push(ca); push(bc); push(cx)
    push(ab); push(bc); push(ca)
  }
  flat.dispose()
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(next, 3))
  return geometry
}

/**
 * Cut a smooth Staunton mesh into planar crystal facets.
 * Nearby faces that already share a plane stay together, so the silhouette,
 * the knight's horse head, and the king cross stay readable.
 */
export function facetCrystal(
  source: THREE.BufferGeometry,
  maxAngleDeg: number,
  sectors = 0,
  maxShift = sectors > 0 ? 0.00085 : 0.0004,
  band = 0,
): THREE.BufferGeometry {
  const flat = source.index ? source.toNonIndexed() : source.clone()
  const position = flat.getAttribute('position')
  const faceCount = Math.floor(position.count / 3)
  const normals = new Float32Array(faceCount * 3)
  const centers = new Float32Array(faceCount * 3)
  const sectorOf = new Int16Array(faceCount)
  const bandOf = new Int16Array(faceCount)
  const parent = new Int32Array(faceCount)
  for (let face = 0; face < faceCount; face++) parent[face] = face

  const ax = new THREE.Vector3()
  const bx = new THREE.Vector3()
  const cx = new THREE.Vector3()
  const edge = new THREE.Vector3()
  const normal = new THREE.Vector3()
  for (let face = 0; face < faceCount; face++) {
    const i = face * 3
    ax.fromBufferAttribute(position, i)
    bx.fromBufferAttribute(position, i + 1)
    cx.fromBufferAttribute(position, i + 2)
    edge.subVectors(bx, ax)
    normal.subVectors(cx, ax).cross(edge)
    if (normal.lengthSq() < 1e-16) normal.set(0, 1, 0)
    else normal.normalize()
    normals[i] = normal.x
    normals[i + 1] = normal.y
    normals[i + 2] = normal.z
    centers[i] = (ax.x + bx.x + cx.x) / 3
    centers[i + 1] = (ax.y + bx.y + cx.y) / 3
    centers[i + 2] = (ax.z + bx.z + cx.z) / 3
    if (sectors > 0) {
      const angle = Math.atan2(centers[i], centers[i + 2])
      sectorOf[face] = Math.floor(((angle + Math.PI) / (Math.PI * 2)) * sectors) % sectors
    }
    if (band > 0) bandOf[face] = Math.floor(centers[i + 1] / band)
  }

  const edges = new Map<string, number[]>()
  const corner = (face: number, slot: number) => {
    const i = face * 3 + slot
    return vertexKey(position.getX(i), position.getY(i), position.getZ(i))
  }
  for (let face = 0; face < faceCount; face++) {
    const keys = [corner(face, 0), corner(face, 1), corner(face, 2)]
    for (let slot = 0; slot < 3; slot++) {
      const a = keys[slot]
      const b = keys[(slot + 1) % 3]
      const edgeKey = a < b ? `${a}|${b}` : `${b}|${a}`
      const list = edges.get(edgeKey)
      if (list) list.push(face)
      else edges.set(edgeKey, [face])
    }
  }

  // Compare each neighbour with the region seed, not with the previous face.
  // Chaining neighbour angles would walk around a turned piece and flatten it.
  const limit = Math.cos((maxAngleDeg * Math.PI) / 180)
  const adjacent = new Map<number, number[]>()
  for (const faces of edges.values()) {
    if (faces.length < 2) continue
    for (let i = 0; i < faces.length; i++) {
      for (let j = i + 1; j < faces.length; j++) {
        const a = faces[i]
        const b = faces[j]
        const left = adjacent.get(a)
        if (left) left.push(b)
        else adjacent.set(a, [b])
        const right = adjacent.get(b)
        if (right) right.push(a)
        else adjacent.set(b, [a])
      }
    }
  }
  const claimed = new Uint8Array(faceCount)
  for (let seed = 0; seed < faceCount; seed++) {
    if (claimed[seed]) continue
    claimed[seed] = 1
    const seedN = seed * 3
    const stack = [seed]
    while (stack.length) {
      const face = stack.pop() ?? seed
      for (const next of adjacent.get(face) ?? []) {
        if (claimed[next]) continue
        const n = next * 3
        if (sectors > 0 && sectorOf[next] !== sectorOf[seed]) continue
        if (band > 0 && bandOf[next] !== bandOf[seed]) continue
        const dot = normals[seedN] * normals[n] + normals[seedN + 1] * normals[n + 1] + normals[seedN + 2] * normals[n + 2]
        if (dot < limit) continue
        claimed[next] = 1
        parent[next] = seed
        stack.push(next)
      }
    }
  }

  const regionNormal = new Map<number, THREE.Vector3>()
  const regionCenter = new Map<number, THREE.Vector3>()
  const regionWeight = new Map<number, number>()
  for (let face = 0; face < faceCount; face++) {
    const root = parent[face]
    const i = face * 3
    const n = regionNormal.get(root) ?? new THREE.Vector3()
    const c = regionCenter.get(root) ?? new THREE.Vector3()
    n.x += normals[i]
    n.y += normals[i + 1]
    n.z += normals[i + 2]
    c.x += centers[i]
    c.y += centers[i + 1]
    c.z += centers[i + 2]
    regionNormal.set(root, n)
    regionCenter.set(root, c)
    regionWeight.set(root, (regionWeight.get(root) ?? 0) + 1)
  }
  for (const [root, n] of regionNormal) {
    if (n.lengthSq() < 1e-12) n.set(0, 1, 0)
    else n.normalize()
    const weight = regionWeight.get(root) ?? 1
    regionCenter.get(root)?.multiplyScalar(1 / weight)
  }

  // Weld shared corners before the cut. Projecting each face on its own left
  // hairline gaps, and those gaps read as frosted glass instead of a polished cut.
  const weldIndex = new Map<string, number>()
  const welded: THREE.Vector3[] = []
  const cornerWeld = new Int32Array(faceCount * 3)
  for (let face = 0; face < faceCount; face++) {
    for (let slot = 0; slot < 3; slot++) {
      const src = face * 3 + slot
      const key = vertexKey(position.getX(src), position.getY(src), position.getZ(src))
      let id = weldIndex.get(key)
      if (id === undefined) {
        id = welded.length
        weldIndex.set(key, id)
        welded.push(new THREE.Vector3(position.getX(src), position.getY(src), position.getZ(src)))
      }
      cornerWeld[face * 3 + slot] = id
    }
  }

  // A corner that belongs to one cut can sit on that plane. A corner shared by
  // two cuts stays put, so the edge between facets stays sharp instead of being
  // averaged into a soft bevel.
  const regionAt = welded.map(() => -1)
  const shared = new Uint8Array(welded.length)
  for (let face = 0; face < faceCount; face++) {
    const root = parent[face]
    for (let slot = 0; slot < 3; slot++) {
      const id = cornerWeld[face * 3 + slot]
      if (regionAt[id] < 0) regionAt[id] = root
      else if (regionAt[id] !== root) shared[id] = 1
    }
  }
  const projected = new THREE.Vector3()
  for (let id = 0; id < welded.length; id++) {
    if (shared[id] || regionAt[id] < 0) continue
    const root = regionAt[id]
    const n = regionNormal.get(root) ?? new THREE.Vector3(0, 1, 0)
    const c = regionCenter.get(root) ?? new THREE.Vector3()
    projected.copy(welded[id])
    const dist = (projected.x - c.x) * n.x + (projected.y - c.y) * n.y + (projected.z - c.z) * n.z
    const shift = THREE.MathUtils.clamp(dist, -maxShift, maxShift)
    welded[id].set(projected.x - n.x * shift, projected.y - n.y * shift, projected.z - n.z * shift)
  }

  const positions = new Float32Array(faceCount * 9)
  const outNormals = new Float32Array(faceCount * 9)
  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  const c = new THREE.Vector3()
  const faceNormal = new THREE.Vector3()
  for (let face = 0; face < faceCount; face++) {
    a.copy(welded[cornerWeld[face * 3]])
    b.copy(welded[cornerWeld[face * 3 + 1]])
    c.copy(welded[cornerWeld[face * 3 + 2]])
    faceNormal.subVectors(b, a).cross(c.clone().sub(a))
    if (faceNormal.lengthSq() < 1e-16) faceNormal.set(0, 1, 0)
    else faceNormal.normalize()
    const corners = [a, b, c]
    for (let slot = 0; slot < 3; slot++) {
      const o = (face * 3 + slot) * 3
      positions[o] = corners[slot].x
      positions[o + 1] = corners[slot].y
      positions[o + 2] = corners[slot].z
      outNormals[o] = faceNormal.x
      outNormals[o + 1] = faceNormal.y
      outNormals[o + 2] = faceNormal.z
    }
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new THREE.BufferAttribute(outNormals, 3))
  geometry.computeBoundingBox()
  const minY = geometry.boundingBox?.min.y ?? 0
  if (Math.abs(minY) > 1e-6) geometry.translate(0, -minY, 0)
  flat.dispose()
  return geometry
}

/**
 * Cut vertical lead-crystal flats into a turned Staunton mesh.
 * The profile stays, and each sector becomes a plane so the edge can catch light.
 * amount 1 is a full polygonal cut; a lower amount keeps more of the turned curve.
 */
export function fluteCrystal(
  source: THREE.BufferGeometry,
  sectors: number,
  amount: number,
  inset = 0,
  keepAbove = Infinity,
): THREE.BufferGeometry {
  const geometry = source.index ? source.toNonIndexed() : source.clone()
  const position = geometry.getAttribute('position')
  const step = (Math.PI * 2) / sectors
  const half = step / 2
  const face = Math.cos(half)
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i)
    const y = position.getY(i)
    const z = position.getZ(i)
    // A rook crown is a ring of thin merlons. A radial cut walks those vertices
    // across the gaps and leaves broken dark shards around the rim.
    if (y >= keepAbove) continue
    const radius = Math.hypot(x, z)
    if (radius < 1e-6) continue
    const angle = Math.atan2(x, z)
    const sector = Math.round(angle / step)
    const local = angle - sector * step
    // A circular chord on 24 sectors only insets the face by under 1%, which
    // disappears under glass. Pull the plane further in so the ridge catches light,
    // and keep the sector edge on the Staunton silhouette.
    const flat = face / Math.max(0.35, Math.cos(local))
    // Keep the sector edge on the silhouette. The inset deepens only the face.
    const deepen = 1 - inset * (1 - Math.min(1, Math.abs(local) / half))
    const cut = flat * deepen
    const next = radius * (1 - amount + amount * cut)
    position.setXYZ(i, Math.sin(sector * step + local) * next, position.getY(i), Math.cos(sector * step + local) * next)
  }
  position.needsUpdate = true
  geometry.computeVertexNormals()
  return geometry
}

export function crystalFaceCount(geometry: THREE.BufferGeometry): number {
  return geometry.getAttribute('position').count / 3
}
