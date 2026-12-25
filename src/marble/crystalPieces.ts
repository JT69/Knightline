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
  const worldThickness = dark ? 0.3 : 0.17
  const material = new THREE.MeshPhysicalMaterial({
    // Smoke stays grey glass. Clear glass stays colourless so the board
    // and the far pieces show through the stem, the way cut crystal does.
    color: dark ? 0x3c4448 : 0xffffff,
    metalness: 0,
    roughness: high ? 0.0 : 0.012,
    // Open glass. A milky fill hid the cuts and read as frosted plastic.
    // The silhouette, not the body, keeps the Staunton outline on a pale square.
    transmission: high ? (dark ? 0.88 : 0.975) : dark ? 0.8 : 0.94,
    thickness: worldThickness / MODEL_SCALE,
    ior: dark ? 1.68 : 1.78,
    dispersion: high ? (dark ? 0.08 : 0.22) : 0,
    transparent: false,
    opacity: 1,
    // Facet flash comes from the studio windows. A heavy fill washed the cuts flat.
    envMapIntensity: dark ? 1.36 : 1.72,
    clearcoat: 1,
    clearcoatRoughness: high ? 0.004 : 0.018,
    attenuationColor: new THREE.Color(dark ? 0x262c2e : 0xffffff),
    attenuationDistance: dark ? 2.3 : 16,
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
      float crystalRim = pow(1.0 - crystalFacing, ${dark ? '6.4' : '5.6'});
      outgoingLight += vec3(${dark ? '0.78, 0.82, 0.84' : '1.0'}) * crystalRim * ${dark ? '0.42' : '0.78'};
      // Flat cuts catch a hard flash. The body itself stays open.
      vec3 crystalKey = normalize(vec3(0.42, 0.78, 0.46));
      float crystalTurn = dot(normal, crystalKey);
      float crystalFlash = pow(max(crystalTurn, 0.0), 26.0);
      outgoingLight += vec3(1.0) * crystalFlash * ${dark ? '0.26' : '0.48'};
      // A thin dark line on the silhouette. The face stays clear glass, so a
      // top view still shows the piece without frosting the body.
      float crystalEdge = smoothstep(0.62, 0.86, 1.0 - crystalFacing);
      outgoingLight *= ${dark ? '1.0' : 'mix(1.0, 0.48, crystalEdge)'};
      #include <opaque_fragment>
      `,
    )
  }
  material.customProgramCacheKey = () => (dark ? 'crystal-smoke-glass-61' : 'crystal-clear-glass-61')
  return material
}
