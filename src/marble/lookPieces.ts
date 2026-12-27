import * as THREE from 'three'
import type { Color, PieceSymbol } from 'chess.js'
import { squareCenter } from './squares'

export type LookActor = {
  id: string
  color: Color
  type: PieceSymbol
  square: string
  root: THREE.Group
}

export type LookPlace = {
  square: string
  color: Color
  type: PieceSymbol
}

export type LookPieces = {
  group: THREE.Group
  actors: LookActor[]
  sync: (places: LookPlace[]) => void
  setQuality: (high: boolean) => void
  pickSquare: (raycaster: THREE.Raycaster) => string | null
  dispose: () => void
}

export function createLookPieces(options: {
  geometryFor: (color: Color, type: PieceSymbol) => THREE.BufferGeometry
  scale: number
  faceKnights: boolean
    materialFor: (color: Color, type: PieceSymbol, index: number, high: boolean) => THREE.Material
    disposeGeometry: () => void
    receiveShadow?: boolean
}): LookPieces {
  const group = new THREE.Group()
  const actors: LookActor[] = []
  let high = true

  const apply = (actor: LookActor) => {
    const mesh = actor.root.userData.mesh as THREE.Mesh
    const previous = mesh.material
    mesh.material = options.materialFor(actor.color, actor.type, actor.root.userData.index as number, high)
    if (previous instanceof THREE.Material) {
      const owned = previous.userData.maps as THREE.Texture[] | undefined
      owned?.forEach((texture) => texture?.dispose())
      previous.dispose()
    }
  }

  const makeActor = (color: Color, type: PieceSymbol, square: string, index: number): LookActor => {
    const root = new THREE.Group()
    const mesh = new THREE.Mesh(options.geometryFor(color, type))
    mesh.scale.setScalar(options.scale)
    mesh.castShadow = true
    mesh.receiveShadow = options.receiveShadow ?? true
    root.add(mesh)
    if (type === 'n' && options.faceKnights) {
      // Crystal knights are extruded facing +x. Turn them toward the opponent.
      mesh.rotation.y = color === 'w' ? -Math.PI / 2 : Math.PI / 2
    }
    const c = squareCenter(square)
    root.position.set(c.x, 0, c.z)
    root.userData.mesh = mesh
    root.userData.index = index
    group.add(root)
    const actor = { id: `${color}${type}${index}`, color, type, square, root }
    apply(actor)
    return actor
  }

  return {
    group,
    actors,
    setQuality(next) {
      high = next
      for (const actor of actors) apply(actor)
    },
    pickSquare(raycaster) {
      const meshes = actors.filter((actor) => actor.root.visible).map((actor) => actor.root.userData.mesh as THREE.Mesh)
      const hit = raycaster.intersectObjects(meshes, false)[0]
      if (!hit) return null
      return actors.find((actor) => actor.root.visible && actor.root.userData.mesh === hit.object)?.square ?? null
    },
    sync(places) {
      const used = new Set<LookActor>()
      places.forEach((place, index) => {
        let actor = actors.find((item) => !used.has(item) && item.color === place.color && item.type === place.type && item.square === place.square)
        if (!actor) actor = actors.find((item) => !used.has(item) && item.color === place.color && item.type === place.type)
        if (!actor) {
          actor = makeActor(place.color, place.type, place.square, actors.length + index)
          actors.push(actor)
        }
        used.add(actor)
        actor.square = place.square
        actor.root.visible = true
        const c = squareCenter(place.square)
        actor.root.position.set(c.x, 0, c.z)
        actor.root.scale.setScalar(1)
      })
      for (const actor of actors) {
        if (!used.has(actor)) actor.root.visible = false
      }
    },
    dispose() {
      options.disposeGeometry()
      group.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return
        const material = obj.material
        const drop = (item: THREE.Material) => {
          const owned = item.userData.maps as THREE.Texture[] | undefined
          if (owned) owned.forEach((texture) => texture?.dispose())
          item.dispose()
        }
        if (Array.isArray(material)) material.forEach(drop)
        else drop(material)
      })
    },
  }
}
