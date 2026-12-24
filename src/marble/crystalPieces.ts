import * as THREE from 'three'
import type { Color } from 'chess.js'
import { facetCrystal, fluteCrystal, subdivideCrystal } from './facetCrystal'
import { createLookPieces, type LookPieces } from './lookPieces'
import { loadStauntonGeometry, MODEL_SCALE, STAUNTON_NODE } from './staunton'

export { crystalFaceCount } from './facetCrystal'

export async function loadCrystalPieces(): Promise<LookPieces> {
  const source = await loadStauntonGeometry()
  const cache = new Map<string, THREE.BufferGeometry>()
  return createLookPieces({
    geometryFor: (color, type) => {
      const name = STAUNTON_NODE[color][type]
      const hit = cache.get(name)
      if (hit) return hit
      const raw = source.get(name)
      if (!raw) throw new Error(`Missing piece mesh ${name}`)
      // Knights keep the horse head. Turned pieces get radial lead-crystal panels
      // deep enough to catch light, plus horizontal bands so the cuts read as glass.
      // The Staunton mesh is only about 0.06 units tall, so the plane shift stays tiny.
      const once = subdivideCrystal(raw)
      const dense = type === 'n' ? once : subdivideCrystal(once)
      // Lead crystal is cut. The panels stay shallow enough for the Staunton
      // curve, and deep enough that a facet still catches a flash on the phone.
      const cut = type === 'n' ? dense : fluteCrystal(dense, 44, 0.34, 0.009)
      const faceted = type === 'n'
        ? facetCrystal(dense, 6.0, 0, 0.00024)
        : facetCrystal(cut, 6.2, 44, 0.0003, 0.009)
      if (cut !== dense) cut.dispose()
      if (dense !== once) once.dispose()
      dense.dispose()
      cache.set(name, faceted)
      return faceted
    },
    scale: MODEL_SCALE,
    faceKnights: false,
    receiveShadow: false,
    materialFor: (color, _type, _index, high) => createCrystalMaterial(color, high),
    disposeGeometry: () => {
      for (const geo of cache.values()) geo.dispose()
      for (const geo of source.values()) geo.dispose()
    },
  })
}

export function createCrystalMaterial(color: Color, high: boolean): THREE.MeshPhysicalMaterial {
  const dark = color === 'b'
  // Thickness is local. Three multiplies by the mesh scale, so divide the world ray first.
  // Enough body that the piece reads as glass, short enough that the board stays visible.
  const worldThickness = dark ? 0.34 : 0.22
  const material = new THREE.MeshPhysicalMaterial({
    // Smoke stays grey glass, not black plastic. Clear stays colourless.
    color: dark ? 0x454b4e : 0xffffff,
    metalness: 0,
    roughness: high ? 0.0 : 0.01,
    // Open enough that the board stays visible through the glass. Fully open
    // clear glass matched the slab and the Staunton outline disappeared.
    transmission: high ? (dark ? 0.8 : 0.94) : dark ? 0.74 : 0.91,
    thickness: worldThickness / MODEL_SCALE,
    ior: dark ? 1.68 : 1.82,
    dispersion: high ? (dark ? 0.06 : 0.22) : 0,
    transparent: false,
    opacity: 1,
    // Enough environment for a facet flash. Past this the clear body washes white.
    envMapIntensity: dark ? 1.18 : 2.08,
    clearcoat: dark ? 0.96 : 1,
    clearcoatRoughness: high ? 0.01 : 0.024,
    attenuationColor: new THREE.Color(dark ? 0x2c3134 : 0xffffff),
    // White attenuation stays colourless. A shorter path gives the clear body
    // an edge without turning it grey or milky.
    attenuationDistance: dark ? 2.1 : 7.5,
    flatShading: true,
    specularIntensity: 1,
    specularColor: new THREE.Color(0xffffff),
    side: THREE.FrontSide,
  })
  // Facet edges catch a hard flash. The rim stays narrow so the body stays clear.
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      float crystalFacing = saturate(dot(normal, normalize(vViewPosition)));
      float crystalRim = pow(1.0 - crystalFacing, 7.6);
      outgoingLight += vec3(1.0) * crystalRim * ${dark ? '0.34' : '0.86'};
      #include <opaque_fragment>
      `,
    )
  }
  material.customProgramCacheKey = () => (dark ? 'crystal-smoke-glass-34' : 'crystal-clear-glass-34')
  return material
}
