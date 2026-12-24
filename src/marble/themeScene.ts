import * as THREE from 'three'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { Chess, type Color, type PieceSymbol } from 'chess.js'
import type { BoardOrientation } from '../types'
import type { BoardQuality, ThreeDLook } from '../lib/boardView'
import { fetchAsset, marbleUrl } from './assetLoad'
import { createCameraRig } from './cameraRig'
import { createLookBoard, drawLookCoordinate, paintSquareMarks, type LookBoard } from './lookBoard'
import { createCrystalPieces, type LookPieces } from './lookPieces'
import { squareCenter, type BoardMarks } from './squares'
import type { MarbleScene, MarbleSceneOptions } from './scene'
import { disposeWalnutSheets, paintWalnutSquare } from './walnut'

export type ThemeSceneOptions = MarbleSceneOptions & {
  look: Exclude<ThreeDLook, 'marble'>
}

export async function createThemeScene(options: ThemeSceneOptions): Promise<MarbleScene> {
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
  renderer.toneMappingExposure = options.look === 'crystal' ? 0.9 : 1.0
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  renderer.transmissionResolutionScale = 1

  const scene = new THREE.Scene()
  scene.background = new THREE.Color(options.look === 'crystal' ? 0x6a8eaa : 0xd2bea2)
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 80)
  const rig = createCameraRig(camera)
  rig.setSide(options.orientation)

  const board = options.look === 'crystal' ? crystalBoard() : ebonyBoard()
  scene.add(board.group)

  const hemi = new THREE.HemisphereLight(0xffffff, options.look === 'crystal' ? 0x2c4660 : 0x5a4634, options.look === 'crystal' ? 0.5 : 0.62)
  scene.add(hemi)
  const sun = new THREE.DirectionalLight(options.look === 'crystal' ? 0xfff8f0 : 0xffe8cc, options.look === 'crystal' ? 2.7 : 2.85)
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
  const rim = new THREE.DirectionalLight(0xffffff, options.look === 'crystal' ? 0.85 : 0.5)
  rim.position.set(-5, 3.5, -4)
  scene.add(rim)

  let quality = options.quality
  let pieces: LookPieces | null = null
  let fen = ''
  let animating = false
  let running = false
  let disposed = false
  let last = performance.now()
  let slowFrames = 0
  const textures: THREE.Texture[] = []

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

  try {
    const hdrBytes = await fetchAsset(marbleUrl('hdri/day.hdr'))
    const hdrUrl = URL.createObjectURL(new Blob([hdrBytes]))
    const hdri = await new HDRLoader().loadAsync(hdrUrl)
    URL.revokeObjectURL(hdrUrl)
    hdri.mapping = THREE.EquirectangularReflectionMapping
    textures.push(hdri)
    const pmrem = new THREE.PMREMGenerator(renderer)
    scene.environment = pmrem.fromEquirectangular(hdri).texture
    scene.environmentIntensity = options.look === 'crystal' ? 1.02 : 0.96
    pmrem.dispose()

    pieces =
      options.look === 'crystal'
        ? createCrystalPieces()
        : await (await import('./ebonyPieces')).loadEbonyPieces()
    pieces.setQuality(quality === 'high')
    scene.add(pieces.group)

    const resize = () => {
      const parent = options.canvas.parentElement
      const width = parent?.clientWidth || options.canvas.clientWidth || 1
      const height = parent?.clientHeight || options.canvas.clientHeight || 1
      if (width < 2 || height < 2) return
      const dpr = quality === 'high' ? Math.min(window.devicePixelRatio || 1, 2) : Math.min(window.devicePixelRatio || 1, 1.5)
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
        renderer.shadowMap.needsUpdate = true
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
      setOrientation(orientation: BoardOrientation) {
        rig.setSide(orientation)
        invalidate()
      },
      setQuality(next: BoardQuality) {
        quality = next
        board.setQuality(next === 'high')
        pieces?.setQuality(next === 'high')
        sun.shadow.mapSize.set(next === 'high' ? 2048 : 1024, next === 'high' ? 2048 : 1024)
        renderer.transmissionResolutionScale = next === 'high' ? 1 : 0.45
        renderer.shadowMap.needsUpdate = true
        resize()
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
        disposeWalnutSheets()
        for (const texture of textures) texture.dispose()
        scene.environment?.dispose()
        renderer.dispose()
        renderer.forceContextLoss()
      },
    }
  } catch (error) {
    disposed = true
    options.canvas.removeEventListener('webglcontextlost', lost)
    pieces?.dispose()
    board.dispose()
    disposeWalnutSheets()
    for (const texture of textures) texture.dispose()
    scene.environment?.dispose()
    renderer.dispose()
    renderer.forceContextLoss()
    throw error
  }
}

function ebonyBoard(): LookBoard {
  const frame = new THREE.MeshPhysicalMaterial({ color: 0x6a4328, roughness: 0.38, metalness: 0.02, clearcoat: 0.45, clearcoatRoughness: 0.28 })
  const lip = new THREE.MeshPhysicalMaterial({ color: 0x5a3820, roughness: 0.34, metalness: 0.02, clearcoat: 0.5, clearcoatRoughness: 0.24 })
  return createLookBoard({
    reflect: 0.5,
    rough: 0.2,
    fresnel: 2.55,
    blur: 0.0011,
    frame,
    lip,
    paint(ctx, size, marks) {
      paintSquares(ctx, size, marks, (squareCtx, x, y, cell, dark, file, rank) => {
        paintWalnutSquare(squareCtx, x, y, cell, dark, file, rank)
      }, '#3a2416', '#f6ead4')
    },
  })
}

function crystalBoard(): LookBoard {
  const frame = new THREE.MeshPhysicalMaterial({
    color: 0x7aa3be,
    roughness: 0.05,
    metalness: 0.02,
    transmission: 0.28,
    thickness: 0.5,
    ior: 1.5,
    transparent: false,
    clearcoat: 1,
    clearcoatRoughness: 0.03,
    envMapIntensity: 1.55,
  })
  const lip = frame.clone()
  const setGlass = (material: THREE.MeshPhysicalMaterial, high: boolean) => {
    material.transmission = high ? 0.28 : 0
    material.transparent = false
    material.needsUpdate = true
  }
  return createLookBoard({
    reflect: 0.7,
    rough: 0.02,
    fresnel: 3.2,
    blur: 0,
    frame,
    lip,
    setLookQuality(high) {
      setGlass(frame, high)
      setGlass(lip, high)
    },
    paint(ctx, size, marks) {
      paintSquares(ctx, size, marks, (squareCtx, x, y, cell, dark) => {
        squareCtx.fillStyle = dark ? '#03121c' : '#4a8eb4'
        squareCtx.fillRect(x, y, cell, cell)
        const glow = squareCtx.createLinearGradient(x, y, x + cell, y + cell)
        glow.addColorStop(0, dark ? 'rgba(186,224,246,0.22)' : 'rgba(255,255,255,0.24)')
        glow.addColorStop(1, dark ? 'rgba(3,10,18,0.28)' : 'rgba(16,52,78,0.18)')
        squareCtx.fillStyle = glow
        squareCtx.fillRect(x, y, cell, cell)
        squareCtx.strokeStyle = dark ? 'rgba(180,220,240,0.16)' : 'rgba(230,246,255,0.28)'
        squareCtx.lineWidth = 2
        squareCtx.strokeRect(x + 1, y + 1, cell - 2, cell - 2)
      }, '#0b2032', '#f4fbff')
    },
  })
}

function paintSquares(
  ctx: CanvasRenderingContext2D,
  size: number,
  marks: BoardMarks,
  paintSquare: (ctx: CanvasRenderingContext2D, x: number, y: number, cell: number, dark: boolean, file: number, rank: number) => void,
  darkInk: string,
  lightInk: string,
) {
  const cell = size / 8
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, size, size)
  for (let rank = 0; rank < 8; rank++) {
    for (let file = 0; file < 8; file++) {
      const darkSquare = (file + rank) % 2 === 0
      const x = (7 - file) * cell
      const y = rank * cell
      paintSquare(ctx, x, y, cell, darkSquare, file, rank)
      const square = `${String.fromCharCode(97 + file)}${rank + 1}`
      paintSquareMarks(ctx, marks, square, x, y, cell)
      if (marks.showCoordinates) {
        drawLookCoordinate(ctx, square, file, rank, x, y, cell, darkSquare, marks.orientation, darkInk, lightInk)
      }
    }
  }
}
