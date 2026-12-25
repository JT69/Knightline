import * as THREE from 'three'
import type { Color, PieceSymbol } from 'chess.js'
import { crystalKnightGeometry, crystalPieceGeometry } from './crystalGeometry'
import { facetCrystal, fluteCrystal, subdivideCrystal } from './facetCrystal'
import { createLookPieces, type LookPieces } from './lookPieces'
import { loadStauntonGeometry, MODEL_SCALE, STAUNTON_NODE } from './staunton'

export { crystalFaceCount } from './facetCrystal'
export { crystalTriangleCount } from './crystalGeometry'

const CUT_TYPES = new Set<PieceSymbol>(['k', 'n'])

export async function loadCrystalPieces(environment: THREE.Texture): Promise<LookPieces> {
  const source = await loadStauntonGeometry()
  const cache = new Map<string, THREE.BufferGeometry>()
  for (const color of ['w', 'b'] as const) {
    cache.set(`${color}k`, crystalPieceGeometry('k'))
    const knight = source.get(STAUNTON_NODE[color].n)
    if (!knight) throw new Error(`Missing piece mesh ${STAUNTON_NODE[color].n}`)
    cache.set(`${color}n`, await crystalKnightGeometry(knight, MODEL_SCALE))
  }
  return createLookPieces({
    geometryFor: (color, type) => {
      const key = `${color}${type}`
      const hit = cache.get(key)
      if (hit) return hit
      if (CUT_TYPES.has(type)) throw new Error(`Missing cut crystal mesh ${key}`)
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
    // Opaque crystal. The facet colour comes from the reflected and refracted studio.
    color: dark ? 0x14181a : 0xf4f0e6,
    metalness: dark ? 0.08 : 0.02,
    roughness: dark ? 0.03 : 0.022,
    transmission: 0,
    thickness: 0,
    ior: 1.52,
    transparent: false,
    opacity: 1,
    depthWrite: true,
    envMapIntensity: dark ? (high ? 1.7 : 1.45) : high ? 1.85 : 1.6,
    clearcoat: 1,
    clearcoatRoughness: 0.02,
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
        vec3 crystalNormal = normalize( normal );
        vec3 crystalView = normalize( vViewPosition );
        vec3 crystalRefl = reflect( -crystalView, crystalNormal );
        vec3 crystalRefr = refract( -crystalView, crystalNormal, ${dark ? '0.74' : '0.68'} );
        if ( dot( crystalRefr, crystalRefr ) < 0.0001 ) crystalRefr = crystalRefl;
        vec3 crystalReflWorld = transformDirectionByInverseViewMatrix( crystalRefl, viewMatrix );
        vec3 crystalRefrWorld = transformDirectionByInverseViewMatrix( crystalRefr, viewMatrix );
        vec3 crystalReflEnv = textureLod( envMap, envMapRotation * crystalReflWorld, 0.0 ).rgb;
        vec3 crystalRefrEnv = textureLod( envMap, envMapRotation * crystalRefrWorld, 0.08 ).rgb;
        vec3 crystalFacet = mix( crystalReflEnv, crystalRefrEnv, ${dark ? '0.32' : '0.42'} );
        crystalFacet = clamp( ( crystalFacet - 0.30 ) * ${dark ? '2.05' : '2.35'} + 0.18, 0.0, 1.0 );
        vec3 crystalTint = ${dark ? 'vec3( 0.10, 0.11, 0.12 )' : 'vec3( 1.12, 1.08, 0.98 )'};
        vec3 crystalBody = crystalFacet * crystalTint * envMapIntensity;
        outgoingLight = mix( outgoingLight, crystalBody, ${dark ? '0.74' : '0.88'} );
        float crystalLuma = dot( crystalFacet, vec3( 0.299, 0.587, 0.114 ) );
        outgoingLight += vec3( 1.0 ) * smoothstep( 0.62, 0.92, crystalLuma ) * ${dark ? '0.72' : '0.22'};
      #endif
      float crystalFacing = saturate( dot( normalize( normal ), normalize( vViewPosition ) ) );
      float crystalRim = pow( 1.0 - crystalFacing, 4.2 );
      outgoingLight += vec3( 1.0 ) * crystalRim * ${dark ? '0.42' : '0.28'};
      #include <opaque_fragment>
      `,
    )
  }
  material.customProgramCacheKey = () => (dark ? 'crystal-smoke-solid-2' : 'crystal-clear-solid-2')
  return material
}
