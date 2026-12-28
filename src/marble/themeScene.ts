import * as THREE from 'three'
import { Chess, type Color, type PieceSymbol } from 'chess.js'
import type { BoardOrientation } from '../types'
import { boardPixelRatio } from '../lib/boardPixels'
import { CRYSTAL_ENABLED, type BoardQuality, type ThreeDLook } from '../lib/boardView'
import { STAGE_FIT_INSET } from '../lib/stageLayout'
import { CRYSTAL_FRAME_BOTTOM, createCameraRig } from './cameraRig'
import { createLookBoard, type LookBoard } from './lookBoard'
import { paintLookSquares } from './lookPaint'
import type { LookPieces } from './lookPieces'
import { squareCenter } from './squares'
import type { MarbleScene, MarbleSceneOptions } from './scene'
import { createWalnutStudio, type CrystalStudio } from './studio'
import { disposeWalnutSheets, loadWalnutAssets, paintWalnutSquare, walnutFrameMaps } from './walnut'

export type ThemeSceneOptions = MarbleSceneOptions & {
  look: Exclude<ThreeDLook, 'marble'>
}

export async function createThemeScene(options: ThemeSceneOptions): Promise<MarbleScene> {
  const crystalLook = CRYSTAL_ENABLED && options.look === 'crystal'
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
  // Clear glass clips to white above this. Ebony keeps its own exposure.
  renderer.toneMappingExposure = crystalLook ? 1.06 : 1.2
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  renderer.transmissionResolutionScale = 1

  const scene = new THREE.Scene()
  // A dark surround keeps the walnut from washing out in the board reflection.
  scene.background = new THREE.Color(crystalLook ? 0x1a2228 : 0x3a2c22)
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 80)
  // The glass body sits on layer 1. The playing camera sees it, and the mirror
  // camera stays on layer 0 so the slab cannot feed the board back into itself.
  if (crystalLook) camera.layers.enable(1)
  const rig = createCameraRig(camera)
  rig.setSide(options.orientation)

  if (options.look === 'ebony') await loadWalnutAssets()
  const board = crystalLook ? (await import('./crystalBoard')).crystalBoard() : ebonyBoard()
  if (crystalLook) {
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
    crystalLook ? 0xf7f5f1 : 0xfff6ec,
    crystalLook ? 0x2a2826 : 0x6a4a32,
    crystalLook ? 0.3 : 0.62,
  )
  scene.add(hemi)
  // The board paints its own squares. These lights model the glass facets.
  // A flat fill washed the clear pieces into the pale squares.
  const sun = new THREE.DirectionalLight(crystalLook ? 0xffffff : 0xfff4e8, crystalLook ? 1.95 : 1.48)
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
  const rim = new THREE.DirectionalLight(0xffffff, crystalLook ? 1.22 : 0.52)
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
  if (crystalLook) {
    const spark = new THREE.PointLight(0xffffff, 34, 28, 1.05)
    spark.position.set(3.4, 4.8, 3.2)
    scene.add(spark)
    const sparkBack = new THREE.PointLight(0xffffff, 22, 26, 1.05)
    sparkBack.position.set(-3.6, 4.0, -2.4)
    scene.add(sparkBack)
    const sparkKey = new THREE.PointLight(0xffffff, 28, 20, 1.0)
    sparkKey.position.set(1.4, 5.6, -4.0)
    scene.add(sparkKey)
    const edgeLight = new THREE.DirectionalLight(0xffffff, 0.52)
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
    if (crystalLook) {
      const crystalStudio = await import('./crystalStudio')
      studio = crystalStudio.createCrystalStudio(renderer)
      scene.add(studio.group)
      scene.environment = studio.environment
      // Facet flash comes from the sparkle map. The windows and dark cards
      // have to stay stronger than the pale square under a small piece.
      scene.environmentIntensity = 0.92
      // The glass body was created before the studio. Bind the sparkle map now
      // so the polished edge keeps its own intensity.
      crystalStudio.bindCrystalEnvironment(board.group, studio.environment)
    } else {
      // A warm room, not the daylight sky. The sky turned the polished walnut frame mauve.
      studio = createWalnutStudio(renderer)
      scene.environment = studio.environment
      scene.environmentIntensity = 1.08
    }

    pieces = crystalLook
      ? await (await import('./crystalPieces')).loadCrystalPieces(studio.environment)
      : await (await import('./ebonyPieces')).loadEbonyPieces()
    pieces.setQuality(quality === 'high')
    scene.add(pieces.group)
    ;(window as unknown as { __kl?: unknown }).__kl = { scene, renderer, camera }

    const resize = () => {
      const parent = options.canvas.parentElement
      const width = parent?.clientWidth || options.canvas.clientWidth || 1
      const height = parent?.clientHeight || options.canvas.clientHeight || 1
      if (width < 2 || height < 2) return
      const dpr = boardPixelRatio(width, height, quality, 'theme', window.devicePixelRatio || 1)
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
      setStageFit(on: boolean, inset?: { top: number; right: number; bottom: number; left: number } | null) {
        rig.setFitInset(
          on ? (inset ?? STAGE_FIT_INSET) : null,
          on && crystalLook ? CRYSTAL_FRAME_BOTTOM : undefined,
        )
        resize()
      },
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
      stats() {
        return { triangles: renderer.info.render.triangles, calls: renderer.info.render.calls }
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
      paintLookSquares(ctx, size, marks, (squareCtx, x, y, cell, dark, file, rank) => {
        paintWalnutSquare(squareCtx, x, y, cell, dark, file, rank)
        squareCtx.strokeStyle = 'rgba(42, 24, 14, 0.42)'
        squareCtx.lineWidth = 2
        squareCtx.strokeRect(x + 1, y + 1, cell - 2, cell - 2)
      }, '#2c1c12', '#f3e6d2')
    },
  })
}

