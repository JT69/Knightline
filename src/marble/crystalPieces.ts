import * as THREE from 'three'
import type { Color } from 'chess.js'
import { crystalKnightGeometry, crystalPieceGeometry } from './crystalGeometry'
import { createLookPieces, type LookPieces } from './lookPieces'
import { loadStauntonGeometry, MODEL_SCALE, STAUNTON_NODE } from './staunton'

export { crystalFaceCount } from './facetCrystal'
export { crystalTriangleCount } from './crystalGeometry'

export async function loadCrystalPieces(
  environment: THREE.Texture,
  whiteEnvironment: THREE.Texture = environment,
): Promise<LookPieces> {
  const source = await loadStauntonGeometry()
  const cache = new Map<string, THREE.BufferGeometry>()
  for (const color of ['w', 'b'] as const) {
    for (const type of ['k', 'q', 'b', 'r', 'p'] as const) cache.set(`${color}${type}`, crystalPieceGeometry(type))
    const knight = source.get(STAUNTON_NODE[color].n)
    if (!knight) throw new Error(`Missing piece mesh ${STAUNTON_NODE[color].n}`)
    cache.set(`${color}n`, await crystalKnightGeometry(knight, MODEL_SCALE))
  }
  return createLookPieces({
    geometryFor: (color, type) => {
      const key = `${color}${type}`
      const hit = cache.get(key)
      if (hit) return hit
      throw new Error(`Missing cut crystal mesh ${key}`)
    },
    scale: 1,
    faceKnights: false,
    receiveShadow: false,
    materialFor: (color, _type, _index, high) =>
      createCrystalMaterial(color, high, color === 'w' ? whiteEnvironment : environment),
    disposeGeometry: () => {
      for (const geo of cache.values()) geo.dispose()
      for (const geo of source.values()) geo.dispose()
    },
  })
}

export function createCrystalMaterial(color: Color, high: boolean, environment?: THREE.Texture): THREE.MeshPhysicalMaterial {
  const dark = color === 'b'
  if (!dark) return createWhiteCrystalMaterial(high, environment)

  const material = new THREE.MeshPhysicalMaterial({
    // Opaque crystal. The facet colour comes from the reflected and refracted studio.
    color: 0x14181a,
    metalness: 0.08,
    roughness: 0.03,
    transmission: 0,
    thickness: 0,
    ior: 1.52,
    transparent: false,
    opacity: 1,
    depthWrite: true,
    envMapIntensity: high ? 1.7 : 1.45,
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
        vec3 crystalRefr = refract( -crystalView, crystalNormal, 0.74 );
        if ( dot( crystalRefr, crystalRefr ) < 0.0001 ) crystalRefr = crystalRefl;
        vec3 crystalReflWorld = transformDirectionByInverseViewMatrix( crystalRefl, viewMatrix );
        vec3 crystalRefrWorld = transformDirectionByInverseViewMatrix( crystalRefr, viewMatrix );
        vec3 crystalReflEnv = textureLod( envMap, envMapRotation * crystalReflWorld, 0.0 ).rgb;
        vec3 crystalRefrEnv = textureLod( envMap, envMapRotation * crystalRefrWorld, 0.08 ).rgb;
        vec3 crystalFacet = mix( crystalReflEnv, crystalRefrEnv, 0.32 );
        crystalFacet = clamp( ( crystalFacet - 0.30 ) * 2.05 + 0.18, 0.0, 1.0 );
        vec3 crystalTint = vec3( 0.10, 0.11, 0.12 );
        vec3 crystalBody = crystalFacet * crystalTint * envMapIntensity;
        outgoingLight = mix( outgoingLight, crystalBody, 0.74 );
        float crystalLuma = dot( crystalFacet, vec3( 0.299, 0.587, 0.114 ) );
        outgoingLight += vec3( 1.0 ) * smoothstep( 0.62, 0.92, crystalLuma ) * 0.72;
      #endif
      float crystalFacing = saturate( dot( normalize( normal ), normalize( vViewPosition ) ) );
      float crystalRim = pow( 1.0 - crystalFacing, 4.2 );
      outgoingLight += vec3( 1.0 ) * crystalRim * 0.42;
      float crystalEdge = length( fwidth( normal ) );
      outgoingLight += vec3( 1.0 ) * smoothstep( 0.12, 0.55, crystalEdge ) * 0.62;
      #include <opaque_fragment>
      `,
    )
  }
  material.customProgramCacheKey = () => 'crystal-smoke-solid-3'
  return material
}

function createWhiteCrystalMaterial(high: boolean, environment?: THREE.Texture): THREE.MeshPhysicalMaterial {
  const material = new THREE.MeshPhysicalMaterial({
    // Opaque white crystal. Facet colour comes from reflection and refraction only.
    color: 0xffffff,
    metalness: 0,
    roughness: 0.02,
    transmission: 0,
    thickness: 0,
    ior: 1.52,
    transparent: false,
    opacity: 1,
    depthWrite: true,
    envMapIntensity: 1,
    clearcoat: 0,
    flatShading: true,
    specularIntensity: 0,
    side: THREE.FrontSide,
    envMap: environment ?? null,
  })
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCrystalOrigin;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvCrystalOrigin = ( modelMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCrystalOrigin;')
      .replace(
      '#include <opaque_fragment>',
      `
      #if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_PMREM )
        vec3 crystalNormal = normalize( normal );
        vec3 crystalView = normalize( vViewPosition );
        float crystalFacing = saturate( dot( crystalNormal, crystalView ) );
        // Grazing facets reflect more. Face-on facets stay with the refracted studio.
        float crystalFresnel = 0.04 + 0.96 * pow( 1.0 - crystalFacing, 3.6 );
        vec3 crystalRefl = reflect( -crystalView, crystalNormal );
        vec3 crystalRefr = refract( -crystalView, crystalNormal, 0.658 );
        if ( dot( crystalRefr, crystalRefr ) < 0.0001 ) crystalRefr = crystalRefl;
        vec3 crystalReflWorld = transformDirectionByInverseViewMatrix( crystalRefl, viewMatrix );
        vec3 crystalRefrWorld = transformDirectionByInverseViewMatrix( crystalRefr, viewMatrix );
        vec3 crystalWorldP = cameraPosition - transformDirectionByInverseViewMatrix( vViewPosition, viewMatrix );
        // One bounce off a capsule fixed on the piece axis, so the hit point
        // changes across a facet and the studio shapes slide inside it.
        vec3 crystalRay = normalize( crystalRefrWorld );
        vec3 crystalLocal = crystalWorldP - vCrystalOrigin;
        float crystalRadius = 0.13;
        float crystalA = crystalRay.x * crystalRay.x + crystalRay.z * crystalRay.z;
        float crystalB = 2.0 * ( crystalLocal.x * crystalRay.x + crystalLocal.z * crystalRay.z );
        float crystalC = crystalLocal.x * crystalLocal.x + crystalLocal.z * crystalLocal.z - crystalRadius * crystalRadius;
        float crystalH = crystalB * crystalB - 4.0 * crystalA * crystalC;
        vec3 crystalBounce = crystalRefrWorld;
        if ( crystalH > 0.0 && crystalA > 0.0001 ) {
          float crystalT = ( -crystalB - sqrt( crystalH ) ) / ( 2.0 * crystalA );
          if ( crystalT < 0.02 ) crystalT = ( -crystalB + sqrt( crystalH ) ) / ( 2.0 * crystalA );
          vec3 crystalHit = crystalLocal + crystalRay * crystalT;
          if ( crystalT > 0.02 && crystalHit.y > 0.08 && crystalHit.y < 1.55 ) {
            vec3 crystalInnerN = normalize( vec3( crystalHit.x, 0.0, crystalHit.z ) );
            crystalBounce = reflect( crystalRay, crystalInnerN );
          }
        }
        vec3 crystalLook = normalize( mix( crystalRefrWorld, crystalBounce, ${high ? '0.72' : '0.55'} ) );
        vec3 crystalReflEnv = textureLod( envMap, envMapRotation * crystalReflWorld, 0.0 ).rgb;
        vec3 crystalRefrEnv = textureLod( envMap, envMapRotation * crystalLook, 0.0 ).rgb;
        float crystalEdge = length( fwidth( crystalNormal ) );
        float crystalHot = smoothstep( 0.9, 1.7, dot( crystalReflEnv, vec3( 0.333 ) ) );
        float crystalSplit = crystalHot * smoothstep( 0.04, 0.28, crystalEdge );
        if ( crystalSplit > 0.001 ) {
          vec3 crystalRefrR = refract( -crystalView, crystalNormal, 0.648 );
          vec3 crystalRefrB = refract( -crystalView, crystalNormal, 0.670 );
          if ( dot( crystalRefrR, crystalRefrR ) < 0.0001 ) crystalRefrR = crystalRefr;
          if ( dot( crystalRefrB, crystalRefrB ) < 0.0001 ) crystalRefrB = crystalRefr;
          vec3 crystalEnvR = textureLod( envMap, envMapRotation * transformDirectionByInverseViewMatrix( crystalRefrR, viewMatrix ), 0.0 ).rgb;
          vec3 crystalEnvB = textureLod( envMap, envMapRotation * transformDirectionByInverseViewMatrix( crystalRefrB, viewMatrix ), 0.0 ).rgb;
          crystalRefrEnv.r = mix( crystalRefrEnv.r, crystalEnvR.r, crystalSplit * 0.55 );
          crystalRefrEnv.b = mix( crystalRefrEnv.b, crystalEnvB.b, crystalSplit * 0.55 );
        }
        vec3 crystalBody = mix( crystalRefrEnv, crystalReflEnv, crystalFresnel );
        float crystalLuma = dot( crystalBody, vec3( 0.299, 0.587, 0.114 ) );
        // Cool white, with the dark studio shapes left dark.
        crystalBody *= vec3( 0.96, 1.00, 1.06 );
        crystalBody = mix( crystalBody, vec3( 1.05, 1.07, 1.10 ), smoothstep( 0.55, 1.35, crystalLuma ) * 0.28 );
        crystalBody = max( crystalBody, vec3( 0.035, 0.042, 0.048 ) );
        // Narrow dark seams where facets meet, then small bright glints.
        crystalBody *= 1.0 - smoothstep( 0.08, 0.42, crystalEdge ) * 0.7;
        crystalBody += vec3( 1.0 ) * smoothstep( 1.25, 2.2, crystalLuma ) * 0.65;
        outgoingLight = crystalBody;
      #else
        outgoingLight = vec3( 0.92, 0.95, 0.97 );
      #endif
      #include <opaque_fragment>
      `,
    )
  }
  material.customProgramCacheKey = () => (high ? 'crystal-white-cut-2' : 'crystal-white-cut-2-smooth')
  return material
}
