import * as THREE from 'three'
import { woodMaps } from './woodGrain'

export type WoodKind = 'ebony' | 'ivory'

export function createWoodMaterial(kind: WoodKind, high: boolean, seed: number): THREE.MeshPhysicalMaterial {
  const ivory = kind === 'ivory'
  const source = woodMaps(kind)
  const map = source.color.clone()
  const roughnessMap = source.rough.clone()
  const normalMap = source.normal.clone()
  const offset = new THREE.Vector2(seed * 0.17, seed * 0.11)
  map.offset.copy(offset)
  roughnessMap.offset.copy(offset)
  normalMap.offset.copy(offset)
  map.needsUpdate = true
  roughnessMap.needsUpdate = true
  normalMap.needsUpdate = true
  return new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map,
    roughnessMap,
    normalMap,
    normalScale: new THREE.Vector2(ivory ? 0.38 : 0.86, ivory ? 0.38 : 0.86),
    roughness: ivory ? 0.1 : 0.065,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: ivory ? 0.026 : 0.012,
    envMapIntensity: ivory ? 1.02 : 1.78,
    transmission: high && ivory ? 0.28 : 0,
    thickness: ivory ? 0.72 : 0.2,
    ior: ivory ? 1.54 : 1.52,
    attenuationColor: new THREE.Color(ivory ? 0xf0d2a0 : 0x0c0a09),
    attenuationDistance: ivory ? 2.2 : 0.45,
    specularIntensity: 1,
    specularColor: new THREE.Color(ivory ? 0xfff6ea : 0xfff4ea),
  })
}
