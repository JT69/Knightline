import * as THREE from 'three'
import type { Color } from 'chess.js'
import { facetCrystal, fluteCrystal, subdivideCrystal } from './facetCrystal'
import { createLookPieces, type LookPieces } from './lookPieces'
import { loadStauntonGeometry, MODEL_SCALE, STAUNTON_NODE } from './staunton'

export { crystalFaceCount } from './facetCrystal'

export async function loadCrystalPieces(environment: THREE.Texture): Promise<LookPieces> {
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
      const cut = type === 'n' ? dense : fluteCrystal(dense, 36, 0.46, 0.012, crown)
      const faceted = type === 'n'
        ? facetCrystal(dense, 6.0, 0, 0.00024)
        : type === 'r'
          ? facetCrystal(cut, 8.5, 0, 0.00012)
          : facetCrystal(cut, 6.2, 36, 0.0003, 0.012)
      if (cut !== dense) cut.dispose()
      if (dense !== once) once.dispose()
      dense.dispose()
      cache.set(name, faceted)
      return faceted
    },
    scale: MODEL_SCALE,
    faceKnights: false,
    receiveShadow: false,
    materialFor: (color, _type, _index, high) => createCrystalMaterial(color, high, environment),
    disposeGeometry: () => {
      for (const geo of cache.values()) geo.dispose()
      for (const geo of source.values()) geo.dispose()
    },
  })
}

export function createCrystalMaterial(color: Color, high: boolean, environment?: THREE.Texture): THREE.MeshPhysicalMaterial {
  const dark = color === 'b'
  // Thickness is local. Three multiplies by the mesh scale, so divide the world ray first.
  // Enough body that refraction bends the square under the stem, short enough
  // that the board and the far pieces still show through.
  // A short clear path still bends the square. A longer path smeared the
  // close-up into a pale streak.
  const worldThickness = dark ? 0.26 : 0.17
  const material = new THREE.MeshPhysicalMaterial({
    // Smoke stays grey glass. Clear glass stays colourless so the square
    // under the stem is what you see, not a white fill.
    color: dark ? 0x22282a : 0xffffff,
    metalness: 0,
    // Roughness above zero blurs the transmission buffer. Both qualities stay
    // at zero so the square behind a stem stays sharp.
    roughness: 0,
    // Open glass. The board has to stay visible through the piece.
    transmission: high ? (dark ? 0.9 : 0.997) : dark ? 0.84 : 0.985,
    thickness: worldThickness / MODEL_SCALE,
    ior: dark ? 1.68 : 1.72,
    dispersion: high ? (dark ? 0.02 : 0.035) : 0,
    transparent: false,
    opacity: 1,
    // Bound sparkle map. Low fill keeps the clear body open; the windows
    // still flash on a facet that turns toward them.
    envMapIntensity: dark ? 1.62 : high ? 0.46 : 0.4,
    clearcoat: dark ? 0.88 : 0.32,
    clearcoatRoughness: 0.001,
    attenuationColor: new THREE.Color(dark ? 0x14191b : 0xffffff),
    attenuationDistance: dark ? 1.5 : 24,
    flatShading: true,
    specularIntensity: 1,
    specularColor: new THREE.Color(0xffffff),
    side: THREE.FrontSide,
    envMap: environment ?? null,
  })
  // Cut glass reads by the join: a dark groove and a hard bright lip.
  // The body itself stays open so the square shows through.
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      float crystalFacing = saturate(dot(normal, normalize(vViewPosition)));
      float crystalCut = smoothstep(0.16, 0.52, length(fwidth(normal)));
      outgoingLight *= mix(1.0, ${dark ? '0.52' : '0.38'}, crystalCut);
      outgoingLight += vec3(1.0) * crystalCut * ${dark ? '0.24' : '0.38'};
      float crystalEdge = pow(1.0 - crystalFacing, 3.8);
      outgoingLight *= mix(1.0, ${dark ? '0.7' : '0.58'}, crystalEdge);
      float crystalRim = pow(1.0 - crystalFacing, 5.2);
      outgoingLight += vec3(1.0) * crystalRim * ${dark ? '0.42' : '0.58'};
      #include <opaque_fragment>
      `,
    )
  }
  material.customProgramCacheKey = () => (dark ? 'crystal-smoke-glass-90' : 'crystal-clear-glass-90')
  return material
}
