import * as THREE from 'three'
import { createLookBoard, type LookBoard } from './lookBoard'
import { paintLookSquares } from './lookPaint'

export function crystalBoard(): LookBoard {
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
      paintLookSquares(ctx, size, marks, (squareCtx, x, y, cell, dark) => {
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
