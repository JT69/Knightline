import * as THREE from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'
import type { Look } from './looks'
import { createMarbleMaterial } from './marbleMaterial'

export interface StoneMaps {
  color: THREE.Texture
  normal: THREE.Texture
  rough: THREE.Texture
}

export const SQUARE = 1
export const BOARD_HALF = 4

export interface BoardView {
  group: THREE.Group
  reflector: Reflector
  setLook: (look: Look, light: THREE.Texture, dark: THREE.Texture, frameMaps: StoneMaps | null) => void
  setQuality: (high: boolean) => void
  showMarks: (selected: string | null, targets: string[]) => void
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

export function createBoard(): BoardView {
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
    shader: boardShader(boardTexture),
  })
  reflector.rotation.x = -Math.PI / 2
  reflector.position.y = 0
  group.add(reflector)

  const shadowMat = new THREE.ShadowMaterial({ opacity: 0.28 })
  const shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(8.02, 8.02), shadowMat)
  shadowPlane.rotation.x = -Math.PI / 2
  shadowPlane.position.y = 0.0015
  shadowPlane.receiveShadow = true
  group.add(shadowPlane)

  const frame = new THREE.Mesh(
    new THREE.BoxGeometry(10.3, 0.28, 10.3),
    new THREE.MeshPhysicalMaterial({ color: 0xe7e1d6, roughness: 0.28, metalness: 0.04, clearcoat: 0.6 }),
  )
  frame.position.y = -0.16
  frame.receiveShadow = true
  frame.castShadow = true
  group.add(frame)

  const lipMat = new THREE.MeshPhysicalMaterial({ color: 0xd9d1c4, roughness: 0.22, metalness: 0.08, clearcoat: 0.8 })
  const lip = new THREE.Group()
  const addLip = (w: number, d: number, x: number, z: number) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, 0.08, d), lipMat)
    mesh.position.set(x, 0.01, z)
    mesh.receiveShadow = true
    mesh.castShadow = true
    lip.add(mesh)
  }
  addLip(10.55, 1.2, 0, 4.68)
  addLip(10.55, 1.2, 0, -4.68)
  addLip(1.2, 8.15, 4.68, 0)
  addLip(1.2, 8.15, -4.68, 0)
  group.add(lip)

  const marks = new THREE.Group()
  group.add(marks)

  const pickPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(8, 8),
    new THREE.MeshBasicMaterial({ visible: false }),
  )
  pickPlane.rotation.x = -Math.PI / 2
  pickPlane.position.y = 0.01
  group.add(pickPlane)

  let currentLook: Look | null = null
  let lipMaterial: THREE.Material = lipMat

  const setLook = (look: Look, light: THREE.Texture, dark: THREE.Texture, frameMaps: StoneMaps | null) => {
    currentLook = look
    paintBoard(boardTexture, light, dark, look)
    const live = (reflector.material as THREE.ShaderMaterial).uniforms
    live.boardMap.value = boardTexture
    const previousFrame = frame.material
    const previousLip = lipMaterial
    if (look.frame === 'brass' || !frameMaps) {
      const brass = new THREE.MeshPhysicalMaterial({
        color: 0xc6a15a,
        metalness: 1,
        roughness: 0.22,
        clearcoat: 0.45,
        clearcoatRoughness: 0.12,
        envMapIntensity: 1.15,
      })
      const brassLip = new THREE.MeshPhysicalMaterial({
        color: 0xe0c27a,
        metalness: 1,
        roughness: 0.16,
        clearcoat: 0.55,
        clearcoatRoughness: 0.08,
        envMapIntensity: 1.2,
      })
      frame.material = brass
      lipMaterial = brassLip
      lip.traverse((obj) => {
        if (obj instanceof THREE.Mesh) obj.material = brassLip
      })
    } else {
      const stone = createMarbleMaterial({
        colorMap: frameMaps.color,
        normalMap: frameMaps.normal,
        roughMap: frameMaps.rough,
        scale: 0.42,
        offset: new THREE.Vector3(0.2, 0.4, 0.1),
        roughness: look.frame === 'onyx' ? 0.22 : 0.28,
        clearcoat: look.frame === 'onyx' ? 0.35 : 0.4,
        clearcoatRoughness: 0.1,
        lift: look.frame === 'onyx' ? 1.15 : 1.02,
        contrast: 1.35,
        pivot: look.frame === 'onyx' ? 0.16 : 0.62,
        envIntensity: 0.45,
      })
      frame.material = stone
      lipMaterial = stone
      lip.traverse((obj) => {
        if (obj instanceof THREE.Mesh) obj.material = stone
      })
    }
    if (previousFrame instanceof THREE.Material) previousFrame.dispose()
    if (previousLip !== previousFrame) previousLip.dispose()
    const uniforms = (reflector.material as THREE.ShaderMaterial).uniforms
    uniforms.uReflect.value = look.reflect
    uniforms.uRough.value = look.boardRoughness
  }

  return {
    group,
    reflector,
    setLook,
    setQuality(high: boolean) {
      const size = high ? 1024 : 512
      const target = reflector.getRenderTarget()
      target.setSize(size, size)
    },
    showMarks(selected, targets) {
      marks.clear()
      if (selected) marks.add(ring(selected, 0xf0d48a, 0.42))
      for (const square of targets) {
        marks.add(dot(square, currentLook?.id === 'onyx' ? 0xf2efe6 : 0x1d1a16))
      }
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

function boardShader(boardMap: THREE.Texture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      color: { value: new THREE.Color(0xffffff) },
      tDiffuse: { value: null },
      textureMatrix: { value: null },
      boardMap: { value: boardMap },
      uReflect: { value: 0.42 },
      uRough: { value: 0.12 },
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
      varying vec4 vReflectUv;
      varying vec2 vBoardUv;
      varying vec3 vWorld;
      void main() {
        vec3 board = texture2D(boardMap, vBoardUv).rgb;
        vec3 refl = texture2DProj(tDiffuse, vReflectUv).rgb;
        vec3 viewDir = normalize(cameraPosition - vWorld);
        float fresnel = pow(1.0 - max(viewDir.y, 0.0), 2.2);
        float mirror = mix(uReflect * 0.45, min(uReflect + 0.28, 0.82), fresnel);
        mirror *= 1.0 - uRough * 0.35;
        vec3 lit = board * 1.04;
        vec3 color = mix(lit, refl, mirror);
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
  look: Look,
): void {
  const size = 2048
  const canvas = texture.image as HTMLCanvasElement
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const cell = size / 8
  ctx.fillStyle = look.grout
  ctx.fillRect(0, 0, size, size)
  const lightImg = light.image as CanvasImageSource
  const darkImg = dark.image as CanvasImageSource
  for (let rank = 0; rank < 8; rank++) {
    for (let file = 0; file < 8; file++) {
      const darkSquare = (file + rank) % 2 === 0
      const img = darkSquare ? darkImg : lightImg
      const x = file * cell
      const y = (7 - rank) * cell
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
      ctx.drawImage(img, -cell * 0.85 + ox, -cell * 0.85 + oy, cell * 1.7, cell * 1.7)
      ctx.restore()
      if (look.id === 'onyx' && !darkSquare) {
        ctx.fillStyle = 'rgba(255,255,255,0.16)'
        ctx.fillRect(x + inset, y + inset, cell - inset * 2, cell - inset * 2)
      }
      if (look.id === 'onyx' && darkSquare) {
        ctx.fillStyle = 'rgba(255,255,255,0.06)'
        ctx.fillRect(x + inset, y + inset, cell - inset * 2, cell - inset * 2)
      }
      if (look.id === 'brass' && darkSquare) {
        ctx.fillStyle = 'rgba(70, 120, 78, 0.22)'
        ctx.fillRect(x + inset, y + inset, cell - inset * 2, cell - inset * 2)
      }
      if (look.id === 'brass' && !darkSquare) {
        ctx.fillStyle = 'rgba(255, 236, 210, 0.12)'
        ctx.fillRect(x + inset, y + inset, cell - inset * 2, cell - inset * 2)
      }
    }
  }
  texture.needsUpdate = true
}

function ring(square: string, color: number, radius: number): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.RingGeometry(radius, radius + 0.06, 40),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, side: THREE.DoubleSide }),
  )
  const c = squareCenter(square)
  mesh.rotation.x = -Math.PI / 2
  mesh.position.set(c.x, 0.012, c.z)
  return mesh
}

function dot(square: string, color: number): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.CircleGeometry(0.13, 24),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.72, side: THREE.DoubleSide }),
  )
  const c = squareCenter(square)
  mesh.rotation.x = -Math.PI / 2
  mesh.position.set(c.x, 0.012, c.z)
  return mesh
}
