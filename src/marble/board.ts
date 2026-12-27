import * as THREE from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'
import { createMarbleMaterial } from './marbleMaterial'

export interface StoneMaps {
  color: THREE.Texture
  normal: THREE.Texture
  rough: THREE.Texture
}

export interface BoardMarks {
  selected: string | null
  destinations: string[]
  occupied: Record<string, boolean>
  lastMove: { from: string; to: string } | null
  checkSquare: string | null
  arrows: { from: string; to: string; color: string }[]
  showCoordinates: boolean
  orientation: 'white' | 'black'
}

export interface BoardView {
  group: THREE.Group
  reflector: Reflector
  setStone: (light: THREE.Texture, dark: THREE.Texture, frame: StoneMaps) => void
  setQuality: (high: boolean) => void
  showMarks: (marks: BoardMarks) => void
  squareFromPoint: (point: THREE.Vector3) => string | null
  pickPlane: THREE.Mesh
  dispose: () => void
}

export function squareCenter(square: string): THREE.Vector3 {
  const file = square.charCodeAt(0) - 97
  const rank = Number(square[1]) - 1
  // a-file sits on +x so White, looking from -z, sees the a-file on the left.
  return new THREE.Vector3(3.5 - file, 0, rank - 3.5)
}

export function createBoard(finish: 'marble' | 'jade' = 'marble'): BoardView {
  const group = new THREE.Group()
  const boardTexture = new THREE.CanvasTexture(document.createElement('canvas'))
  boardTexture.colorSpace = THREE.SRGBColorSpace
  boardTexture.anisotropy = 8

  const geometry = new THREE.PlaneGeometry(8, 8)
  const reflector = new Reflector(geometry, {
    clipBias: 0.002,
    textureWidth: 1024,
    textureHeight: 1024,
    multisample: 4,
    shader: boardShader(boardTexture, finish),
  })
  // Reflector clones shader uniforms, including the board texture. The clone keeps
  // its own upload version, so later canvas paints would never reach the GPU.
  const boardMaterial = reflector.material as THREE.ShaderMaterial
  boardMaterial.uniforms.boardMap.value = boardTexture
  if (boardMaterial.uniforms.uJade) boardMaterial.uniforms.uJade.value = finish === 'jade' ? 1 : 0
  reflector.rotation.x = -Math.PI / 2
  group.add(reflector)

  const shadowMat = new THREE.ShadowMaterial({ opacity: 0.28 })
  const shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(8.02, 8.02), shadowMat)
  shadowPlane.rotation.x = -Math.PI / 2
  shadowPlane.position.y = 0.0015
  shadowPlane.receiveShadow = true
  group.add(shadowPlane)

  const frame = new THREE.Mesh(
    new THREE.BoxGeometry(8.72, 0.22, 8.72),
    new THREE.MeshPhysicalMaterial({ color: 0xe7e1d6, roughness: 0.28, metalness: 0.04, clearcoat: 0.6 }),
  )
  frame.position.y = -0.13
  frame.receiveShadow = true
  frame.castShadow = true
  group.add(frame)

  const lip = new THREE.Group()
  const addLip = (w: number, d: number, x: number, z: number) => {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(w, 0.07, d),
      new THREE.MeshPhysicalMaterial({ color: 0xd9d1c4, roughness: 0.22, metalness: 0.08, clearcoat: 0.8 }),
    )
    mesh.position.set(x, 0.012, z)
    mesh.receiveShadow = true
    mesh.castShadow = true
    lip.add(mesh)
  }
  addLip(8.78, 0.36, 0, 4.2)
  addLip(8.78, 0.36, 0, -4.2)
  addLip(0.36, 8.04, 4.2, 0)
  addLip(0.36, 8.04, -4.2, 0)
  group.add(lip)

  const marks = new THREE.Group()
  group.add(marks)

  const pickPlane = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), new THREE.MeshBasicMaterial({ visible: false }))
  pickPlane.rotation.x = -Math.PI / 2
  pickPlane.position.y = 0.01
  group.add(pickPlane)

  let lightMap: THREE.Texture | null = null
  let darkMap: THREE.Texture | null = null
  let lastMarks: BoardMarks | null = null

  const paint = () => {
    if (!lightMap || !darkMap || !lastMarks) return
    paintBoard(boardTexture, lightMap, darkMap, lastMarks, finish)
  }

  return {
    group,
    reflector,
    setStone(light, dark, frameMaps) {
      lightMap = light
      darkMap = dark
      const stone = createMarbleMaterial({
        colorMap: frameMaps.color,
        normalMap: frameMaps.normal,
        roughMap: frameMaps.rough,
        scale: 1.15,
        offset: new THREE.Vector3(0.35, 0.2, 0.15),
        roughness: 0.22,
        clearcoat: 0.62,
        clearcoatRoughness: 0.07,
        lift: finish === 'jade' ? 1.02 : 0.62,
        contrast: finish === 'jade' ? 1.12 : 2.4,
        pivot: finish === 'jade' ? 0.32 : 0.82,
        envIntensity: finish === 'jade' ? 0.72 : 0.9,
        bump: finish === 'jade' ? 0.62 : 0.85,
        glow: finish === 'jade' ? 0.18 : 0,
        sss: finish === 'jade' ? 0.28 : 0,
        scatter: finish === 'jade' ? 0x1a5a34 : 0x000000,
        sheen: finish === 'jade' ? 0.35 : 0,
        sheenColor: finish === 'jade' ? 0x2a7a48 : 0x000000,
      })
      const previousFrame = frame.material
      frame.material = stone
      lip.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          const previous = obj.material
          obj.material = stone
          if (previous instanceof THREE.Material && previous !== previousFrame) previous.dispose()
        }
      })
      if (previousFrame instanceof THREE.Material) previousFrame.dispose()
      paint()
    },
    setQuality(high) {
      const size = high ? 1024 : 512
      reflector.getRenderTarget().setSize(size, size)
    },
    showMarks(next) {
      lastMarks = next
      marks.clear()
      if (next.selected) {
        marks.add(ring(next.selected, 0x1a140c, 0.4, 0.12))
        marks.add(ring(next.selected, 0xffe08a, 0.42, 0.08))
      }
      for (const square of next.destinations) {
        if (next.occupied[square]) {
          marks.add(ring(square, 0x1a140c, 0.3, 0.12))
          marks.add(ring(square, 0xfff6df, 0.32, 0.08))
        } else {
          marks.add(ring(square, 0x1a140c, 0.16, 0.1))
          marks.add(ring(square, 0xfff4d2, 0.18, 0.07))
        }
      }
      for (const arrow of next.arrows) marks.add(arrowMesh(arrow.from, arrow.to, arrow.color))
      paint()
    },
    squareFromPoint(point) {
      const file = Math.floor(4 - point.x)
      const rank = Math.floor(point.z + 4)
      if (file < 0 || file > 7 || rank < 0 || rank > 7) return null
      return `${String.fromCharCode(97 + file)}${rank + 1}`
    },
    pickPlane,
    dispose() {
      boardTexture.dispose()
      reflector.dispose()
    },
  }
}

function boardShader(boardMap: THREE.Texture, finish: 'marble' | 'jade'): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      color: { value: null },
      tDiffuse: { value: null },
      textureMatrix: { value: null },
      boardMap: { value: boardMap },
      uReflect: { value: 0.52 },
      uRough: { value: 0.06 },
      uJade: { value: finish === 'jade' ? 1 : 0 },
    },
    vertexShader: /* glsl */ `
      uniform mat4 textureMatrix;
      varying vec4 vReflectUv;
      varying vec2 vBoardUv;
      varying vec3 vWorld;
      void main() {
        vBoardUv = uv;
        vReflectUv = textureMatrix * vec4(position, 1.0);
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D tDiffuse;
      uniform sampler2D boardMap;
      uniform float uReflect;
      uniform float uRough;
      uniform float uJade;
      varying vec4 vReflectUv;
      varying vec2 vBoardUv;
      varying vec3 vWorld;
      void main() {
        vec3 board = texture2D(boardMap, vBoardUv).rgb;
        vec3 refl = texture2DProj(tDiffuse, vReflectUv).rgb;
        vec3 viewDir = normalize(cameraPosition - vWorld);
        float fresnel = pow(1.0 - max(viewDir.y, 0.0), 2.2);
        float mirror = mix(uReflect * 0.62, min(uReflect + 0.34, 0.9), fresnel);
        mirror *= 1.0 - uRough * 0.25;
        float dark = 1.0 - smoothstep(0.18, 0.55, dot(board, vec3(0.3, 0.5, 0.2)));
        mirror *= mix(1.0, 0.84, dark);
        vec3 lit = board * mix(1.04, 1.08, dark);
        vec3 color = mix(lit, refl, mirror);
        // Dark squares were mixing in the pale sky reflection, which lifted the
        // charcoal marble to mid grey and tinted it blue. Keep the stone, and
        // add only a soft neutral sheen so the polish and veins stay visible.
        float charcoal = 1.0 - smoothstep(0.16, 0.46, dot(board, vec3(0.3, 0.5, 0.2)));
        float reflLuma = dot(max(refl, vec3(0.0)), vec3(0.30, 0.50, 0.20));
        vec3 softRefl = mix(vec3(reflLuma), refl, 0.22);
        softRefl = softRefl / (vec3(1.0) + softRefl * 1.6);
        float sheen = mix(0.12, 0.26, fresnel) * (1.0 - uRough * 0.25);
        vec3 polished = board * 0.90 + softRefl * sheen * (1.0 - board);
        color = mix(color, polished, charcoal);
        if (uJade > 0.5) {
          // Pale sky reflections were bleaching the celadon squares. Keep the
          // polish, but tint the reflection so both square colours stay jade.
          vec3 jadeRefl = mix(refl, refl * vec3(0.72, 1.0, 0.78), 0.55);
          float jadeMirror = mix(0.24, 0.46, fresnel);
          color = mix(board * 1.02, jadeRefl, jadeMirror);
          float jadeDark = 1.0 - smoothstep(0.12, 0.38, dot(board, vec3(0.28, 0.55, 0.22)));
          vec3 jadeSoft = board * 0.94 + jadeRefl * mix(0.14, 0.28, fresnel) * (1.0 - board);
          color = mix(color, jadeSoft, jadeDark);
        }
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
}

function paintBoard(
  texture: THREE.CanvasTexture,
  light: THREE.Texture,
  dark: THREE.Texture,
  marks: BoardMarks,
  finish: 'marble' | 'jade',
): void {
  const size = 2048
  const canvas = texture.image as HTMLCanvasElement
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const cell = size / 8
  ctx.fillStyle = '#cfc6b8'
  ctx.fillRect(0, 0, size, size)
  const lightImg = light.image as CanvasImageSource
  const darkImg = dark.image as CanvasImageSource
  for (let rank = 0; rank < 8; rank++) {
    for (let file = 0; file < 8; file++) {
      // Plane UVs run opposite the file index, so this parity puts the dark marble on a1.
      const darkSquare = (file + rank) % 2 === 0
      const img = darkSquare ? darkImg : lightImg
      // The board plane shows this canvas rotated 180 degrees, so paint the
      // opposite file and rank. Square colours stay correct either way.
      const x = (7 - file) * cell
      const y = rank * cell
      const inset = 3
      ctx.save()
      ctx.beginPath()
      ctx.rect(x + inset, y + inset, cell - inset * 2, cell - inset * 2)
      ctx.clip()
      const seed = file * 17 + rank * 31 + (darkSquare ? 9 : 3)
      const rot = ((seed % 4) * Math.PI) / 2
      const scale = 0.72 + (seed % 5) * 0.05
      ctx.translate(x + cell / 2, y + cell / 2)
      ctx.rotate(rot)
      ctx.scale(scale, scale)
      const ox = ((seed * 37) % 180) - 90
      const oy = ((seed * 53) % 180) - 90
      ctx.filter =
        finish === 'jade'
          ? darkSquare
            ? 'brightness(1.12) contrast(1.16) saturate(1.18)'
            : 'contrast(1.1) brightness(0.98) saturate(1.16)'
          : darkSquare
            ? 'brightness(1.55) contrast(1.28)'
            : 'contrast(2.1) brightness(0.97)'
      ctx.drawImage(img, -cell * 0.95 + ox, -cell * 0.95 + oy, cell * 1.9, cell * 1.9)
      ctx.filter = 'none'
      ctx.restore()
      const square = `${String.fromCharCode(97 + file)}${rank + 1}`
      if (marks.checkSquare === square) {
        ctx.fillStyle = 'rgba(214, 48, 40, 0.62)'
        ctx.fillRect(x + inset, y + inset, cell - inset * 2, cell - inset * 2)
      } else if (marks.lastMove?.to === square) {
        ctx.fillStyle = 'rgba(240, 188, 64, 0.55)'
        ctx.fillRect(x + inset, y + inset, cell - inset * 2, cell - inset * 2)
      } else if (marks.lastMove?.from === square) {
        ctx.fillStyle = 'rgba(240, 188, 64, 0.38)'
        ctx.fillRect(x + inset, y + inset, cell - inset * 2, cell - inset * 2)
      }
      if (marks.showCoordinates) drawCoordinate(ctx, square, file, rank, x, y, cell, darkSquare, marks.orientation, finish)
    }
  }
  texture.needsUpdate = true
}

/** Which edges carry a glyph, and whether that glyph is painted upside down. */
export function marbleCoordinateLayout(
  orientation: 'white' | 'black',
  file: number,
  rank: number,
): { file: boolean; rank: boolean; flip: boolean } {
  return {
    rank: orientation === 'white' ? rank === 0 : rank === 7,
    file: orientation === 'white' ? file === 0 : file === 7,
    // The board plane shows this canvas rotated 180 degrees. White looks from
    // the near side, so the glyph is painted upside down and lands upright.
    // Black looks from the far side, which turns the same canvas upright again.
    flip: orientation === 'white',
  }
}

function drawCoordinate(
  ctx: CanvasRenderingContext2D,
  square: string,
  file: number,
  rank: number,
  x: number,
  y: number,
  cell: number,
  darkSquare: boolean,
  orientation: 'white' | 'black',
  finish: 'marble' | 'jade' = 'marble',
) {
  const layout = marbleCoordinateLayout(orientation, file, rank)
  if (!layout.rank && !layout.file) return
  ctx.fillStyle = finish === 'jade' ? (darkSquare ? '#e7f6ea' : '#123024') : darkSquare ? '#f4f1ea' : '#2a241c'
  ctx.font = `700 ${Math.round(cell * 0.22)}px sans-serif`
  const stamp = (
    text: string,
    tx: number,
    ty: number,
    align: CanvasTextAlign,
    baseline: CanvasTextBaseline,
  ) => {
    ctx.save()
    ctx.translate(tx, ty)
    if (layout.flip) {
      ctx.rotate(Math.PI)
      ctx.textAlign = align === 'right' ? 'left' : align === 'left' ? 'right' : align
      ctx.textBaseline = baseline === 'bottom' ? 'top' : baseline === 'top' ? 'bottom' : baseline
    } else {
      ctx.textAlign = align
      ctx.textBaseline = baseline
    }
    ctx.fillText(text, 0, 0)
    ctx.restore()
  }
  if (layout.rank) stamp(square[0] ?? '', x + cell - 10, y + cell - 8, 'right', 'bottom')
  if (layout.file) stamp(square[1] ?? '', x + 10, y + 8, 'left', 'top')
}

function ring(square: string, color: number, radius: number, thickness = 0.08): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.RingGeometry(radius, radius + thickness, 48),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthTest: false }),
  )
  const c = squareCenter(square)
  mesh.rotation.x = -Math.PI / 2
  mesh.position.set(c.x, 0.014, c.z)
  mesh.renderOrder = 3
  return mesh
}

function arrowMesh(from: string, to: string, color: string): THREE.Object3D {
  const start = squareCenter(from)
  const end = squareCenter(to)
  const dir = new THREE.Vector3(end.x - start.x, 0, end.z - start.z)
  const length = Math.max(0.2, dir.length() - 0.28)
  dir.normalize()
  const group = new THREE.Group()
  const material = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.92, depthTest: false })
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, length, 12), material)
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.32, 14), material)
  shaft.position.y = length / 2
  head.position.y = length + 0.1
  group.add(shaft, head)
  group.position.set(start.x, 0.08, start.z)
  group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir)
  group.renderOrder = 4
  shaft.renderOrder = 4
  head.renderOrder = 4
  return group
}
