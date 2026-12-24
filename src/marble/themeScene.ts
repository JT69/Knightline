import * as THREE from 'three'
import { Chess, type Color, type PieceSymbol } from 'chess.js'
import type { BoardOrientation } from '../types'
import type { BoardQuality, ThreeDLook } from '../lib/boardView'
import { createCameraRig } from './cameraRig'
import { createLookBoard, drawLookCoordinate, paintSquareMarks, type LookBoard } from './lookBoard'
import type { LookPieces } from './lookPieces'
import { squareCenter, type BoardMarks } from './squares'
import type { MarbleScene, MarbleSceneOptions } from './scene'
import { createCrystalStudio, createWalnutStudio, type CrystalStudio } from './studio'
import { disposeWalnutSheets, loadWalnutAssets, paintWalnutSquare, walnutFrameMaps } from './walnut'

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
  renderer.toneMappingExposure = options.look === 'crystal' ? 0.98 : 1.04
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  renderer.transmissionResolutionScale = 1

  const scene = new THREE.Scene()
  // A dark surround keeps the walnut from washing out in the board reflection.
  scene.background = new THREE.Color(options.look === 'crystal' ? 0x070809 : 0x241c16)
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 80)
  const rig = createCameraRig(camera)
  rig.setSide(options.orientation)

  if (options.look === 'ebony') await loadWalnutAssets()
  const board = options.look === 'crystal' ? crystalBoard() : ebonyBoard()
  scene.add(board.group)

  const hemi = new THREE.HemisphereLight(
    options.look === 'crystal' ? 0xf4f2ee : 0xfff8f2,
    options.look === 'crystal' ? 0x1c1a18 : 0x4a3424,
    options.look === 'crystal' ? 0.28 : 0.38,
  )
  scene.add(hemi)
  const sun = new THREE.DirectionalLight(options.look === 'crystal' ? 0xffffff : 0xfff6ee, options.look === 'crystal' ? 2.8 : 1.05)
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
  const rim = new THREE.DirectionalLight(0xffffff, options.look === 'crystal' ? 2.1 : 0.28)
  rim.position.set(-5, 3.5, -4)
  scene.add(rim)
  if (options.look === 'ebony') {
    // Light the near frame face with warm light so the vertical walnut does not go grey.
    // A soft warm fill, low enough that the near frame stays walnut instead of washing grey.
    const fill = new THREE.DirectionalLight(0xfff1e4, 0.28)
    fill.position.set(0.4, 2.2, -6.5)
    scene.add(fill)
    const sideFill = new THREE.DirectionalLight(0xfff4ea, 0.22)
    sideFill.position.set(5.8, 1.8, -2.4)
    scene.add(sideFill)
    const backFill = new THREE.DirectionalLight(0xfff6ee, 0.18)
    backFill.position.set(-4.5, 1.6, 5.5)
    scene.add(backFill)
  }
  if (options.look === 'crystal') {
    const spark = new THREE.PointLight(0xffffff, 36, 28, 1.05)
    spark.position.set(3.4, 4.8, 3.2)
    scene.add(spark)
    const sparkBack = new THREE.PointLight(0xffffff, 24, 26, 1.05)
    sparkBack.position.set(-3.6, 4.0, -2.4)
    scene.add(sparkBack)
    const sparkKey = new THREE.PointLight(0xffffff, 30, 20, 1.0)
    sparkKey.position.set(1.4, 5.6, -4.0)
    scene.add(sparkKey)
    const edgeLight = new THREE.DirectionalLight(0xffffff, 0.7)
    edgeLight.position.set(2.2, 0.8, -6.2)
    scene.add(edgeLight)
  }

  let quality = options.quality
  let pieces: LookPieces | null = null
  let studio: CrystalStudio | null = null
  let fen = ''
  let animating = false
  let running = false
  let disposed = false
  let last = performance.now()
  let slowFrames = 0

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
    if (options.look === 'crystal') {
      studio = createCrystalStudio(renderer)
      scene.add(studio.group)
      scene.environment = studio.environment
      scene.environmentIntensity = 1.85
    } else {
      // A warm room, not the daylight sky. The sky turned the polished walnut frame mauve.
      studio = createWalnutStudio(renderer)
      scene.environment = studio.environment
      scene.environmentIntensity = 0.84
    }

    pieces =
      options.look === 'crystal'
        ? await (await import('./crystalPieces')).loadCrystalPieces()
        : await (await import('./ebonyPieces')).loadEbonyPieces()
    pieces.setQuality(quality === 'high')
    scene.add(pieces.group)
    ;(window as unknown as { __kl?: unknown }).__kl = { scene, renderer, camera }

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
        renderer.transmissionResolutionScale = next === 'high' ? 1 : 0.5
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
        studio?.dispose()
        disposeWalnutSheets()
        renderer.dispose()
        renderer.forceContextLoss()
      },
    }
  } catch (error) {
    disposed = true
    options.canvas.removeEventListener('webglcontextlost', lost)
    pieces?.dispose()
    board.dispose()
    studio?.dispose()
    disposeWalnutSheets()
    renderer.dispose()
    renderer.forceContextLoss()
    throw error
  }
}

function ebonyBoard(): LookBoard {
  const maps = walnutFrameMaps()
  const frame = new THREE.MeshPhysicalMaterial({
    color: 0xf0e2d2,
    map: maps.map,
    roughnessMap: maps.roughnessMap,
    normalMap: maps.normalMap,
    normalScale: new THREE.Vector2(0.38, 0.38),
    roughness: 0.4,
    metalness: 0,
    // Warm studio, not daylight. A modest coat gives the polish without a mauve shift.
    clearcoat: 0.42,
    clearcoatRoughness: 0.28,
    envMapIntensity: 0.18,
    specularIntensity: 0.38,
    specularColor: new THREE.Color(0xc4a07a),
  })
  const lip = frame.clone()
  lip.roughness = 0.36
  lip.clearcoat = 0.48
  lip.clearcoatRoughness = 0.24
  lip.envMapIntensity = 0.2
  lip.specularIntensity = 0.4
  lip.specularColor = new THREE.Color(0xc4a07a)
  return createLookBoard({
    // Soft polish at the playing angle. Fresnel brings the reflection up when the camera drops.
    reflect: 0.12,
    rough: 0.42,
    fresnel: 2.6,
    blur: 0.014,
    frost: 0,
    shadowOpacity: 0.14,
    frame,
    lip,
    paint(ctx, size, marks) {
      paintSquares(ctx, size, marks, (squareCtx, x, y, cell, dark, file, rank) => {
        paintWalnutSquare(squareCtx, x, y, cell, dark, file, rank)
        squareCtx.strokeStyle = 'rgba(42, 24, 14, 0.42)'
        squareCtx.lineWidth = 2
        squareCtx.strokeRect(x + 1, y + 1, cell - 2, cell - 2)
      }, '#2c1c12', '#f3e6d2')
    },
  })
}

function crystalBoard(): LookBoard {
  // One glass body, not nested transmissive boxes. Nested glass refracts the dark
  // table and the edge turns into a grey band.
  // Fully open glass. At 0.78 transmission the side lit up as a grey solid.
  // The polished chamfer and the bright foot are what make the thickness readable.
  // The side has to stay visible. Full transmission against the dark table
  // erased the thickness, and a white opaque rim read as plastic.
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0xc2c6c8,
    roughness: 0.04,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.02,
    envMapIntensity: 2.1,
    // Open enough to read as glass, closed enough that the side stays a visible slab.
    transmission: 0.62,
    thickness: 1.45,
    ior: 1.52,
    attenuationColor: new THREE.Color(0x9aa0a2),
    attenuationDistance: 3.2,
  })
  const lip = new THREE.MeshPhysicalMaterial({
    color: 0xe4e6e6,
    roughness: 0.02,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.01,
    envMapIntensity: 1.8,
    transmission: 0.28,
    thickness: 0.08,
    ior: 1.52,
    attenuationColor: new THREE.Color(0xe8eaea),
    attenuationDistance: 1.6,
  })
  const board = createLookBoard({
    // At the playing angle the smoked and frosted faces stay visible. The mirror
    // rises as the camera drops, so pieces still meet their reflections.
    reflect: 0.52,
    rough: 0.0,
    fresnel: 1.35,
    blur: 0.00003,
    frost: 0.16,
    darkMirror: 0.06,
    // Keep the playing surface opaque. A transparent mirror drops out of the
    // transmission pass, so the pieces stop seeing the board and the checker vanishes.
    shadowOpacity: 0.05,
    frame: glass,
    lip,
    showFrame: false,
    showLip: false,
    paint(ctx, size, marks) {
      paintSquares(ctx, size, marks, (squareCtx, x, y, cell, dark) => {
        // Tone mapping drops a dark smoked face toward black and a bright frost
        // toward paper. Paint both faces light and close so the slab reads as
        // smoked glass against frosted glass, not a black-and-white checker.
        // Keep the two faces close. A wide gap reads as a grey checker instead of one glass slab.
        squareCtx.fillStyle = dark ? '#c0c3c4' : '#c8cbca'
        squareCtx.fillRect(x, y, cell, cell)
        if (!dark) {
          const frost = squareCtx.createRadialGradient(x + cell * 0.34, y + cell * 0.3, cell * 0.05, x + cell * 0.5, y + cell * 0.5, cell * 0.82)
          frost.addColorStop(0, 'rgba(255,255,252,0.12)')
          frost.addColorStop(1, 'rgba(176,180,178,0.08)')
          squareCtx.fillStyle = frost
          squareCtx.fillRect(x, y, cell, cell)
          squareCtx.fillStyle = 'rgba(255,255,255,0.1)'
          for (let i = 0; i < 70; i++) {
            const px = x + ((i * 73 + 19) % Math.max(8, cell - 4))
            const py = y + ((i * 47 + 11) % Math.max(8, cell - 4))
            squareCtx.fillRect(px, py, 1.4, 1.4)
          }
        } else {
          const smoke = squareCtx.createLinearGradient(x, y, x + cell, y + cell)
          smoke.addColorStop(0, 'rgba(236,238,238,0.14)')
          smoke.addColorStop(0.45, 'rgba(255,255,255,0.03)')
          smoke.addColorStop(1, 'rgba(40,44,46,0.08)')
          squareCtx.fillStyle = smoke
          squareCtx.fillRect(x, y, cell, cell)
        }
        // A cut line between squares, like a polished glass joint.
        squareCtx.strokeStyle = dark ? 'rgba(220,224,224,0.26)' : 'rgba(240,242,240,0.3)'
        squareCtx.lineWidth = 1.2
        squareCtx.strokeRect(x + 1.5, y + 1.5, cell - 3, cell - 3)
      }, '#1c1e20', '#f4f6f5')
    },
  })
  addGlassBody(board.group, glass, lip)
  return board
}

function addGlassBody(group: THREE.Group, glass: THREE.Material, lip: THREE.Material): void {
  const body = new THREE.Group()
  // Single slab. The playing surface sits on top, and the sides show the thickness.
  const slab = new THREE.Mesh(new THREE.BoxGeometry(8.86, 1.28, 8.86), glass)
  slab.position.y = -0.66
  slab.receiveShadow = true
  body.add(slab)

  const add = (material: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material)
    mesh.position.set(x, y, z)
    body.add(mesh)
  }
  // A thin polished chamfer. A wide bright border reads as plastic.
  add(lip, 8.9, 0.028, 0.045, 0, -0.008, 4.435)
  add(lip, 8.9, 0.028, 0.045, 0, -0.008, -4.435)
  add(lip, 0.045, 0.028, 8.8, 4.435, -0.008, 0)
  add(lip, 0.045, 0.028, 8.8, -4.435, -0.008, 0)
  // A darker glass foot keeps the thickness readable against the table.
  add(glass, 8.9, 0.05, 0.06, 0, -1.28, 4.43)
  add(glass, 8.9, 0.05, 0.06, 0, -1.28, -4.43)
  add(glass, 0.06, 0.05, 8.8, 4.43, -1.28, 0)
  add(glass, 0.06, 0.05, 8.8, -4.43, -1.28, 0)
  group.add(body)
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
