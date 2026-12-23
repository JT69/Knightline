import * as THREE from 'three'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { Chess, type Color, type PieceSymbol } from 'chess.js'
import type { BoardOrientation } from '../types'
import type { BoardQuality } from '../lib/boardView'
import { fetchAsset, marbleUrl } from './assetLoad'
import { createBoard, squareCenter, type BoardMarks } from './board'
import { createCameraRig } from './cameraRig'
import { configureMarbleTexture } from './marbleMaterial'
import { loadPieceSet, type PieceMaps, type PieceSet } from './pieces'

export interface MarbleScene {
  setPosition: (fen: string, animate: boolean) => void
  setMarks: (marks: BoardMarks) => void
  setOrientation: (orientation: BoardOrientation) => void
  setQuality: (quality: BoardQuality) => void
  resetView: () => void
  topView: () => void
  resize: () => void
  squareAt: (clientX: number, clientY: number) => string | null
  squareScreen: (square: string) => { x: number; y: number }
  beginPointer: (id: number, x: number, y: number) => void
  movePointer: (id: number, x: number, y: number) => void
  endPointer: (id: number) => void
  wasGesture: () => boolean
  dispose: () => void
}

export interface MarbleSceneOptions {
  canvas: HTMLCanvasElement
  orientation: BoardOrientation
  quality: BoardQuality
  onSlowFrames: () => void
  onContextLost: () => void
}

export async function createMarbleScene(options: MarbleSceneOptions): Promise<MarbleScene> {
  let renderer: THREE.WebGLRenderer
  try {
    renderer = new THREE.WebGLRenderer({
      canvas: options.canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    })
  } catch {
    throw new Error('WebGL unavailable')
  }
  if (!renderer.getContext()) throw new Error('WebGL unavailable')
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.shadowMap.autoUpdate = false

  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0xc5d5e4)
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 80)
  const rig = createCameraRig(camera)
  rig.setSide(options.orientation)
  const board = createBoard()
  scene.add(board.group)

  const hemi = new THREE.HemisphereLight(0xffffff, 0x3a342c, 0.55)
  scene.add(hemi)
  const sun = new THREE.DirectionalLight(0xfff6ea, 2.4)
  sun.position.set(4.5, 9, 3.5)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.camera.near = 1
  sun.shadow.camera.far = 28
  sun.shadow.camera.left = -8
  sun.shadow.camera.right = 8
  sun.shadow.camera.top = 8
  sun.shadow.camera.bottom = -8
  sun.shadow.bias = -0.0004
  scene.add(sun)
  const rim = new THREE.DirectionalLight(0xffffff, 0.35)
  rim.position.set(-5, 3.5, -4)
  scene.add(rim)

  let quality = options.quality
  let pieces: PieceSet | null = null
  let fen = ''
  let animating = false
  let running = false
  let disposed = false
  let last = performance.now()
  let slowFrames = 0
  const textures: THREE.Texture[] = []
  const textureCache = new Map<string, Promise<THREE.Texture>>()

  const invalidate = () => {
    if (running || disposed) return
    running = true
    last = performance.now()
    requestAnimationFrame(tick)
  }

  const tick = (now: number) => {
    if (disposed) return
    const dt = Math.min(0.25, (now - last) / 1000)
    last = now
    const moving = rig.update(dt)
    renderer.render(scene, camera)
    if (moving || animating) {
      if (dt > 0.04) slowFrames += 1
      else slowFrames = Math.max(0, slowFrames - 1)
      if (slowFrames > 10 && quality === 'high') options.onSlowFrames()
      requestAnimationFrame(tick)
    } else {
      running = false
    }
  }

  const lost = (event: Event) => {
    event.preventDefault()
    if (!disposed) options.onContextLost()
  }
  options.canvas.addEventListener('webglcontextlost', lost)

  const loadTexture = (url: string, color: boolean) => {
    const hit = textureCache.get(url)
    if (hit) return hit
    const pending = (async () => {
      const bytes = await fetchAsset(url)
      const objectUrl = URL.createObjectURL(new Blob([bytes]))
      try {
        const texture = await new THREE.TextureLoader().loadAsync(objectUrl)
        configureMarbleTexture(texture, color)
        textures.push(texture)
        return texture
      } finally {
        URL.revokeObjectURL(objectUrl)
      }
    })()
    textureCache.set(url, pending)
    return pending
  }

  const loadMaps = async (id: string, res: '1k' | '2k'): Promise<PieceMaps> => {
    const [color, normal, rough] = await Promise.all([
      loadTexture(marbleUrl(`maps/${id}_${res}_color.jpg`), true),
      loadTexture(marbleUrl(`maps/${id}_1k_normal.jpg`), false),
      loadTexture(marbleUrl(`maps/${id}_1k_rough.jpg`), false),
    ])
    return { color, normal, rough }
  }

  const applyMaps = async (res: '1k' | '2k') => {
    const [light, dark, white, black] = await Promise.all([
      loadMaps('marble004', res),
      loadMaps('marble016', res),
      loadMaps('marble004', res),
      loadMaps('marble016', res),
    ])
    if (disposed) return
    board.setStone(light.color, dark.color, white)
    pieces?.restyle(white, black)
    invalidate()
  }

  try {
  const hdrBytes = await fetchAsset(marbleUrl('hdri/day.hdr'))
  const hdrUrl = URL.createObjectURL(new Blob([hdrBytes]))
  const hdri = await new HDRLoader().loadAsync(hdrUrl)
  URL.revokeObjectURL(hdrUrl)
  hdri.mapping = THREE.EquirectangularReflectionMapping
  textures.push(hdri)
  const pmrem = new THREE.PMREMGenerator(renderer)
  scene.environment = pmrem.fromEquirectangular(hdri).texture
  scene.environmentIntensity = 0.85
  pmrem.dispose()

  pieces = await loadPieceSet()
  scene.add(pieces.group)
  await applyMaps('1k')
  if (quality === 'high') void applyMaps('2k')

  const resize = () => {
    const parent = options.canvas.parentElement
    const width = parent?.clientWidth || options.canvas.clientWidth || 1
    const height = parent?.clientHeight || options.canvas.clientHeight || 1
    if (width < 2 || height < 2) return
    const dpr = quality === 'high' ? Math.min(window.devicePixelRatio || 1, 2.5) : Math.min(window.devicePixelRatio || 1, 1.5)
    renderer.setPixelRatio(dpr)
    renderer.setSize(width, height, false)
    rig.resize(width, height)
    invalidate()
  }
  resize()
  renderer.shadowMap.needsUpdate = true
  invalidate()

  const placesFrom = (nextFen: string) => {
    const game = new Chess(nextFen)
    const list: { square: string; color: Color; type: PieceSymbol }[] = []
    for (const row of game.board()) {
      for (const cell of row) {
        if (cell) list.push({ square: cell.square, color: cell.color, type: cell.type })
      }
    }
    return list
  }

  const animateTo = (nextFen: string) => {
    if (!pieces) return
    const before = new Map(pieces.actors.filter((actor) => actor.root.visible).map((actor) => [actor.id, actor.root.position.clone()]))
    const previousSquares = new Map(pieces.actors.filter((actor) => actor.root.visible).map((actor) => [actor.id, actor.square]))
    pieces.sync(placesFrom(nextFen))
    const movers = pieces.actors.filter((actor) => {
      const prev = previousSquares.get(actor.id)
      return actor.root.visible && prev && prev !== actor.square
    })
    movers.forEach((actor) => {
      const start = before.get(actor.id)
      if (start) actor.root.position.copy(start)
    })
    if (!movers.length) {
      renderer.shadowMap.needsUpdate = true
      invalidate()
      return
    }
    animating = true
    const starts = movers.map((actor) => before.get(actor.id) ?? actor.root.position.clone())
    const ends = movers.map((actor) => squareCenter(actor.square))
    const t0 = performance.now()
    const step = (now: number) => {
      if (disposed) return
      const t = Math.min(1, (now - t0) / 280)
      const ease = t * t * (3 - 2 * t)
      movers.forEach((actor, index) => {
        actor.root.position.lerpVectors(starts[index], ends[index], ease)
        actor.root.position.y = Math.sin(Math.PI * ease) * 0.32
      })
      invalidate()
      if (t < 1) requestAnimationFrame(step)
      else {
        movers.forEach((actor, index) => {
          actor.root.position.copy(ends[index])
        })
        animating = false
        renderer.shadowMap.needsUpdate = true
        invalidate()
      }
    }
    requestAnimationFrame(step)
  }

  const raycaster = new THREE.Raycaster()
  const pointer = new THREE.Vector2()
  const squareScreenPoint = (square: string) => {
    const projected = squareCenter(square).project(camera)
    const rect = options.canvas.getBoundingClientRect()
    return {
      x: rect.left + (projected.x * 0.5 + 0.5) * rect.width,
      y: rect.top + (-projected.y * 0.5 + 0.5) * rect.height,
    }
  }

  return {
    setPosition(nextFen, animate) {
      if (!pieces || nextFen === fen) return
      const hadPosition = fen !== ''
      fen = nextFen
      if (animate && hadPosition) animateTo(nextFen)
      else {
        pieces.sync(placesFrom(nextFen))
        renderer.shadowMap.needsUpdate = true
        invalidate()
      }
    },
    setMarks(marks) {
      board.showMarks(marks)
      invalidate()
    },
    setOrientation(orientation) {
      rig.setSide(orientation)
      invalidate()
    },
    setQuality(next) {
      quality = next
      board.setQuality(next === 'high')
      sun.shadow.mapSize.set(next === 'high' ? 2048 : 1024, next === 'high' ? 2048 : 1024)
      resize()
      if (next === 'high') void applyMaps('2k')
      else void applyMaps('1k')
    },
    resetView() {
      rig.reset()
      invalidate()
    },
    topView() {
      rig.top()
      invalidate()
    },
    resize,
    squareAt(clientX, clientY) {
      if (!pieces) return null
      const rect = options.canvas.getBoundingClientRect()
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1
      raycaster.setFromCamera(pointer, camera)
      const pieceSquare = pieces.pickSquare(raycaster)
      const hit = raycaster.intersectObject(board.pickPlane)[0]
      const planeSquare = hit ? board.squareFromPoint(hit.point) : null
      if (!planeSquare) return pieceSquare
      if (!pieceSquare || pieceSquare === planeSquare) return planeSquare
      // A nearer tall piece can cover the centre of the square behind it.
      const planePoint = squareScreenPoint(planeSquare)
      const piecePoint = squareScreenPoint(pieceSquare)
      const planeDist = Math.hypot(clientX - planePoint.x, clientY - planePoint.y)
      const pieceDist = Math.hypot(clientX - piecePoint.x, clientY - piecePoint.y)
      return planeDist <= pieceDist ? planeSquare : pieceSquare
    },
    squareScreen(square) {
      return squareScreenPoint(square)
    },
    beginPointer(id, x, y) {
      rig.beginPointer(id, x, y)
      invalidate()
    },
    movePointer(id, x, y) {
      rig.movePointer(id, x, y)
      invalidate()
    },
    endPointer(id) {
      rig.endPointer(id)
      invalidate()
    },
    wasGesture() {
      return rig.wasGesture()
    },
    dispose() {
      disposed = true
      options.canvas.removeEventListener('webglcontextlost', lost)
      pieces?.dispose()
      board.dispose()
      for (const texture of textures) texture.dispose()
      scene.environment?.dispose()
      renderer.dispose()
    },
  }
  } catch (error) {
    disposed = true
    options.canvas.removeEventListener('webglcontextlost', lost)
    pieces?.dispose()
    board.dispose()
    for (const texture of textures) texture.dispose()
    scene.environment?.dispose()
    renderer.dispose()
    throw error
  }
}

export function bindMarblePointer(
  canvas: HTMLCanvasElement,
  scene: Pick<MarbleScene, 'beginPointer' | 'movePointer' | 'endPointer' | 'wasGesture'>,
  onTap: (x: number, y: number) => void,
  invalidate: () => void,
): () => void {
  let downX = 0
  let downY = 0
  const point = (event: PointerEvent) => {
    const rect = canvas.getBoundingClientRect()
    return { x: event.clientX - rect.left, y: event.clientY - rect.top }
  }
  const down = (event: PointerEvent) => {
    try {
      canvas.setPointerCapture(event.pointerId)
    } catch {
      // Synthetic events may not own a pointer.
    }
    const p = point(event)
    downX = p.x
    downY = p.y
    scene.beginPointer(event.pointerId, p.x, p.y)
    invalidate()
  }
  const move = (event: PointerEvent) => {
    const p = point(event)
    scene.movePointer(event.pointerId, p.x, p.y)
  }
  const up = (event: PointerEvent) => {
    const p = point(event)
    const dragged = scene.wasGesture() || Math.hypot(p.x - downX, p.y - downY) > 14
    scene.endPointer(event.pointerId)
    if (!dragged) onTap(event.clientX, event.clientY)
  }
  const cancel = (event: PointerEvent) => scene.endPointer(event.pointerId)
  canvas.addEventListener('pointerdown', down)
  canvas.addEventListener('pointermove', move)
  canvas.addEventListener('pointerup', up)
  canvas.addEventListener('pointercancel', cancel)
  return () => {
    canvas.removeEventListener('pointerdown', down)
    canvas.removeEventListener('pointermove', move)
    canvas.removeEventListener('pointerup', up)
    canvas.removeEventListener('pointercancel', cancel)
  }
}
