import * as THREE from 'three'
import type { Color, PieceSymbol } from 'chess.js'

function faceted(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry
  flat.computeVertexNormals()
  if (flat !== geometry) geometry.dispose()
  return flat
}

function lathe(profile: Array<[number, number]>, segments = 10): THREE.BufferGeometry {
  const points = profile.map(([x, y]) => new THREE.Vector2(x, y))
  return faceted(new THREE.LatheGeometry(points, segments))
}

function box(w: number, h: number, d: number, y: number): THREE.BufferGeometry {
  const geometry = new THREE.BoxGeometry(w, h, d)
  geometry.translate(0, y, 0)
  return faceted(geometry)
}

function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const positions: number[] = []
  const normals: number[] = []
  for (const part of parts) {
    const flat = part.index ? part.toNonIndexed() : part
    const pos = flat.getAttribute('position')
    const nrm = flat.getAttribute('normal')
    for (let i = 0; i < pos.count; i++) {
      positions.push(pos.getX(i), pos.getY(i), pos.getZ(i))
      normals.push(nrm.getX(i), nrm.getY(i), nrm.getZ(i))
    }
    if (flat !== part) flat.dispose()
    part.dispose()
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  return geometry
}

const PAWN: Array<[number, number]> = [
  [0.0, 0.0],
  [0.27, 0.0],
  [0.29, 0.028],
  [0.22, 0.055],
  [0.16, 0.09],
  [0.145, 0.18],
  [0.175, 0.27],
  [0.12, 0.35],
  [0.155, 0.43],
  [0.09, 0.5],
  [0.0, 0.58],
]

const ROOK: Array<[number, number]> = [
  [0.0, 0.0],
  [0.28, 0.0],
  [0.3, 0.035],
  [0.23, 0.07],
  [0.185, 0.16],
  [0.175, 0.4],
  [0.23, 0.48],
  [0.245, 0.56],
  [0.0, 0.56],
]

const BISHOP: Array<[number, number]> = [
  [0.0, 0.0],
  [0.26, 0.0],
  [0.28, 0.03],
  [0.19, 0.07],
  [0.145, 0.26],
  [0.185, 0.38],
  [0.125, 0.5],
  [0.165, 0.6],
  [0.075, 0.72],
  [0.0, 0.82],
]

const QUEEN: Array<[number, number]> = [
  [0.0, 0.0],
  [0.28, 0.0],
  [0.3, 0.035],
  [0.21, 0.08],
  [0.155, 0.32],
  [0.205, 0.46],
  [0.145, 0.56],
  [0.22, 0.68],
  [0.095, 0.76],
  [0.0, 0.84],
]

const KING: Array<[number, number]> = [
  [0.0, 0.0],
  [0.29, 0.0],
  [0.31, 0.035],
  [0.21, 0.08],
  [0.165, 0.36],
  [0.215, 0.5],
  [0.155, 0.62],
  [0.205, 0.72],
  [0.075, 0.8],
  [0.0, 0.84],
]

function knightGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape()
  shape.moveTo(-0.16, 0.1)
  shape.lineTo(-0.2, 0.28)
  shape.lineTo(-0.12, 0.46)
  shape.lineTo(-0.18, 0.62)
  shape.lineTo(-0.08, 0.78)
  shape.lineTo(0.02, 0.7)
  shape.lineTo(0.08, 0.82)
  shape.lineTo(0.16, 0.66)
  shape.lineTo(0.22, 0.5)
  shape.lineTo(0.12, 0.4)
  shape.lineTo(0.18, 0.28)
  shape.lineTo(0.14, 0.1)
  shape.closePath()
  const head = new THREE.ExtrudeGeometry(shape, {
    depth: 0.16,
    bevelEnabled: true,
    bevelThickness: 0.028,
    bevelSize: 0.022,
    bevelSegments: 1,
    steps: 1,
  })
  head.translate(0, 0, -0.08)
  const base = lathe(
    [
      [0.0, 0.0],
      [0.26, 0.0],
      [0.28, 0.028],
      [0.19, 0.06],
      [0.16, 0.12],
      [0.0, 0.12],
    ],
    10,
  )
  return merge([base, faceted(head)])
}

function rookGeometry(): THREE.BufferGeometry {
  const body = lathe(ROOK, 10)
  const merlons: THREE.BufferGeometry[] = [body]
  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2 + Math.PI / 4
    const merlon = box(0.1, 0.11, 0.1, 0.615)
    merlon.translate(Math.cos(angle) * 0.16, 0, Math.sin(angle) * 0.16)
    merlons.push(merlon)
  }
  return merge(merlons)
}

function kingGeometry(): THREE.BufferGeometry {
  const body = lathe(KING, 10)
  const upright = box(0.042, 0.17, 0.042, 0.925)
  const cross = box(0.145, 0.038, 0.042, 0.95)
  return merge([body, upright, cross])
}

function queenGeometry(): THREE.BufferGeometry {
  const body = lathe(QUEEN, 10)
  const crown: THREE.BufferGeometry[] = [body]
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2
    const point = new THREE.ConeGeometry(0.034, 0.11, 4)
    point.translate(Math.cos(angle) * 0.12, 0.89, Math.sin(angle) * 0.12)
    crown.push(faceted(point))
  }
  return merge(crown)
}

export function createCrystalGeometry(type: PieceSymbol): THREE.BufferGeometry {
  if (type === 'p') return lathe(PAWN, 10)
  if (type === 'r') return rookGeometry()
  if (type === 'n') return knightGeometry()
  if (type === 'b') return lathe(BISHOP, 10)
  if (type === 'q') return queenGeometry()
  return kingGeometry()
}

export function createCrystalMaterial(color: Color, high: boolean): THREE.MeshPhysicalMaterial {
  const dark = color === 'b'
  // White crystal keeps a deeper ice body so pieces stay readable on the glass
  // board and against the sky, while still transmitting enough for the squares
  // to show through. Black is smoky crystal so the two sides stay distinct on a
  // phone. Transmission is the High-quality refraction path; Smooth keeps the
  // facets and board reflections with a cheaper glass look.
  const material = new THREE.MeshPhysicalMaterial({
    color: dark ? 0x0c2a3c : 0x4f9fbe,
    metalness: 0,
    roughness: high ? 0.006 : 0.03,
    transmission: high ? (dark ? 0.55 : 0.5) : 0,
    thickness: dark ? 0.72 : 1.2,
    ior: 1.52,
    dispersion: high ? (dark ? 0.08 : 0.12) : 0,
    transparent: !high,
    opacity: high ? 1 : dark ? 0.97 : 0.95,
    envMapIntensity: dark ? 1.55 : 1.08,
    clearcoat: 1,
    clearcoatRoughness: 0.004,
    attenuationColor: new THREE.Color(dark ? 0x071c2a : 0x2f7a9a),
    attenuationDistance: dark ? 1.2 : 1.15,
    flatShading: true,
    specularIntensity: 1,
    specularColor: new THREE.Color(0xffffff),
  })
  material.depthWrite = high
  // Cut glass reads by its edges. A Fresnel rim keeps the silhouette visible
  // when the camera drops low and the board turns into a bright mirror.
  const rim = dark ? 'vec3(0.38, 0.68, 0.86)' : 'vec3(0.42, 0.74, 0.9)'
  const rimGain = dark ? '0.4' : '0.55'
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `float crystalRim = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 2.2);
      outgoingLight += ${rim} * crystalRim * ${rimGain};
      #include <opaque_fragment>`,
    )
  }
  material.customProgramCacheKey = () => `${dark ? 'crystal-rim-dark' : 'crystal-rim-light'}-${high ? 'high' : 'smooth'}`
  return material
}

export function crystalFaceCount(geometry: THREE.BufferGeometry): number {
  const position = geometry.getAttribute('position')
  return position.count / 3
}
