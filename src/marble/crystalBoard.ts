import * as THREE from 'three'
import { createLookBoard, type LookBoard } from './lookBoard'
import { paintLookSquares } from './lookPaint'

export function crystalBoard(): LookBoard {
  // An opaque polished body. A transmissive slab sampled the board from the
  // wrong place: the rim showed a shifted copy, the far rank went dark, and a
  // black bar stood on the far edge. The playing surface keeps the planar mirror.
  const glass = new THREE.MeshPhysicalMaterial({
    // A deep polished side. Pale plastic hid the thickness, and a transmissive
    // slab sampled the board from the wrong place.
    color: 0x6a7a7e,
    roughness: 0.028,
    metalness: 0.04,
    clearcoat: 1,
    clearcoatRoughness: 0.016,
    envMapIntensity: 2.8,
    transmission: 0,
    specularIntensity: 1,
    specularColor: new THREE.Color(0xffffff),
  })
  // The side stays opaque, so the edge highlight has to come from the view angle.
  glass.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      float glassFacing = saturate(dot(normal, normalize(vViewPosition)));
      float glassRim = pow(1.0 - glassFacing, 2.6);
      outgoingLight += vec3(0.78, 0.86, 0.88) * glassRim * 0.28;
      #include <opaque_fragment>
      `,
    )
  }
  glass.customProgramCacheKey = () => 'crystal-glass-side-2'
  const bevel = new THREE.MeshPhysicalMaterial({
    color: 0xf4f7f6,
    roughness: 0.012,
    metalness: 0.04,
    clearcoat: 1,
    clearcoatRoughness: 0.01,
    envMapIntensity: 2.8,
    transmission: 0,
    specularIntensity: 1,
    specularColor: new THREE.Color(0xffffff),
  })
  const foot = new THREE.MeshPhysicalMaterial({
    color: 0x8e9a9c,
    roughness: 0.16,
    metalness: 0.02,
    clearcoat: 0.7,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.1,
    transmission: 0,
  })
  const board = createLookBoard({
    // The painted checker stays visible. The mirror is sharp enough for a piece
    // reflection, and low views do not replace the squares with the studio.
    reflect: 0.36,
    rough: 0.015,
    fresnel: 1.25,
    blur: 0.0008,
    frost: 0.14,
    darkMirror: 0.05,
    stableGlass: true,
    shadowOpacity: 0.22,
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
            squareCtx.fillStyle = '#2c3c40'
            squareCtx.globalAlpha = 240 / 255
            squareCtx.fillRect(x, y, cell, cell)
            squareCtx.globalAlpha = 1
            const smoke = squareCtx.createLinearGradient(x, y, x + cell, y + cell)
            smoke.addColorStop(0, 'rgba(18, 28, 32, 0.22)')
            smoke.addColorStop(1, 'rgba(78, 98, 104, 0.08)')
            squareCtx.fillStyle = smoke
            squareCtx.fillRect(x, y, cell, cell)
          } else {
            squareCtx.fillStyle = '#d7e0de'
            squareCtx.fillRect(x, y, cell, cell)
            const polish = squareCtx.createRadialGradient(
              x + cell * 0.32,
              y + cell * 0.28,
              cell * 0.04,
              x + cell * 0.5,
              y + cell * 0.5,
              cell * 0.78,
            )
            polish.addColorStop(0, 'rgba(255, 255, 252, 0.28)')
            polish.addColorStop(1, 'rgba(196, 210, 208, 0.06)')
            squareCtx.fillStyle = polish
            squareCtx.fillRect(x, y, cell, cell)
          }
          squareCtx.strokeStyle = dark ? 'rgba(226, 236, 236, 0.42)' : 'rgba(36, 52, 56, 0.38)'
          squareCtx.lineWidth = 2
          squareCtx.strokeRect(x + 1.5, y + 1.5, cell - 3, cell - 3)
        },
        '#102226',
        '#f7fbfa',
        {
          check: 'rgba(214, 32, 28, 0.82)',
          lastTo: 'rgba(232, 176, 48, 0.62)',
          lastFrom: 'rgba(232, 176, 48, 0.4)',
          glyphScale: 0.32,
          outlineFor: (dark) => (dark ? 'rgba(8, 16, 18, 0.85)' : 'rgba(255, 255, 255, 0.9)'),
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
  // Solid slab under the playing surface. The sides catch the studio, and the
  // bevel is the bright edge. Nothing here samples the screen.
  const slab = new THREE.Mesh(new THREE.BoxGeometry(8.72, 1.16, 8.72), glass)
  slab.position.y = -0.62
  slab.receiveShadow = true
  slab.layers.set(1)
  body.add(slab)

  const add = (material: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material)
    mesh.position.set(x, y, z)
    mesh.layers.set(1)
    body.add(mesh)
  }
  // A polished bevel around the playing surface. Wide enough to read as glass,
  // narrow enough that it does not become a white plastic frame.
  add(bevel, 8.78, 0.045, 0.07, 0, -0.01, 4.355)
  add(bevel, 8.78, 0.045, 0.07, 0, -0.01, -4.355)
  add(bevel, 0.07, 0.045, 8.64, 4.355, -0.01, 0)
  add(bevel, 0.07, 0.045, 8.64, -4.355, -0.01, 0)
  add(foot, 8.78, 0.06, 0.08, 0, -1.18, 4.34)
  add(foot, 8.78, 0.06, 0.08, 0, -1.18, -4.34)
  add(foot, 0.08, 0.06, 8.62, 4.34, -1.18, 0)
  add(foot, 0.08, 0.06, 8.62, -4.34, -1.18, 0)
  group.add(body)
}
