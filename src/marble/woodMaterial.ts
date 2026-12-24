import * as THREE from 'three'
import { MODEL_SCALE } from './staunton'
import { woodMaps } from './woodGrain'

export type WoodKind = 'ebony' | 'ivory'

export function createWoodMaterial(kind: WoodKind, high: boolean, seed: number): THREE.MeshPhysicalMaterial {
  const ivory = kind === 'ivory'
  if (ivory) {
    // Ivory is polished cream, not pale timber. Maps with rings read as wood,
    // so the surface stays smooth, with only a soft warmth in the thicker parts.
    const material = new THREE.MeshPhysicalMaterial({
      color: 0xf3e2c8,
      roughness: high ? 0.04 : 0.065,
      metalness: 0,
      clearcoat: 1,
      clearcoatRoughness: high ? 0.024 : 0.04,
      envMapIntensity: 1.12,
      // Ivory is only softly translucent. A higher transmission lenses the walnut
      // grain through the piece and reads as wood rings.
      transmission: high ? 0.12 : 0.06,
      thickness: 0.22 / MODEL_SCALE,
      ior: 1.54,
      attenuationColor: new THREE.Color(0xf0d2ae),
      attenuationDistance: 0.85,
      specularIntensity: 1,
      specularColor: new THREE.Color(0xfff6ea),
    })
    material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
        float ivoryFacing = saturate(dot(normal, normalize(vViewPosition)));
        float ivoryRecess = pow(1.0 - ivoryFacing, 2.4);
        outgoingLight *= 1.0 - ivoryRecess * 0.16;
        outgoingLight *= vec3(1.0, 0.985, 0.955);
        #include <opaque_fragment>
        `,
      )
    }
    material.customProgramCacheKey = () => 'ivory-cream-1'
    return material
  }
  const source = woodMaps(kind)
  const roughnessMap = source.rough.clone()
  const normalMap = source.normal.clone()
  const offset = new THREE.Vector2(seed * 0.17, seed * 0.11)
  roughnessMap.offset.copy(offset)
  normalMap.offset.copy(offset)
  roughnessMap.needsUpdate = true
  normalMap.needsUpdate = true
  const material = new THREE.MeshPhysicalMaterial({
    // The grain map already carries the near-black colour. A second dark tint
    // crushed the pores out of the polish.
    color: 0xffffff,
    roughnessMap,
    normalMap,
    // Strong enough that the close polish still shows the pores, without
    // turning the highlights into vertical streaks.
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughness: 0.04,
    metalness: 0,
    clearcoat: 0.82,
    clearcoatRoughness: 0.028,
    envMapIntensity: 1.05,
    transmission: 0,
    thickness: 0.2,
    ior: 1.5,
    attenuationColor: new THREE.Color(0x090807),
    attenuationDistance: 0.4,
    specularIntensity: 1,
    specularColor: new THREE.Color(0xfff8f2),
  })
  const map = source.color.clone()
  map.offset.copy(offset)
  map.needsUpdate = true
  material.map = map
  material.userData.maps = [material.map, roughnessMap, normalMap]
  return material
}
