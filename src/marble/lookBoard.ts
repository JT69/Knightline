import * as THREE from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'
import { squareCenter, type BoardMarks } from './squares'

export type LookBoardStyle = {
  reflect: number
  rough: number
  fresnel: number
  blur: number
  frame: THREE.Material
  lip: THREE.Material
  paint: (ctx: CanvasRenderingContext2D, size: number, marks: BoardMarks) => void
  setLookQuality?: (high: boolean) => void
}

export type LookBoard = {
  group: THREE.Group
  reflector: Reflector
  pickPlane: THREE.Mesh
  setQuality: (high: boolean) => void
  showMarks: (marks: BoardMarks) => void
  squareFromPoint: (point: THREE.Vector3) => string | null
  dispose: () => void
}

export function createLookBoard(style: LookBoardStyle): LookBoard {
  const group = new THREE.Group()
  const boardTexture = new THREE.CanvasTexture(document.createElement('canvas'))
  boardTexture.colorSpace = THREE.SRGBColorSpace
  boardTexture.anisotropy = 8

  const reflector = new Reflector(new THREE.PlaneGeometry(8, 8), {
    clipBias: 0.002,
    textureWidth: 1024,
    textureHeight: 1024,
    multisample: 4,
    shader: lookShader(boardTexture, style),
  })
  const material = reflector.material as THREE.ShaderMaterial
  material.uniforms.boardMap.value = boardTexture
  reflector.rotation.x = -Math.PI / 2
  group.add(reflector)

  const shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(8.02, 8.02), new THREE.ShadowMaterial({ opacity: 0.22 }))
  shadowPlane.rotation.x = -Math.PI / 2
  shadowPlane.position.y = 0.0015
  shadowPlane.receiveShadow = true
  group.add(shadowPlane)

  const frame = new THREE.Mesh(new THREE.BoxGeometry(8.72, 0.22, 8.72), style.frame)
  frame.position.y = -0.13
  frame.receiveShadow = true
  frame.castShadow = true
  group.add(frame)

  const lip = new THREE.Group()
  const addLip = (w: number, d: number, x: number, z: number) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, 0.07, d), style.lip)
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

  let lastMarks: BoardMarks | null = null
  const paint = () => {
    if (!lastMarks) return
    const canvas = boardTexture.image as HTMLCanvasElement
    canvas.width = 2048
    canvas.height = 2048
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    style.paint(ctx, 2048, lastMarks)
    boardTexture.needsUpdate = true
  }

  return {
    group,
    reflector,
    pickPlane,
    setQuality(high) {
      const size = high ? 1024 : 512
      reflector.getRenderTarget().setSize(size, size)
      material.uniforms.uBlur.value = high ? style.blur : style.blur * 1.35
      style.setLookQuality?.(high)
    },
    showMarks(next) {
      lastMarks = next
      while (marks.children.length) {
        const child = marks.children[0]
        marks.remove(child)
        child.traverse((obj) => {
          if (!(obj instanceof THREE.Mesh)) return
          obj.geometry.dispose()
          const item = obj.material
          if (Array.isArray(item)) item.forEach((entry) => entry.dispose())
          else item.dispose()
        })
      }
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
    dispose() {
      boardTexture.dispose()
      reflector.dispose()
      group.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return
        obj.geometry.dispose()
        const item = obj.material
        if (Array.isArray(item)) item.forEach((entry) => entry.dispose())
        else item.dispose()
      })
    },
  }
}

function lookShader(boardMap: THREE.Texture, style: LookBoardStyle): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      color: { value: null },
      tDiffuse: { value: null },
      textureMatrix: { value: null },
      boardMap: { value: boardMap },
      uReflect: { value: style.reflect },
      uRough: { value: style.rough },
      uFresnel: { value: style.fresnel },
      uBlur: { value: style.blur },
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
      uniform float uFresnel;
      uniform float uBlur;
      varying vec4 vReflectUv;
      varying vec2 vBoardUv;
      varying vec3 vWorld;

      vec3 sampleReflect(vec4 uv, float blur) {
        vec3 sum = texture2DProj(tDiffuse, uv).rgb;
        if (blur < 0.001) return sum;
        vec2 texel = vec2(blur) / max(uv.w, 0.0001);
        sum += texture2DProj(tDiffuse, uv + vec4(texel.x, 0.0, 0.0, 0.0)).rgb;
        sum += texture2DProj(tDiffuse, uv - vec4(texel.x, 0.0, 0.0, 0.0)).rgb;
        sum += texture2DProj(tDiffuse, uv + vec4(0.0, texel.y, 0.0, 0.0)).rgb;
        sum += texture2DProj(tDiffuse, uv - vec4(0.0, texel.y, 0.0, 0.0)).rgb;
        return sum / 5.0;
      }

      void main() {
        vec3 board = texture2D(boardMap, vBoardUv).rgb;
        vec3 refl = sampleReflect(vReflectUv, uBlur);
        vec3 viewDir = normalize(cameraPosition - vWorld);
        float fresnel = pow(1.0 - max(viewDir.y, 0.0), uFresnel);
        float mirror = mix(uReflect * 0.45, min(uReflect + 0.42, 0.92), fresnel);
        mirror *= 1.0 - uRough * 0.72;
        vec3 color = mix(board, refl, clamp(mirror, 0.0, 0.9));
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
}

export function drawLookCoordinate(
  ctx: CanvasRenderingContext2D,
  square: string,
  file: number,
  rank: number,
  x: number,
  y: number,
  cell: number,
  darkSquare: boolean,
  orientation: 'white' | 'black',
  darkInk: string,
  lightInk: string,
) {
  const nearRank = orientation === 'white' ? rank === 0 : rank === 7
  const nearFile = orientation === 'white' ? file === 0 : file === 7
  if (!nearRank && !nearFile) return
  ctx.fillStyle = darkSquare ? lightInk : darkInk
  ctx.font = `700 ${Math.round(cell * 0.22)}px sans-serif`
  ctx.textBaseline = 'bottom'
  if (nearRank) {
    ctx.textAlign = 'right'
    ctx.fillText(square[0] ?? '', x + cell - 10, y + cell - 8)
  }
  if (nearFile) {
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    ctx.fillText(square[1] ?? '', x + 10, y + 8)
  }
}

export function paintSquareMarks(
  ctx: CanvasRenderingContext2D,
  marks: BoardMarks,
  square: string,
  x: number,
  y: number,
  cell: number,
) {
  const inset = 3
  if (marks.checkSquare === square) {
    ctx.fillStyle = 'rgba(214, 48, 40, 0.55)'
    ctx.fillRect(x + inset, y + inset, cell - inset * 2, cell - inset * 2)
  } else if (marks.lastMove?.to === square) {
    ctx.fillStyle = 'rgba(240, 188, 64, 0.5)'
    ctx.fillRect(x + inset, y + inset, cell - inset * 2, cell - inset * 2)
  } else if (marks.lastMove?.from === square) {
    ctx.fillStyle = 'rgba(240, 188, 64, 0.34)'
    ctx.fillRect(x + inset, y + inset, cell - inset * 2, cell - inset * 2)
  }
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
