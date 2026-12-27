import * as THREE from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'
import { squareCenter, type BoardMarks } from './squares'

/** Soften the mirror with a real blur. Sparse taps stamp each highlight as a cross. */
function createReflectionBlur(size: number) {
  const makeTarget = () => {
    const target = new THREE.WebGLRenderTarget(size, size, {
      type: THREE.HalfFloatType,
      depthBuffer: false,
      stencilBuffer: false,
    })
    target.texture.minFilter = THREE.LinearFilter
    target.texture.magFilter = THREE.LinearFilter
    target.texture.generateMipmaps = false
    return target
  }
  const across = makeTarget()
  const soft = makeTarget()
  const material = new THREE.ShaderMaterial({
    uniforms: {
      tDiffuse: { value: null },
      uDirection: { value: new THREE.Vector2(1, 0) },
      uTexel: { value: 1 / size },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D tDiffuse;
      uniform vec2 uDirection;
      uniform float uTexel;
      varying vec2 vUv;
      void main() {
        // One-texel steps. A wider stride reprints each highlight as a dot.
        vec2 step = uDirection * uTexel;
        vec3 sum = texture2D(tDiffuse, vUv).rgb * 0.1453;
        sum += texture2D(tDiffuse, vUv + step).rgb * 0.1363;
        sum += texture2D(tDiffuse, vUv - step).rgb * 0.1363;
        sum += texture2D(tDiffuse, vUv + step * 2.0).rgb * 0.1126;
        sum += texture2D(tDiffuse, vUv - step * 2.0).rgb * 0.1126;
        sum += texture2D(tDiffuse, vUv + step * 3.0).rgb * 0.0818;
        sum += texture2D(tDiffuse, vUv - step * 3.0).rgb * 0.0818;
        sum += texture2D(tDiffuse, vUv + step * 4.0).rgb * 0.0523;
        sum += texture2D(tDiffuse, vUv - step * 4.0).rgb * 0.0523;
        sum += texture2D(tDiffuse, vUv + step * 5.0).rgb * 0.0295;
        sum += texture2D(tDiffuse, vUv - step * 5.0).rgb * 0.0295;
        sum += texture2D(tDiffuse, vUv + step * 6.0).rgb * 0.0147;
        sum += texture2D(tDiffuse, vUv - step * 6.0).rgb * 0.0147;
        gl_FragColor = vec4(sum, 1.0);
      }
    `,
    depthTest: false,
    depthWrite: false,
  })
  const scene = new THREE.Scene()
  // The quad sits on the camera plane when near is 0. Step back so the pass covers the target.
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10)
  camera.position.z = 1
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material)
  scene.add(quad)

  return {
    texture: soft.texture,
    setSize(next: number) {
      across.setSize(next, next)
      soft.setSize(next, next)
      material.uniforms.uTexel.value = 1 / next
    },
    render(renderer: THREE.WebGLRenderer, source: THREE.Texture, passes: number) {
      const previous = renderer.getRenderTarget()
      const viewport = renderer.getViewport(new THREE.Vector4())
      const autoClear = renderer.autoClear
      renderer.autoClear = true
      // One texel per step. A wider step lands between texels, and the highlight
      // reprints as a grid of crosses instead of a soft spot.
      material.uniforms.uTexel.value = 1 / Math.max(1, across.width)
      let input: THREE.Texture = source
      const count = Math.max(1, passes)
      for (let pass = 0; pass < count; pass++) {
        material.uniforms.tDiffuse.value = input
        material.uniforms.uDirection.value.set(1, 0)
        renderer.setRenderTarget(across)
        renderer.render(scene, camera)
        material.uniforms.tDiffuse.value = across.texture
        material.uniforms.uDirection.value.set(0, 1)
        renderer.setRenderTarget(soft)
        renderer.render(scene, camera)
        input = soft.texture
      }
      // setRenderTarget restores the viewport that belongs to that target.
      // getViewport() while the canvas is bound is the canvas size. Writing
      // that size back onto a bound transmission target shrinks the glass
      // buffer, and the board edge then shows a shifted copy. Ebony never
      // binds a transmission target, so its canvas viewport is restored.
      renderer.setRenderTarget(previous)
      if (previous === null) renderer.setViewport(viewport)
      renderer.autoClear = autoClear
    },
    dispose() {
      across.dispose()
      soft.dispose()
      quad.geometry.dispose()
      material.dispose()
    },
  }
}

export type LookBoardStyle = {
  reflect: number
  rough: number
  fresnel: number
  blur: number
  frost: number
  /** Extra mirror on the darker squares, used by the glass board. */
  darkMirror?: number
  frame: THREE.Material
  lip: THREE.Material
  slab?: THREE.Material
  slabSize?: { width: number; height: number; y: number }
  shadowOpacity?: number
  frameSize?: { width: number; height: number; y: number }
  /** Clear squares stay open so the glass slab underneath can show through. */
  glass?: boolean
  showLip?: boolean
  /** Crystal builds its own glass body, so the wooden frame box stays off. */
  showFrame?: boolean
  /**
   * Crystal only. Keeps the painted squares in charge when the camera drops,
   * so a low view does not replace the board with the mirror.
   */
  stableGlass?: boolean
  /** Width of the raised border. Crystal uses a narrower polished edge. */
  lipWidth?: number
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
    // Keep the clip on the board plane so a reflection meets the piece at its base.
    clipBias: 0,
    textureWidth: 1024,
    textureHeight: 1024,
    multisample: 4,
    shader: lookShader(boardTexture, style),
  })
  const material = reflector.material as THREE.ShaderMaterial
  material.uniforms.boardMap.value = boardTexture
  // Walnut highlights stay as bright dots unless the mirror is softened across
  // a wide patch. A quarter-size blur does that without a sparse tap pattern.
  const blurPass = createReflectionBlur(style.blur > 0.004 ? 256 : 1024)
  material.uniforms.tSoft.value = blurPass.texture
  const renderMirror = reflector.onBeforeRender.bind(reflector)
  reflector.onBeforeRender = function (renderer, mirrorScene, viewCamera, geometry, mirrorMaterial, group) {
    renderMirror(renderer, mirrorScene, viewCamera, geometry, mirrorMaterial, group)
    // Walnut polish needs a wide soften so piece highlights stay a glow.
    // Crystal keeps one pass, and the shader uses that soften only on frost.
    const passes = material.uniforms.uBlur.value > 0.004 ? 4 : 1
    blurPass.render(renderer, reflector.getRenderTarget().texture, passes)
    material.uniforms.tSoft.value = blurPass.texture
  }
  if (style.glass) {
    material.transparent = true
    material.depthWrite = false
  }
  reflector.rotation.x = -Math.PI / 2
  // The mirror stays on the board plane so a reflection meets the piece at its base.
  reflector.position.y = 0
  reflector.renderOrder = style.glass ? 1 : 0
  group.add(reflector)

  const shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(8.02, 8.02), new THREE.ShadowMaterial({ opacity: style.shadowOpacity ?? 0.16 }))
  shadowPlane.rotation.x = -Math.PI / 2
  shadowPlane.position.y = 0.0012
  shadowPlane.receiveShadow = true
  group.add(shadowPlane)

  if (style.showFrame !== false) {
    const frameSize = style.frameSize ?? { width: 8.72, height: 0.22, y: -0.13 }
    const frame = new THREE.Mesh(new THREE.BoxGeometry(frameSize.width, frameSize.height, frameSize.width), style.frame)
    frame.position.y = frameSize.y
    // The frame side sits in the board shadow and goes black. Keep the polish lit.
    frame.receiveShadow = false
    frame.castShadow = false
    group.add(frame)
  }

  if (style.slab) {
    const slabSize = style.slabSize ?? { width: 8.18, height: 0.34, y: -0.18 }
    const slab = new THREE.Mesh(new THREE.BoxGeometry(slabSize.width, slabSize.height, slabSize.width), style.slab)
    slab.position.y = slabSize.y
    slab.receiveShadow = true
    group.add(slab)
  }

  if (style.showLip !== false) {
    const lip = new THREE.Group()
    const addLip = (w: number, d: number, x: number, z: number) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, 0.07, d), style.lip)
      mesh.position.set(x, 0.012, z)
      mesh.receiveShadow = true
      mesh.castShadow = true
      lip.add(mesh)
    }
    const lipWidth = style.lipWidth ?? 0.36
    const lipOuter = 4 + lipWidth
    addLip(lipOuter * 2, lipWidth, 0, 4 + lipWidth / 2)
    addLip(lipOuter * 2, lipWidth, 0, -(4 + lipWidth / 2))
    addLip(lipWidth, 8, lipOuter - lipWidth / 2, 0)
    addLip(lipWidth, 8, -(lipOuter - lipWidth / 2), 0)
    group.add(lip)
  }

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
      blurPass.setSize(style.blur > 0.004 ? Math.max(128, size / 4) : size)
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
      blurPass.dispose()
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
      tSoft: { value: null },
      textureMatrix: { value: null },
      boardMap: { value: boardMap },
      uReflect: { value: style.reflect },
      uRough: { value: style.rough },
      uFresnel: { value: style.fresnel },
      uBlur: { value: style.blur },
      uFrost: { value: style.frost },
      uGlass: { value: style.glass ? 1 : 0 },
      uDarkMirror: { value: style.darkMirror ?? 0 },
      uStable: { value: style.stableGlass ? 1 : 0 },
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
      uniform sampler2D tSoft;
      uniform sampler2D boardMap;
      uniform float uReflect;
      uniform float uRough;
      uniform float uFresnel;
      uniform float uBlur;
      uniform float uFrost;
      uniform float uGlass;
      uniform float uDarkMirror;
      uniform float uStable;
      varying vec4 vReflectUv;
      varying vec2 vBoardUv;
      varying vec3 vWorld;

      void main() {
        vec4 painted = texture2D(boardMap, vBoardUv);
        vec3 board = painted.rgb;
        float luma = dot(board, vec3(0.299, 0.587, 0.114));
        // Crystal marks frosted squares with alpha 240. Alpha 0 would erase the
        // square colour, because the canvas stores transparent pixels as black.
        float frostMask = step(painted.a, 0.97);
        float frost = uFrost * frostMask;
        // Smoked squares are the ones the frost mask leaves clear.
        float smoked = uFrost > 0.001 ? (1.0 - frostMask) : (1.0 - smoothstep(0.42, 0.72, luma));
        // Both faces keep the same mirror and the same scatter. A softer
        // reflection on one colour reads as a checker when the camera drops.
        // Frosted squares scatter a little more. Polished squares stay sharp.
        float scatter = uBlur + frost * 0.012;
        // The soft target is a full Gaussian of the mirror. Walnut uses it
        // completely, so a sharp highlight cannot leak back in as a white dot.
        float softness = uBlur > 0.004 ? 1.0 : clamp(scatter * 90.0, 0.0, 1.0);
        vec3 sharp = texture2DProj(tDiffuse, vReflectUv).rgb;
        vec3 softened = texture2DProj(tSoft, vReflectUv).rgb;
        vec3 refl = mix(sharp, softened, softness);
        vec3 viewDir = normalize(cameraPosition - vWorld);
        float facing = max(viewDir.y, 0.0);
        // Schlick-style rise at grazing angles. Light and dark pieces use the same mix,
        // and the reflected colour is not tinted by the board.
        float fresnel = pow(1.0 - facing, uFresnel);
        // A contact camera still sees a lot of the square. Lift the mirror there
        // so a dark piece reflects dark, and leave the playing angle on the base mix.
        float graze = smoothstep(0.28, 0.62, 1.0 - facing);
        float fresnelMix = max(fresnel, graze);
        // At a low angle the polish has to carry the piece, not the board paint.
        // Mixing a dark reflection back into pale glass made a smoky piece
        // reflect as a clear grey ghost.
        float mirror = mix(uReflect, min(uReflect + 0.46, 0.98), fresnelMix);
        mirror *= 1.0 - uRough * 0.28;
        mirror = mix(mirror, min(0.98, mirror + uDarkMirror), smoked);
        // Crystal keeps the checker. The playing angle keeps the mirror.
        // A low camera looks into the ceiling, and a stronger mix washed
        // both square colours into the same pale sheet.
        if (uStable > 0.5) {
          float polish = uReflect;
          polish = mix(polish, min(0.40, polish + uDarkMirror), smoked);
          float low = smoothstep(0.78, 0.22, facing);
          // The playing angle stays as it was. A low camera was mixing the pale
          // ceiling into both square colours, so the mirror drops only there.
          polish = mix(polish, min(polish, 0.08), low);
          mirror = polish;
        }
        vec3 color = mix(board, refl, clamp(mirror, 0.0, 0.98));
        // A low camera can drop a smoked square toward black. Lift only a square
        // that has actually fallen that far, and stop well below the pale squares
        // so the checker stays readable.
        if (uStable > 0.5) {
          float low = smoothstep(0.58, 0.22, facing);
          float shade = dot(color, vec3(0.299, 0.587, 0.114));
          float fallen = 1.0 - smoothstep(0.18, 0.36, shade);
          color = mix(color, max(color, vec3(0.22, 0.27, 0.28)), low * fallen);
          // Far ranks still washed toward the pale squares. Darken only the
          // smoked squares, and only once the camera drops. The playing angle
          // stays above this fade, so the default checker does not move.
          float drop = smoothstep(0.86, 0.28, facing);
          color = mix(color, color * vec3(0.68, 0.73, 0.76), drop * smoked);
        }
        float alpha = 1.0;
        gl_FragColor = vec4(color, alpha);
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
  glyphScale = 0.26,
  outline?: string,
) {
  const nearRank = orientation === 'white' ? rank === 0 : rank === 7
  const nearFile = orientation === 'white' ? file === 0 : file === 7
  if (!nearRank && !nearFile) return
  // The board plane shows this canvas rotated 180 degrees for White, so the
  // glyphs are painted upside down and land upright for the side that is playing.
  const flip = orientation === 'white'
  ctx.fillStyle = darkSquare ? lightInk : darkInk
  ctx.font = `700 ${Math.round(cell * glyphScale)}px sans-serif`
  const stamp = (text: string, tx: number, ty: number) => {
    ctx.save()
    ctx.translate(tx, ty)
    if (flip) ctx.rotate(Math.PI)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    if (outline) {
      ctx.lineWidth = Math.max(3, cell * 0.035)
      ctx.strokeStyle = outline
      ctx.strokeText(text, 0, 0)
    }
    ctx.fillText(text, 0, 0)
    ctx.restore()
  }
  if (nearRank) stamp(square[0] ?? '', x + cell - cell * 0.16, y + cell - cell * 0.16)
  if (nearFile) stamp(square[1] ?? '', x + cell * 0.16, y + cell * 0.16)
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
