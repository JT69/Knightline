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
      dense.computeBoundingBox()
      const top = dense.boundingBox?.max.y ?? 0
      const bottom = dense.boundingBox?.min.y ?? 0
      // Keep the rook parapet out of the radial cut. The body can still take the panels.
      const crown = type === 'r' ? bottom + (top - bottom) * 0.78 : Infinity
      const cut = type === 'n' ? dense : fluteCrystal(dense, 44, 0.34, 0.009, crown)
      const faceted = type === 'n'
        ? facetCrystal(dense, 6.0, 0, 0.00024)
        : type === 'r'
          ? facetCrystal(cut, 8.5, 0, 0.00012)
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
  const worldThickness = dark ? 0.3 : 0.18
  const material = new THREE.MeshPhysicalMaterial({
    // Smoke stays grey glass. Clear glass keeps a cool tint so the body separates
    // from a pale square, while the board still shows through the stem.
    color: dark ? 0x3e464a : 0xd5e2e4,
    metalness: 0,
    roughness: high ? 0.0 : 0.01,
    // Open enough to read as glass. Fully colourless glass vanished on the pale squares.
    transmission: high ? (dark ? 0.84 : 0.88) : dark ? 0.76 : 0.82,
    thickness: worldThickness / MODEL_SCALE,
    ior: dark ? 1.68 : 1.78,
    dispersion: high ? (dark ? 0.06 : 0.16) : 0,
    transparent: false,
    opacity: 1,
    // Facet flash comes from the studio windows. A heavy fill washed the cuts flat.
    envMapIntensity: dark ? 1.35 : 1.62,
    clearcoat: 1,
    clearcoatRoughness: high ? 0.006 : 0.02,
    attenuationColor: new THREE.Color(dark ? 0x2a3033 : 0xb7c8ca),
    attenuationDistance: dark ? 2.0 : 5.5,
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
      float crystalRim = pow(1.0 - crystalFacing, ${dark ? '6.4' : '6.6'});
      outgoingLight += vec3(${dark ? '0.72, 0.76, 0.78' : '1.0'}) * crystalRim * ${dark ? '0.38' : '0.62'};
      // Flat cuts catch a hard flash. The body itself stays open.
      vec3 crystalKey = normalize(vec3(0.42, 0.78, 0.46));
      float crystalTurn = dot(normal, crystalKey);
      float crystalFlash = pow(max(crystalTurn, 0.0), 26.0);
      outgoingLight += vec3(1.0) * crystalFlash * ${dark ? '0.26' : '0.42'};
      // From above the face points at the camera. A light cool body, darker than
      // the square, keeps the piece readable without turning it into plastic.
      float crystalBody = ${dark ? '1.0' : 'mix(0.70, 0.94, crystalRim)'};
      outgoingLight *= crystalBody;
      float crystalEdge = smoothstep(0.34, 0.86, 1.0 - crystalFacing);
      outgoingLight *= ${dark ? '1.0' : 'mix(1.0, 0.52, crystalEdge)'};
      #include <opaque_fragment>
      `,
    )
  }
  material.customProgramCacheKey = () => (dark ? 'crystal-smoke-glass-56' : 'crystal-clear-glass-56')
  return material
}
