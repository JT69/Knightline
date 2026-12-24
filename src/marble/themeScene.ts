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
  renderer.toneMappingExposure = options.look === 'crystal' ? 1.38 : 1.2
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  renderer.transmissionResolutionScale = 1

  const scene = new THREE.Scene()
  // A dark surround keeps the walnut from washing out in the board reflection.
  scene.background = new THREE.Color(options.look === 'crystal' ? 0x1a2228 : 0x3a2c22)
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 80)
  // The glass body sits on layer 1. The playing camera sees it, and the mirror
  // camera stays on layer 0 so the slab cannot feed the board back into itself.
  if (options.look === 'crystal') camera.layers.enable(1)
  const rig = createCameraRig(camera)
  rig.setSide(options.orientation)

  if (options.look === 'ebony') await loadWalnutAssets()
  const board = options.look === 'crystal' ? crystalBoard() : ebonyBoard()
  if (options.look === 'crystal') {
    // Reflector clones the playing camera, including layer 1. Keep the mirror on
    // the base layer so the glass body cannot reflect the board back into itself.
    const reflector = board.reflector
    const renderMirror = reflector.onBeforeRender
    reflector.onBeforeRender = function (renderer, mirrorScene, viewCamera, geometry, material, group) {
      reflector.getReflectionCamera(viewCamera).layers.mask = 1
      renderMirror.call(reflector, renderer, mirrorScene, viewCamera, geometry, material, group)
    }
  }
  scene.add(board.group)

  const hemi = new THREE.HemisphereLight(
    options.look === 'crystal' ? 0xf7f5f1 : 0xfff6ec,
    options.look === 'crystal' ? 0x2a2826 : 0x6a4a32,
    options.look === 'crystal' ? 0.62 : 0.62,
  )
  scene.add(hemi)
  const sun = new THREE.DirectionalLight(options.look === 'crystal' ? 0xffffff : 0xfff4e8, options.look === 'crystal' ? 3.05 : 1.48)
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
  const rim = new THREE.DirectionalLight(0xffffff, options.look === 'crystal' ? 1.85 : 0.52)
  rim.position.set(-5, 3.5, -4)
  scene.add(rim)
  if (options.look === 'ebony') {
    // Light the near frame face with warm light so the vertical walnut does not go grey.
    // A soft warm fill, low enough that the near frame stays walnut instead of washing grey.
    const fill = new THREE.DirectionalLight(0xfff1e4, 0.48)
    fill.position.set(0.4, 2.2, -6.5)
    scene.add(fill)
    const sideFill = new THREE.DirectionalLight(0xfff4ea, 0.38)
    sideFill.position.set(5.8, 1.8, -2.4)
    scene.add(sideFill)
    const backFill = new THREE.DirectionalLight(0xfff6ee, 0.32)
    backFill.position.set(-4.5, 1.6, 5.5)
    scene.add(backFill)
  }
  if (options.look === 'crystal') {
    const spark = new THREE.PointLight(0xffffff, 52, 28, 1.05)
    spark.position.set(3.4, 4.8, 3.2)
    scene.add(spark)
    const sparkBack = new THREE.PointLight(0xffffff, 36, 26, 1.05)
    sparkBack.position.set(-3.6, 4.0, -2.4)
    scene.add(sparkBack)
    const sparkKey = new THREE.PointLight(0xffffff, 44, 20, 1.0)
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
      scene.environmentIntensity = 1.55
    } else {
      // A warm room, not the daylight sky. The sky turned the polished walnut frame mauve.
      studio = createWalnutStudio(renderer)
      scene.environment = studio.environment
      scene.environmentIntensity = 1.08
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
    // Light and dark pieces use this same mix. The ivory image is simply lighter.
    // Same polish on every square, so ivory and ebony both leave a reflection.
    // A lower mix hid the dark pieces once the camera dropped to the base.
    reflect: 0.38,
    rough: 0.22,
    fresnel: 1.65,
    blur: 0.007,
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
    color: 0xd5d8d6,
    roughness: 0.02,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.012,
    envMapIntensity: 2.1,
    // Open glass. The dark table shows through the side, and the polished
    // chamfer keeps the thickness readable instead of a white plastic rim.
    transmission: 0.92,
    thickness: 1.7,
    ior: 1.52,
    attenuationColor: new THREE.Color(0xc5cbcc),
    attenuationDistance: 4.6,
  })
  const lip = new THREE.MeshPhysicalMaterial({
    color: 0xf2f4f3,
    roughness: 0.012,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.008,
    envMapIntensity: 2.4,
    transmission: 0.35,
    thickness: 0.08,
    ior: 1.52,
    attenuationColor: new THREE.Color(0xe7eceb),
    attenuationDistance: 1.8,
  })
  const board = createLookBoard({
    // Both faces share the same mirror so the slab reads as one piece of glass.
    // Fresnel still lifts the reflection when the camera drops.
    reflect: 0.56,
    rough: 0.0,
    fresnel: 1.35,
    blur: 0.00004,
    // Dark squares are frosted glass. The polish difference is what makes the
    // checker readable without turning the slab into black and white tiles.
    frost: 0.28,
    darkMirror: 0.04,
    // Keep the playing surface opaque. A transparent mirror drops out of the
    // transmission pass, so the pieces stop seeing the board and the checker vanishes.
    shadowOpacity: 0.04,
    frame: glass,
    lip,
    showFrame: false,
    showLip: false,
    paint(ctx, size, marks) {
      // Both faces are the same grey glass, so every glyph uses the dark ink.
      paintSquares(ctx, size, marks, (squareCtx, x, y, cell, dark) => {
        // Clear polished glass against smoked glass. Both stay in a glass palette,
        // and the alternation has to read at a glance from the playing view.
        if (dark) {
          squareCtx.fillStyle = '#2e3d41'
          // Alpha 240 marks the frosted face. Fully transparent pixels store as black.
          squareCtx.globalAlpha = 240 / 255
          squareCtx.fillRect(x, y, cell, cell)
          squareCtx.globalAlpha = 1
          const smoke = squareCtx.createLinearGradient(x, y, x + cell, y + cell)
          smoke.addColorStop(0, 'rgba(28, 38, 42, 0.28)')
          smoke.addColorStop(1, 'rgba(90, 108, 112, 0.12)')
          squareCtx.fillStyle = smoke
          squareCtx.fillRect(x, y, cell, cell)
        } else {
          squareCtx.fillStyle = '#c9d3d1'
          squareCtx.fillRect(x, y, cell, cell)
          const polish = squareCtx.createRadialGradient(
            x + cell * 0.32, y + cell * 0.28, cell * 0.04,
            x + cell * 0.5, y + cell * 0.5, cell * 0.78,
          )
          polish.addColorStop(0, 'rgba(255, 255, 252, 0.34)')
          polish.addColorStop(1, 'rgba(186, 200, 198, 0.08)')
          squareCtx.fillStyle = polish
          squareCtx.fillRect(x, y, cell, cell)
        }
        squareCtx.strokeStyle = dark ? 'rgba(214, 226, 228, 0.28)' : 'rgba(70, 84, 86, 0.28)'
        squareCtx.lineWidth = 1.25
        squareCtx.strokeRect(x + 1.5, y + 1.5, cell - 3, cell - 3)
      }, '#163033', '#f4f8f7')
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
  // Layer 1 keeps the slab out of the mirror. A low camera otherwise reflects
  // the slab's view of the board, and that feedback paints a checker on the glass.
  slab.layers.set(1)
  body.add(slab)

  const add = (material: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material)
    mesh.position.set(x, y, z)
    mesh.layers.set(1)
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
