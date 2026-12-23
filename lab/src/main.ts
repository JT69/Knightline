import './style.css'
import * as THREE from 'three'
import { Chess, type Square } from 'chess.js'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { createBoard, squareCenter } from './board'
import { createCameraRig } from './cameraRig'
import { LOOKS, lookById, marbleUrl, type Look, type LookId, type Quality } from './looks'
import type { PieceStyle } from './pieces'
import { configureMarbleTexture } from './marbleMaterial'
import { loadPieceSet, type PieceMaps, type PieceSet } from './pieces'

const app = document.querySelector('#app')
if (!app) throw new Error('Missing app root')

app.innerHTML = `
  <div id="stage"></div>
  <div class="top">
    <div class="row looks" id="looks"></div>
    <p class="blurb" id="blurb"></p>
  </div>
  <div class="bottom">
    <div class="row">
      <button type="button" data-view="reset">Reset view</button>
      <button type="button" data-view="top">Top</button>
      <button type="button" data-view="black">Black side</button>
    </div>
    <div class="row" style="margin-top:8px">
      <button type="button" data-quality="high" class="active">High</button>
      <button type="button" data-quality="smooth">Smooth</button>
      <button type="button" id="reset-pos">Reset position</button>
    </div>
    <p class="status" id="status">White to move</p>
    <p class="credits">Marble lab, not the live game. <a href="./LICENSES.txt">Licences and credits</a></p>
  </div>
  <div id="overlay">
    <div>
      <h1 id="overlay-title">Loading the marble set</h1>
      <p id="overlay-copy">Preparing the board and pieces.</p>
      <div class="bar"><span id="overlay-bar"></span></div>
    </div>
  </div>
`

const stage = document.querySelector('#stage') as HTMLDivElement
const overlay = document.querySelector('#overlay') as HTMLDivElement
const overlayTitle = document.querySelector('#overlay-title') as HTMLElement
const overlayCopy = document.querySelector('#overlay-copy') as HTMLElement
const overlayBar = document.querySelector('#overlay-bar') as HTMLElement
const statusEl = document.querySelector('#status') as HTMLElement
const blurbEl = document.querySelector('#blurb') as HTMLElement
const looksEl = document.querySelector('#looks') as HTMLElement

for (const look of LOOKS) {
  const button = document.createElement('button')
  button.type = 'button'
  button.dataset.look = look.id
  button.textContent = look.name
  if (look.id === 'day') button.classList.add('active')
  looksEl.append(button)
}

function showMessage(title: string, copy: string): void {
  overlay.classList.remove('hidden')
  overlayTitle.textContent = title
  overlayCopy.textContent = copy
  overlayBar.parentElement?.classList.add('hidden')
}

function setProgress(value: number, copy: string): void {
  overlayBar.style.width = `${Math.round(value * 100)}%`
  overlayCopy.textContent = copy
}

if (!webglAvailable()) {
  showMessage('WebGL is unavailable', 'This browser cannot draw the 3D marble board. Try Safari or Chrome with graphics acceleration on.')
} else {
  void start().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : 'The marble board failed to load.'
    showMessage('Could not load the board', message)
  })
}

function pieceStyle(look: Look): PieceStyle {
  return {
    whiteRough: look.pieceRoughness,
    blackRough: look.blackRoughness,
    clearcoatRoughness: look.clearcoatRoughness,
    whiteLift: look.whiteLift,
    blackLift: look.blackLift,
    whiteEnv: look.pieceEnv,
    blackEnv: look.blackEnv,
    whiteClearcoat: look.pieceClearcoat,
    blackClearcoat: look.blackClearcoat,
    whiteContrast: look.whiteContrast,
    blackContrast: look.blackContrast,
    whitePivot: look.whitePivot,
    blackPivot: look.blackPivot,
  }
}

function webglAvailable(): boolean {
  try {
    const canvas = document.createElement('canvas')
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'))
  } catch {
    return false
  }
}

async function start(): Promise<void> {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' })
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  stage.append(renderer.domElement)

  renderer.domElement.addEventListener('webglcontextlost', (event) => {
    event.preventDefault()
    showMessage('Graphics context lost', 'The 3D view stopped. Reload the page to restore the marble board.')
  })

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 80)
  const rig = createCameraRig(camera)
  const pmrem = new THREE.PMREMGenerator(renderer)
  const chess = new Chess()
  const board = createBoard()
  scene.add(board.group)

  const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 0.55)
  scene.add(hemi)
  const sun = new THREE.DirectionalLight(0xffffff, 2.2)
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
  const rim = new THREE.DirectionalLight(0xffffff, 0.4)
  rim.position.set(-5, 3.5, -4)
  scene.add(rim)

  let quality: Quality = 'high'
  let lookId: LookId = 'day'
  let pieces: PieceSet | null = null
  let selected: string | null = null
  let animating = false
  let running = false
  let last = performance.now()
  let frames = 0
  let fps = 0
  let fpsStamp = performance.now()
  const textureCache = new Map<string, THREE.Texture>()
  const hdriCache = new Map<string, THREE.Texture>()

  const loader = new THREE.TextureLoader()

  const loadTexture = async (url: string, color: boolean) => {
    const hit = textureCache.get(url)
    if (hit) return hit
    const texture = await loader.loadAsync(url)
    configureMarbleTexture(texture, color)
    textureCache.set(url, texture)
    return texture
  }

  const loadMaps = async (id: string, q: Quality): Promise<PieceMaps> => {
    const [color, normal, rough] = await Promise.all([
      loadTexture(marbleUrl(id, q, 'color'), true),
      loadTexture(marbleUrl(id, 'smooth', 'normal'), false),
      loadTexture(marbleUrl(id, 'smooth', 'rough'), false),
    ])
    if (q === 'high') {
      void loadTexture(marbleUrl(id, 'high', 'color'), true)
    }
    return { color, normal, rough }
  }

  const applyLook = async (id: LookId) => {
    lookId = id
    const look = lookById(id)
    blurbEl.textContent = look.blurb
    for (const button of looksEl.querySelectorAll('button')) {
      button.classList.toggle('active', button.dataset.look === id)
    }
    setProgress(0.35, `Loading ${look.name}`)
    const [light, dark, white, black, hdri] = await Promise.all([
      loadTexture(marbleUrl(look.lightMarble, 'smooth', 'color'), true),
      loadTexture(marbleUrl(look.darkMarble, 'smooth', 'color'), true),
      loadMaps(look.whitePiece, 'smooth'),
      loadMaps(look.blackPiece, 'smooth'),
      loadHdri(look.hdri),
    ])
    const frameId = look.frame === 'onyx' ? look.darkMarble : look.lightMarble
    const frameMaps = look.frame === 'brass' ? null : await loadMaps(frameId, 'smooth')
    board.setLook(look, light, dark, frameMaps)
    pieces?.restyle(white, black, pieceStyle(look))
    scene.background = new THREE.Color(look.background)
    scene.environment = pmrem.fromEquirectangular(hdri).texture
    scene.environmentIntensity = look.environment
    scene.fog = new THREE.Fog(look.fog, 22, 48)
    renderer.toneMappingExposure = look.exposure
    sun.color.set(look.sunColor)
    sun.intensity = look.sunIntensity
    hemi.intensity = look.fillIntensity
    rim.intensity = look.rimIntensity
    renderer.shadowMap.needsUpdate = true
    invalidate()
    if (quality === 'high') {
      void sharpen(id)
    }
  }

  const sharpen = async (id: LookId) => {
    const look = lookById(id)
    const [sharpLight, sharpDark, sharpWhite, sharpBlack] = await Promise.all([
      loadTexture(marbleUrl(look.lightMarble, 'high', 'color'), true),
      loadTexture(marbleUrl(look.darkMarble, 'high', 'color'), true),
      loadMaps(look.whitePiece, 'high'),
      loadMaps(look.blackPiece, 'high'),
    ])
    if (lookId !== id || quality !== 'high') return
    const frameId = look.frame === 'onyx' ? look.darkMarble : look.lightMarble
    const frameMaps = look.frame === 'brass' ? null : await loadMaps(frameId, 'high')
    board.setLook(look, sharpLight, sharpDark, frameMaps)
    pieces?.restyle(sharpWhite, sharpBlack, pieceStyle(look))
    invalidate()
  }

  const loadHdri = async (file: string) => {
    const hit = hdriCache.get(file)
    if (hit) return hit
    const texture = await new HDRLoader().loadAsync(`./assets/hdri/${file}`)
    texture.mapping = THREE.EquirectangularReflectionMapping
    hdriCache.set(file, texture)
    return texture
  }

  const places = () => {
    const list: { square: string; color: 'w' | 'b'; type: 'k' | 'q' | 'r' | 'b' | 'n' | 'p' }[] = []
    for (const row of chess.board()) {
      for (const cell of row) {
        if (cell) list.push({ square: cell.square, color: cell.color, type: cell.type })
      }
    }
    return list
  }

  const refreshStatus = () => {
    if (chess.isCheckmate()) statusEl.textContent = chess.turn() === 'w' ? 'Black wins by checkmate' : 'White wins by checkmate'
    else if (chess.isDraw()) statusEl.textContent = 'Draw'
    else if (chess.isCheck()) statusEl.textContent = `${chess.turn() === 'w' ? 'White' : 'Black'} to move, in check`
    else statusEl.textContent = `${chess.turn() === 'w' ? 'White' : 'Black'} to move`
  }

  const legalTargets = (square: string) => chess.moves({ square: square as Square, verbose: true }).map((move) => move.to as string)

  const resize = () => {
    const width = stage.clientWidth
    const height = stage.clientHeight
    const dpr = quality === 'high' ? Math.min(window.devicePixelRatio || 1, 2.5) : Math.min(window.devicePixelRatio || 1, 1.5)
    renderer.setPixelRatio(dpr)
    renderer.setSize(width, height, false)
    rig.resize(width, height)
    invalidate()
  }

  const invalidate = () => {
    if (running) return
    running = true
    last = performance.now()
    requestAnimationFrame(tick)
  }

  const tick = (now: number) => {
    const dt = Math.min(0.25, (now - last) / 1000)
    last = now
    const moving = rig.update(dt)
    frames += 1
    if (now - fpsStamp > 500) {
      fps = Math.round((frames * 1000) / (now - fpsStamp))
      frames = 0
      fpsStamp = now
    }
    renderer.render(scene, camera)
    if (moving || animating) requestAnimationFrame(tick)
    else running = false
  }

  setProgress(0.15, 'Loading the sculpted pieces')
  pieces = await loadPieceSet()
  scene.add(pieces.group)
  pieces.sync(places())
  setProgress(0.55, 'Loading Day Marble')
  await applyLook('day')
  resize()
  renderer.shadowMap.needsUpdate = true
  invalidate()
  overlay.classList.add('hidden')

  const raycaster = new THREE.Raycaster()
  const pointer = new THREE.Vector2()
  let downX = 0
  let downY = 0

  const eventPoint = (event: PointerEvent) => {
    const rect = renderer.domElement.getBoundingClientRect()
    return { x: event.clientX - rect.left, y: event.clientY - rect.top }
  }

  renderer.domElement.addEventListener('pointerdown', (event) => {
    try {
      renderer.domElement.setPointerCapture(event.pointerId)
    } catch {
      // Synthetic test events may not own a pointer.
    }
    const p = eventPoint(event)
    downX = p.x
    downY = p.y
    rig.beginPointer(event.pointerId, p.x, p.y)
    invalidate()
  })
  renderer.domElement.addEventListener('pointermove', (event) => {
    const p = eventPoint(event)
    rig.movePointer(event.pointerId, p.x, p.y)
    invalidate()
  })
  const endPointer = (event: PointerEvent) => {
    const p = eventPoint(event)
    const dragged = rig.wasGesture() || Math.hypot(p.x - downX, p.y - downY) > 8
    rig.endPointer(event.pointerId)
    if (!dragged && !animating) tap(p.x, p.y)
    invalidate()
  }
  renderer.domElement.addEventListener('pointerup', endPointer)
  renderer.domElement.addEventListener('pointercancel', (event) => {
    rig.endPointer(event.pointerId)
  })

  const tap = (x: number, y: number) => {
    const rect = renderer.domElement.getBoundingClientRect()
    pointer.x = (x / rect.width) * 2 - 1
    pointer.y = -(y / rect.height) * 2 + 1
    raycaster.setFromCamera(pointer, camera)
    const pieceSquare = pieces?.pickSquare(raycaster) ?? null
    const hit = pieceSquare ? null : raycaster.intersectObject(board.pickPlane)[0]
    const square = pieceSquare ?? (hit ? board.squareFromPoint(hit.point) : null)
    if (!square) {
      selected = null
      board.showMarks(null, [])
      invalidate()
      return
    }
    if (selected && legalTargets(selected).includes(square)) {
      void playMove(selected, square)
      return
    }
    const piece = chess.get(square as Square)
    if (piece && piece.color === chess.turn()) {
      selected = square
      board.showMarks(selected, legalTargets(selected))
    } else {
      selected = null
      board.showMarks(null, [])
    }
    invalidate()
  }

  const playMove = async (from: string, to: string) => {
    const mover = pieces?.actorAt(from)
    const preview = chess.moves({ square: from as Square, verbose: true }).find((item) => item.to === to)
    const capturedSquare = preview?.captured ? ((preview.flags.includes('e') ? `${to[0]}${from[1]}` : to) as Square) : null
    const captured = capturedSquare ? pieces?.actorAt(capturedSquare) : undefined
    const move = chess.move({
      from: from as Square,
      to: to as Square,
      promotion: preview?.promotion ? 'q' : undefined,
    })
    if (!move || !mover) return
    selected = null
    board.showMarks(null, [])
    refreshStatus()
    animating = true
    invalidate()
    const start = squareCenter(from)
    const end = squareCenter(to)
    const capturedActor = move.captured ? captured : undefined
    await animate(280, (t) => {
      const ease = t * t * (3 - 2 * t)
      mover.root.position.lerpVectors(start, end, ease)
      mover.root.position.y = Math.sin(Math.PI * ease) * 0.35
      if (capturedActor) {
        capturedActor.root.scale.setScalar(1 - ease)
        capturedActor.root.position.y = -ease * 0.2
      }
    })
    mover.root.position.y = 0
    mover.square = to
    if (captured) captured.root.visible = false
    pieces?.sync(places())
    animating = false
    renderer.shadowMap.needsUpdate = true
    refreshStatus()
    invalidate()
  }

  const animate = (ms: number, step: (t: number) => void) =>
    new Promise<void>((resolve) => {
      const t0 = performance.now()
      const frame = (now: number) => {
        const t = Math.min(1, (now - t0) / ms)
        step(t)
        invalidate()
        if (t < 1) requestAnimationFrame(frame)
        else resolve()
      }
      requestAnimationFrame(frame)
    })

  looksEl.addEventListener('click', (event) => {
    const button = (event.target as HTMLElement).closest('button')
    const id = button?.dataset.look as LookId | undefined
    if (!id || id === lookId) return
    overlay.classList.remove('hidden')
    overlayBar.parentElement?.classList.remove('hidden')
    void applyLook(id).then(() => overlay.classList.add('hidden'))
  })

  document.querySelector('.bottom')?.addEventListener('click', (event) => {
    const button = (event.target as HTMLElement).closest('button')
    if (!button) return
    if (button.dataset.view === 'reset') rig.reset()
    if (button.dataset.view === 'top') rig.top()
    if (button.dataset.view === 'black') rig.blackSide()
    if (button.dataset.quality) {
      quality = button.dataset.quality as Quality
      for (const item of document.querySelectorAll('[data-quality]')) {
        item.classList.toggle('active', (item as HTMLElement).dataset.quality === quality)
      }
      board.setQuality(quality === 'high')
      sun.shadow.mapSize.set(quality === 'high' ? 2048 : 1024, quality === 'high' ? 2048 : 1024)
      resize()
      void applyLook(lookId)
    }
    if (button.id === 'reset-pos') {
      chess.reset()
      selected = null
      board.showMarks(null, [])
      pieces?.sync(places())
      refreshStatus()
      renderer.shadowMap.needsUpdate = true
    }
    invalidate()
  })

  window.addEventListener('resize', resize)

  Object.assign(window, {
    __lab: {
      fen: () => chess.fen(),
      look: () => lookId,
      quality: () => quality,
      phi: () => rig.phi(),
      theta: () => rig.theta(),
      radius: () => rig.radius(),
      cameraY: () => camera.position.y,
      fps: () => fps,
      selected: () => selected,
      screen: (square: string) => {
        const c = squareCenter(square)
        const v = c.clone().project(camera)
        const rect = renderer.domElement.getBoundingClientRect()
        return {
          x: rect.left + (v.x * 0.5 + 0.5) * rect.width,
          y: rect.top + (-v.y * 0.5 + 0.5) * rect.height,
        }
      },
    },
  })
}
