import * as THREE from 'three'
import { createLookBoard, type LookBoard } from './lookBoard'
import { paintLookSquares } from './lookPaint'

export function crystalBoard(): LookBoard {
  // An opaque polished body. A transmissive slab sampled the board from the
  // wrong place: the rim showed a shifted copy, the far rank went dark, and a
  // black bar stood on the far edge. The playing surface keeps the planar mirror.
  const glass = new THREE.MeshPhysicalMaterial({
    // A deep polished side. The sparkle map puts a hard highlight on it, and
    // the pale bevel reads as the cut edge.
    // Lifted off black so the low view shows a glass side, not a black band.
    color: 0x5d737a,
    roughness: 0.12,
    metalness: 0.04,
    clearcoat: 0.45,
    clearcoatRoughness: 0.12,
    envMapIntensity: 1.6,
    emissive: 0x2a3c42,
    emissiveIntensity: 0.7,
    transmission: 0,
    specularIntensity: 1,
    specularColor: new THREE.Color(0xffffff),
  })
  // The side stays opaque, so the edge highlight has to come from the view angle.
  glass.onBeforeCompile = (shader) => {
    shader.uniforms.crystalCanvasH = { value: 800 }
    glass.userData.shader = shader
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      float glassFacing = saturate(dot(normal, normalize(vViewPosition)));
      float glassRim = pow(1.0 - glassFacing, 3.4);
      outgoingLight += vec3(0.86, 0.93, 0.95) * glassRim * 0.55;
      #include <opaque_fragment>
      `,
    )
    shader.fragmentShader = 'uniform float crystalCanvasH;\n' + shader.fragmentShader.replace(
      '#include <colorspace_fragment>',
      `#include <colorspace_fragment>
      vec3 glassWorldN = transformDirectionByInverseViewMatrix(normalize(normal), viewMatrix);
      float glassSide = 1.0 - smoothstep(0.28, 0.62, abs(glassWorldN.y));
      float glassGy = clamp(gl_FragCoord.y / max(crystalCanvasH, 1.0), 0.0, 1.0);
      vec3 glassGrad = mix(vec3(0.141, 0.188, 0.204), vec3(0.173, 0.220, 0.243), smoothstep(0.0, 0.28, glassGy));
      glassGrad = mix(glassGrad, vec3(0.227, 0.282, 0.306), smoothstep(0.28, 0.62, glassGy));
      glassGrad = mix(glassGrad, vec3(0.306, 0.361, 0.384), smoothstep(0.62, 1.0, glassGy));
      gl_FragColor.rgb = mix(gl_FragColor.rgb, glassGrad, glassSide);
      `,
    )
  }
  glass.customProgramCacheKey = () => 'crystal-glass-side-6'
  const bevel = new THREE.MeshPhysicalMaterial({
    color: 0xf4f7f6,
    roughness: 0.006,
    metalness: 0.08,
    clearcoat: 1,
    clearcoatRoughness: 0.004,
    envMapIntensity: 4.6,
    transmission: 0,
    specularIntensity: 1,
    specularColor: new THREE.Color(0xffffff),
  })
  const foot = new THREE.MeshPhysicalMaterial({
    // Same body as the slab. A pale foot drew a bright line under the board in the low view.
    color: 0x5d737a,
    roughness: 0.12,
    emissive: 0x2a3c42,
    emissiveIntensity: 0.6,
    metalness: 0.12,
    clearcoat: 0.8,
    clearcoatRoughness: 0.04,
    envMapIntensity: 2.4,
    transmission: 0,
  })
  foot.onBeforeCompile = (shader) => {
    shader.uniforms.crystalCanvasH = { value: 800 }
    foot.userData.shader = shader
    shader.fragmentShader = 'uniform float crystalCanvasH;\n' + shader.fragmentShader.replace(
      '#include <colorspace_fragment>',
      `#include <colorspace_fragment>
      float footGy = clamp(gl_FragCoord.y / max(crystalCanvasH, 1.0), 0.0, 1.0);
      vec3 footGrad = mix(vec3(0.141, 0.188, 0.204), vec3(0.173, 0.220, 0.243), smoothstep(0.0, 0.28, footGy));
      footGrad = mix(footGrad, vec3(0.227, 0.282, 0.306), smoothstep(0.28, 0.62, footGy));
      footGrad = mix(footGrad, vec3(0.306, 0.361, 0.384), smoothstep(0.62, 1.0, footGy));
      gl_FragColor.rgb = footGrad;
      `,
    )
  }
  foot.customProgramCacheKey = () => 'crystal-glass-foot-3'
  const board = createLookBoard({
    // The painted checker stays visible. The mirror is sharp enough for a piece
    // reflection, and low views do not replace the squares with the studio.
    reflect: 0.46,
    rough: 0.015,
    fresnel: 1.25,
    blur: 0.0008,
    frost: 0.14,
    darkMirror: 0.05,
    stableGlass: true,
    shadowOpacity: 0.58,
    frame: glass,
    lip: bevel,
    showFrame: false,
    showLip: false,
    paint(ctx, size, marks) {
      paintLookSquares(
        ctx,
        size,
        marks,
        (squareCtx, x, y, cell, dark) => {
          // Smoked glass against polished glass. The two tones stay apart after
          // the mirror mix, so the checker reads at a glance on a phone.
          if (dark) {
            squareCtx.fillStyle = '#0c181c'
            squareCtx.globalAlpha = 240 / 255
            squareCtx.fillRect(x, y, cell, cell)
            squareCtx.globalAlpha = 1
            const smoke = squareCtx.createLinearGradient(x, y, x + cell, y + cell)
            smoke.addColorStop(0, 'rgba(10, 18, 22, 0.28)')
            smoke.addColorStop(1, 'rgba(48, 64, 70, 0.06)')
            squareCtx.fillStyle = smoke
            squareCtx.fillRect(x, y, cell, cell)
          } else {
            squareCtx.fillStyle = '#aebbb8'
            squareCtx.fillRect(x, y, cell, cell)
            const polish = squareCtx.createRadialGradient(
              x + cell * 0.32,
              y + cell * 0.28,
              cell * 0.04,
              x + cell * 0.5,
              y + cell * 0.5,
              cell * 0.78,
            )
            polish.addColorStop(0, 'rgba(236, 242, 240, 0.16)')
            polish.addColorStop(1, 'rgba(168, 184, 182, 0.05)')
            squareCtx.fillStyle = polish
            squareCtx.fillRect(x, y, cell, cell)
          }
          squareCtx.strokeStyle = dark ? 'rgba(226, 236, 236, 0.42)' : 'rgba(36, 52, 56, 0.38)'
          squareCtx.lineWidth = 2
          squareCtx.strokeRect(x + 1.5, y + 1.5, cell - 3, cell - 3)
        },
        '#061012',
        '#ffffff',
        {
          check: 'rgba(214, 28, 24, 0.88)',
          lastTo: 'rgba(232, 176, 48, 0.66)',
          lastFrom: 'rgba(232, 176, 48, 0.42)',
          glyphScale: 0.36,
          outlineFor: (dark) => (dark ? 'rgba(4, 10, 12, 0.92)' : 'rgba(255, 255, 255, 0.95)'),
        },
      )
    },
  })
  addGlassBody(board.group, glass, bevel, foot)
  return board
}

function addGlassBody(
  group: THREE.Group,
  glass: THREE.Material,
  bevel: THREE.Material,
  foot: THREE.Material,
): void {
  const body = new THREE.Group()
  // Solid slab under the playing surface. The sides take the backdrop gradient,
  // so a low camera does not see a flat band under the board.
  const slab = new THREE.Mesh(new THREE.BoxGeometry(8.72, 1.16, 8.72), glass)
  slab.position.y = -0.62
  slab.receiveShadow = true
  slab.layers.set(1)
  slab.onBeforeRender = (renderer) => {
    const shader = glass.userData.shader as { uniforms: { crystalCanvasH: { value: number } } } | undefined
    if (!shader) return
    const size = renderer.getDrawingBufferSize(new THREE.Vector2())
    shader.uniforms.crystalCanvasH.value = size.y
  }
  body.add(slab)

  const add = (material: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material)
    mesh.position.set(x, y, z)
    mesh.layers.set(1)
    if (material === foot) {
      mesh.onBeforeRender = (renderer) => {
        const shader = foot.userData.shader as { uniforms: { crystalCanvasH: { value: number } } } | undefined
        if (!shader) return
        const size = renderer.getDrawingBufferSize(new THREE.Vector2())
        shader.uniforms.crystalCanvasH.value = size.y
      }
    }
    body.add(mesh)
  }
  // A polished bevel around the playing surface. Wide enough to read as glass,
  // narrow enough that it does not become a white plastic frame.
  add(bevel, 8.82, 0.055, 0.09, 0, -0.012, 4.365)
  add(bevel, 8.82, 0.055, 0.09, 0, -0.012, -4.365)
  add(bevel, 0.09, 0.055, 8.64, 4.365, -0.012, 0)
  add(bevel, 0.09, 0.055, 8.64, -4.365, -0.012, 0)
  add(foot, 8.7, 0.05, 0.06, 0, -1.16, 4.32)
  add(foot, 8.7, 0.05, 0.06, 0, -1.16, -4.32)
  add(foot, 0.06, 0.05, 8.58, 4.32, -1.16, 0)
  add(foot, 0.06, 0.05, 8.58, -4.32, -1.16, 0)
  group.add(body)
}
