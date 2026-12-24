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
      // Lead crystal is cut. Deeper panels catch a hard highlight, and 56
      // sectors keep the cuts fine enough to read as glass rather than a low-poly shell.
      const cut = type === 'n' ? dense : fluteCrystal(dense, 56, 0.46, 0.012)
      const faceted = type === 'n'
        ? facetCrystal(dense, 4.8, 0, 0.00032)
        : facetCrystal(cut, 5.8, 56, 0.0004, 0.0048)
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
  const worldThickness = dark ? 0.48 : 0.32
  const material = new THREE.MeshPhysicalMaterial({
    // Smoke stays grey glass, not black plastic. Clear stays colourless.
    // A lighter smoke colour lets the board show through the body.
    color: dark ? 0x8a8e90 : 0xffffff,
    metalness: 0,
    roughness: high ? 0.0 : 0.012,
    // Open enough that the board and the opposing pieces stay visible through the glass.
    transmission: high ? (dark ? 0.94 : 0.98) : dark ? 0.82 : 0.94,
    thickness: worldThickness / MODEL_SCALE,
    ior: dark ? 1.72 : 1.8,
    dispersion: high ? (dark ? 0.12 : 0.28) : 0,
    transparent: false,
    opacity: 1,
    envMapIntensity: dark ? 2.6 : 2.7,
    clearcoat: 1,
    clearcoatRoughness: high ? 0.0 : 0.02,
    attenuationColor: new THREE.Color(dark ? 0x6a6e70 : 0xffffff),
    attenuationDistance: dark ? 2.8 : 14,
    flatShading: true,
    specularIntensity: 1,
    specularColor: new THREE.Color(0xffffff),
    side: THREE.FrontSide,
  })
  // Facet edges catch a hard flash. Keep the rim narrow so the body stays clear.
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      float crystalFacing = saturate(dot(normal, normalize(vViewPosition)));
      float crystalRim = pow(1.0 - crystalFacing, 7.4);
      outgoingLight += vec3(1.0) * crystalRim * ${dark ? '0.48' : '0.55'};
      #include <opaque_fragment>
      `,
    )
  }
  material.customProgramCacheKey = () => (dark ? 'crystal-smoke-cut-25' : 'crystal-clear-cut-24')
  return material
}
