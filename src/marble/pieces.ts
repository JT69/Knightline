import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Color, PieceSymbol } from 'chess.js'
import { createMarbleMaterial } from './marbleMaterial'
import { squareCenter } from './board'
import { fetchAsset, marbleUrl } from './assetLoad'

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

export interface PieceMaps {
  color: THREE.Texture
  normal: THREE.Texture
  rough: THREE.Texture
}

export interface PieceActor {
  id: string
  color: Color
  type: PieceSymbol
  square: string
  root: THREE.Group
}

export interface PiecePlace {
  square: string
  color: Color
  type: PieceSymbol
}

export interface PieceSet {
  group: THREE.Group
  actors: PieceActor[]
  sync: (places: PiecePlace[]) => void
  restyle: (white: PieceMaps, black: PieceMaps) => void
  pickSquare: (raycaster: THREE.Raycaster) => string | null
  dispose: () => void
}

const STYLE = {
  whiteRough: 0.22,
  blackRough: 0.3,
  clearcoatRoughness: 0.08,
  whiteLift: 0.98,
  blackLift: 0.4,
  whiteEnv: 0.42,
  blackEnv: 0.2,
  whiteClearcoat: 0.28,
  blackClearcoat: 0.16,
  whiteContrast: 1.45,
  blackContrast: 1.9,
  whitePivot: 0.78,
  blackPivot: 0.24,
}

const JADE_STYLE = {
  whiteRough: 0.12,
  blackRough: 0.16,
  clearcoatRoughness: 0.045,
  whiteLift: 1.0,
  blackLift: 1.22,
  whiteEnv: 0.34,
  blackEnv: 0.4,
  whiteClearcoat: 0.78,
  blackClearcoat: 0.68,
  whiteContrast: 1.06,
  blackContrast: 1.08,
  whitePivot: 0.72,
  blackPivot: 0.3,
}

export async function loadPieceSet(finish: 'marble' | 'jade' = 'marble'): Promise<PieceSet> {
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
    merged.computeVertexNormals()
    geos.set(name, merged)
  }

  const group = new THREE.Group()
  const actors: PieceActor[] = []
  let whiteMaps: PieceMaps | null = null
  let blackMaps: PieceMaps | null = null

  const geometryFor = (color: Color, type: PieceSymbol) => {
    const geo = geos.get(NODE[color][type])
    if (!geo) throw new Error(`Missing piece mesh ${NODE[color][type]}`)
    return geo
  }

  const makeActor = (color: Color, type: PieceSymbol, square: string, index: number): PieceActor => {
    const root = new THREE.Group()
    const mesh = new THREE.Mesh(geometryFor(color, type))
    mesh.scale.setScalar(MODEL_SCALE)
    mesh.castShadow = true
    mesh.receiveShadow = true
    root.add(mesh)
    root.add(contactShadow())
    const c = squareCenter(square)
    root.position.set(c.x, 0, c.z)
    root.userData.mesh = mesh
    root.userData.index = index
    group.add(root)
    return { id: `${color}${type}${index}`, color, type, square, root }
  }

  const applyStyle = (actor: PieceActor) => {
    const maps = actor.color === 'w' ? whiteMaps : blackMaps
    if (!maps) return
    const mesh = actor.root.userData.mesh as THREE.Mesh
    const prev = mesh.material
    const offset = new THREE.Vector3(
      (actor.root.userData.index as number) * 0.37,
      actor.color === 'w' ? 0.11 : 0.53,
      (actor.root.userData.index as number) * 0.19,
    )
    const style = finish === 'jade' ? JADE_STYLE : STYLE
    mesh.material = createMarbleMaterial({
      colorMap: maps.color,
      normalMap: maps.normal,
      roughMap: maps.rough,
      scale: actor.type === 'p' ? 3.1 : 2.35,
      offset,
      roughness: actor.color === 'w' ? style.whiteRough : style.blackRough,
      clearcoat: actor.color === 'w' ? style.whiteClearcoat : style.blackClearcoat,
      clearcoatRoughness: style.clearcoatRoughness,
      lift: actor.color === 'w' ? style.whiteLift : style.blackLift,
      contrast: actor.color === 'w' ? style.whiteContrast : style.blackContrast,
      pivot: actor.color === 'w' ? style.whitePivot : style.blackPivot,
      envIntensity: actor.color === 'w' ? style.whiteEnv : style.blackEnv,
      glow: finish === 'jade' ? (actor.color === 'w' ? 0.16 : 0.22) : 0,
      sss: finish === 'jade' ? (actor.color === 'w' ? 0.62 : 0.78) : 0,
      scatter: finish === 'jade' ? (actor.color === 'w' ? 0xb8d8b0 : 0x2f8a4e) : 0x000000,
      sheen: finish === 'jade' ? 0.38 : 0,
      sheenColor: finish === 'jade' ? (actor.color === 'w' ? 0xc5e4bc : 0x2f8a4e) : 0x000000,
    })
    if (prev instanceof THREE.Material) prev.dispose()
  }

  return {
    group,
    actors,
    restyle(white, black) {
      whiteMaps = white
      blackMaps = black
      for (const actor of actors) applyStyle(actor)
    },
    pickSquare(raycaster) {
      const meshes = actors.filter((actor) => actor.root.visible).map((actor) => actor.root.userData.mesh as THREE.Mesh)
      const hit = raycaster.intersectObjects(meshes, false)[0]
      if (!hit) return null
      return actors.find((actor) => actor.root.visible && actor.root.userData.mesh === hit.object)?.square ?? null
    },
    sync(places) {
      const used = new Set<PieceActor>()
      places.forEach((place, index) => {
        let actor = actors.find((item) => !used.has(item) && item.color === place.color && item.type === place.type && item.square === place.square)
        if (!actor) actor = actors.find((item) => !used.has(item) && item.color === place.color && item.type === place.type)
        if (!actor) {
          actor = makeActor(place.color, place.type, place.square, actors.length + index)
          actors.push(actor)
          applyStyle(actor)
        }
        used.add(actor)
        actor.square = place.square
        actor.root.visible = true
        const c = squareCenter(place.square)
        actor.root.position.set(c.x, 0, c.z)
        actor.root.scale.setScalar(1)
      })
      for (const actor of actors) {
        if (!used.has(actor)) actor.root.visible = false
      }
    },
    dispose() {
      for (const geo of geos.values()) geo.dispose()
      group.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return
        const material = obj.material
        if (Array.isArray(material)) material.forEach((item) => item.dispose())
        else material.dispose()
      })
    },
  }
}

function contactShadow(): THREE.Mesh {
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 128
  const ctx = canvas.getContext('2d')
  if (ctx) {
    const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 62)
    g.addColorStop(0, 'rgba(0,0,0,0.42)')
    g.addColorStop(0.55, 'rgba(0,0,0,0.16)')
    g.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 128, 128)
  }
  const tex = new THREE.CanvasTexture(canvas)
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.78, 0.78),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }),
  )
  mesh.rotation.x = -Math.PI / 2
  mesh.position.y = 0.004
  return mesh
}
