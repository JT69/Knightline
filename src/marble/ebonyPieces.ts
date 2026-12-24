import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Color, PieceSymbol } from 'chess.js'
import { fetchAsset, marbleUrl } from './assetLoad'
import { createLookPieces, type LookPieces } from './lookPieces'
import { disposeWoodMaps } from './woodGrain'
import { createWoodMaterial } from './woodMaterial'

const MODEL_SCALE = 1 / 0.057888

const NODE: Record<Color, Record<PieceSymbol, string>> = {
  w: {
    k: 'piece_king_white',
    q: 'piece_queen_white',
    r: 'piece_rook_white_01',
    b: 'piece_bishop_white_01',
    n: 'piece_knight_white_01',
    p: 'piece_pawn_white_01',
  },
  b: {
    k: 'piece_king_black',
    q: 'piece_queen_black',
    r: 'piece_rook_black_01',
    b: 'piece_bishop_black_01',
    n: 'piece_knight_black_01',
    p: 'piece_pawn_black_01',
  },
}

export async function loadEbonyPieces(): Promise<LookPieces> {
  const geos = await loadStauntonGeometry()
  return createLookPieces({
    geometryFor: (color, type) => {
      const geo = geos.get(NODE[color][type])
      if (!geo) throw new Error(`Missing piece mesh ${NODE[color][type]}`)
      return geo
    },
    scale: MODEL_SCALE,
    faceKnights: false,
    materialFor: (color, _type, index, high) => createWoodMaterial(color === 'w' ? 'ivory' : 'ebony', high, index * 0.37),
    disposeGeometry: () => {
      for (const geo of geos.values()) geo.dispose()
      disposeWoodMaps()
    },
  })
}

async function loadStauntonGeometry(): Promise<Map<string, THREE.BufferGeometry>> {
  const [gltfBytes, binBytes] = await Promise.all([
    fetchAsset(marbleUrl('models/chess_set.gltf')),
    fetchAsset(marbleUrl('models/chess_set.bin')),
  ])
  const binUrl = URL.createObjectURL(new Blob([binBytes]))
  const gltfText = new TextDecoder().decode(gltfBytes).replace('chess_set.bin', binUrl)
  let parsed
  try {
    parsed = await new GLTFLoader().parseAsync(gltfText, '')
  } finally {
    URL.revokeObjectURL(binUrl)
  }

  const geos = new Map<string, THREE.BufferGeometry>()
  parsed.scene.updateMatrixWorld(true)
  const buckets = new Map<string, THREE.BufferGeometry[]>()
  parsed.scene.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return
    let node: THREE.Object3D | null = obj
    while (node && !node.name.startsWith('piece_')) node = node.parent
    if (!node) return
    const geo = obj.geometry.clone()
    obj.updateWorldMatrix(true, false)
    node.updateWorldMatrix(true, false)
    const local = new THREE.Matrix4().copy(node.matrixWorld).invert().multiply(obj.matrixWorld)
    geo.applyMatrix4(local)
    const list = buckets.get(node.name) ?? []
    list.push(geo)
    buckets.set(node.name, list)
  })
  for (const [name, list] of buckets) {
    const merged = list.length === 1 ? list[0] : mergeGeometries(list)
    if (!merged) throw new Error(`Could not merge ${name}`)
    if (!merged.getAttribute('normal')) merged.computeVertexNormals()
    geos.set(name, merged)
  }
  return geos
}
