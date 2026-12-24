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
      // Lead crystal is cut. Shallower panels keep the Staunton curve, and 40
      // sectors still catch a hard flash without turning the piece into a ribbed bottle.
      const cut = type === 'n' ? dense : fluteCrystal(dense, 40, 0.28, 0.008)
      const faceted = type === 'n'
        ? facetCrystal(dense, 6.2, 0, 0.00022)
        : facetCrystal(cut, 6.4, 40, 0.00028, 0.011)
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
  const worldThickness = dark ? 0.36 : 0.26
  const material = new THREE.MeshPhysicalMaterial({
    // Smoke stays grey glass, not black plastic. Clear stays colourless.
    // A lighter smoke colour lets the board show through the body.
    color: dark ? 0x6f7578 : 0xffffff,
    metalness: 0,
    roughness: high ? 0.0 : 0.02,
    // Open enough that the board and the opposing pieces stay visible through the glass.
    transmission: high ? (dark ? 0.86 : 1) : dark ? 0.74 : 0.92,
    thickness: worldThickness / MODEL_SCALE,
    ior: dark ? 1.64 : 1.7,
    dispersion: high ? (dark ? 0.08 : 0.18) : 0,
    transparent: false,
    opacity: 1,
    // A strong environment turns the facets into chrome. Keep enough for a flash,
    // and let transmission carry the body.
    envMapIntensity: dark ? 0.72 : 0.95,
    clearcoat: 0.72,
    clearcoatRoughness: high ? 0.02 : 0.04,
    attenuationColor: new THREE.Color(dark ? 0x3e4446 : 0xffffff),
    attenuationDistance: dark ? 2.6 : 18,
    flatShading: true,
    specularIntensity: 0.85,
    specularColor: new THREE.Color(0xffffff),
    side: THREE.FrontSide,
  })
  // Facet edges catch a hard flash. Keep the rim narrow so the body stays clear.
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      float crystalFacing = saturate(dot(normal, normalize(vViewPosition)));
      float crystalRim = pow(1.0 - crystalFacing, 8.2);
      outgoingLight += vec3(1.0) * crystalRim * ${dark ? '0.22' : '0.28'};
      #include <opaque_fragment>
      `,
    )
  }
  material.customProgramCacheKey = () => (dark ? 'crystal-smoke-glass-27' : 'crystal-clear-glass-26')
  return material
}
