import * as THREE from 'three'
import type { Color, PieceSymbol } from 'chess.js'
import { crystalPieceGeometry } from './crystalGeometry'
import { facetCrystal, fluteCrystal, subdivideCrystal } from './facetCrystal'
import { createLookPieces, type LookPieces } from './lookPieces'
import { loadStauntonGeometry, MODEL_SCALE, STAUNTON_NODE } from './staunton'

export { crystalFaceCount } from './facetCrystal'
export { crystalTriangleCount } from './crystalGeometry'

const CUT_TYPES = new Set<PieceSymbol>(['k', 'n'])

export async function loadCrystalPieces(environment: THREE.Texture): Promise<LookPieces> {
  const source = await loadStauntonGeometry()
  const cache = new Map<string, THREE.BufferGeometry>()
  return createLookPieces({
    geometryFor: (color, type) => {
      const key = `${color}${type}`
      const hit = cache.get(key)
      if (hit) return hit
      if (CUT_TYPES.has(type) && (type === 'k' || type === 'n')) {
        const cut = crystalPieceGeometry(color, type)
        cache.set(key, cut)
        return cut
      }
      const name = STAUNTON_NODE[color][type]
      const raw = source.get(name)
      if (!raw) throw new Error(`Missing piece mesh ${name}`)
      const once = subdivideCrystal(raw)
      const dense = type === 'n' ? once : subdivideCrystal(once)
      dense.computeBoundingBox()
      const top = dense.boundingBox?.max.y ?? 0
      const bottom = dense.boundingBox?.min.y ?? 0
      const crown = type === 'r' ? bottom + (top - bottom) * 0.78 : Infinity
      const cut = type === 'n' ? dense : fluteCrystal(dense, 36, 0.46, 0.012, crown)
      const faceted = type === 'n'
        ? facetCrystal(dense, 6.0, 0, 0.00024)
        : type === 'r'
          ? facetCrystal(cut, 8.5, 0, 0.00012)
          : facetCrystal(cut, 6.2, 36, 0.0003, 0.012)
      faceted.scale(MODEL_SCALE, MODEL_SCALE, MODEL_SCALE)
      if (cut !== dense) cut.dispose()
      if (dense !== once) once.dispose()
      dense.dispose()
      cache.set(key, faceted)
      return faceted
    },
    scale: 1,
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
  const material = new THREE.MeshPhysicalMaterial({
    // Solid crystal. The board must not show straight through the body.
    color: dark ? 0x0c1214 : 0xc5d0d4,
    metalness: 0.02,
    roughness: dark ? 0.04 : 0.028,
    transmission: 0,
    thickness: 0,
    ior: 1.52,
    transparent: false,
    opacity: 1,
    envMapIntensity: dark ? (high ? 2.15 : 1.8) : high ? 1.85 : 1.55,
    clearcoat: dark ? 1 : 0.9,
    clearcoatRoughness: 0.012,
    flatShading: true,
    specularIntensity: 1,
    specularColor: new THREE.Color(0xffffff),
    side: THREE.FrontSide,
    envMap: environment ?? null,
  })
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      #if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_PMREM )
        vec3 crystalView = normalize( vViewPosition );
        vec3 crystalRefr = refract( -crystalView, normal, ${dark ? '0.72' : '0.66'} );
        if ( dot( crystalRefr, crystalRefr ) < 0.0001 ) crystalRefr = -crystalView;
        vec3 crystalWorld = transformDirectionByInverseViewMatrix( crystalRefr, viewMatrix );
        vec3 crystalEnv = textureLod( envMap, envMapRotation * crystalWorld, 1.15 ).rgb;
        outgoingLight = mix( outgoingLight, crystalEnv * envMapIntensity, ${dark ? '0.52' : '0.62'} );
      #endif
      float crystalFacing = saturate( dot( normal, normalize( vViewPosition ) ) );
      float crystalRim = pow( 1.0 - crystalFacing, 3.4 );
      outgoingLight += vec3( 1.0 ) * crystalRim * ${dark ? '0.28' : '0.22' };
      #include <opaque_fragment>
      `,
    )
  }
  material.customProgramCacheKey = () => (dark ? 'crystal-smoke-cut-3' : 'crystal-clear-cut-3')
  return material
}
