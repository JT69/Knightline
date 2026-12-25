import * as THREE from 'three'
import type { CrystalStudio } from './studio'

/**
 * Two studios. The board mirror needs one pale ceiling, or the far ranks
 * reflect the dark room and the squares split. The pieces need the opposite:
 * bright windows and dark cards, so a facet flashes instead of filling with
 * the ceiling. The sparkle studio is baked into the environment map only.
 * Nothing in the live room stands at board height, so a low camera sees the
 * board and the dark surround.
 */
export function createCrystalStudio(renderer: THREE.WebGLRenderer): CrystalStudio {
  const group = new THREE.Group()
  addMirrorRoom(group)

  const sparkle = new THREE.Group()
  addSparkleRoom(sparkle)

  const pmrem = new THREE.PMREMGenerator(renderer)
  const envScene = new THREE.Scene()
  envScene.add(sparkle)
  const environment = pmrem.fromScene(envScene, 0.008).texture
  pmrem.dispose()
  sparkle.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return
    obj.geometry.dispose()
    const material = obj.material
    if (Array.isArray(material)) material.forEach((item) => item.dispose())
    else material.dispose()
  })

  return {
    group,
    environment,
    dispose() {
      environment.dispose()
      group.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return
        obj.geometry.dispose()
        const material = obj.material
        if (Array.isArray(material)) material.forEach((item) => item.dispose())
        else material.dispose()
      })
    },
  }
}

function addPane(
  group: THREE.Group,
  w: number,
  h: number,
  color: number,
  x: number,
  y: number,
  z: number,
  rx: number,
  ry: number,
) {
  const pane = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }),
  )
  pane.position.set(x, y, z)
  pane.rotation.set(rx, ry, 0)
  group.add(pane)
}

/** Live room. The planar mirror reflects this, so the ceiling has to cover every square. */
function addMirrorRoom(group: THREE.Group) {
  const room = new THREE.Mesh(
    new THREE.BoxGeometry(180, 120, 180),
    new THREE.MeshBasicMaterial({ color: 0x1a2228, side: THREE.BackSide }),
  )
  room.position.y = 28
  group.add(room)

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(180, 180),
    new THREE.MeshBasicMaterial({ color: 0x14181a }),
  )
  floor.rotation.x = -Math.PI / 2
  floor.position.y = -1.55
  group.add(floor)

  // A 62-wide card ended at z = 31. Far-rank reflections missed it and hit the
  // dark room, which drew the seam. This slab covers every upward reflection.
  // Dark enough that the mirror does not wash the smoked squares into the pale ones.
  addPane(group, 168, 168, 0x7e888c, 0, 28, 0, Math.PI / 2, 0)

  const table = new THREE.Mesh(
    new THREE.CircleGeometry(14, 48),
    new THREE.MeshBasicMaterial({ color: 0x0c0d0f }),
  )
  table.rotation.x = -Math.PI / 2
  table.position.y = -1.28
  group.add(table)
}

/**
 * Three.js replaces envMapIntensity with scene.environmentIntensity when a
 * material leaves envMap empty and uses the scene environment. Crystal sets
 * the sparkle map on the material so the cut facets and the polished edge
 * keep their own strength.
 */
export function bindCrystalEnvironment(root: THREE.Object3D, environment: THREE.Texture) {
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return
    const materials = Array.isArray(obj.material) ? obj.material : [obj.material]
    for (const material of materials) {
      if (!(material instanceof THREE.MeshPhysicalMaterial)) continue
      material.envMap = environment
      material.needsUpdate = true
    }
  })
}

/** Environment only. Strong bright and dark shapes, so cut glass sparkles. */
function addSparkleRoom(group: THREE.Group) {
  const room = new THREE.Mesh(
    new THREE.BoxGeometry(48, 36, 48),
    new THREE.MeshBasicMaterial({ color: 0x07090b, side: THREE.BackSide }),
  )
  room.position.y = 8
  group.add(room)

  // Bright windows.
  addPane(group, 7.2, 4.6, 0xffffff, -6.4, 12, 16, 0, Math.PI)
  addPane(group, 7.2, 4.6, 0xfff8f0, 6.4, 12, 16, 0, Math.PI)
  addPane(group, 7.2, 4.6, 0xffffff, -6.4, 12, -16, 0, 0)
  addPane(group, 7.2, 4.6, 0xfff6ea, 6.4, 12, -16, 0, 0)
  addPane(group, 6.4, 7.4, 0xffffff, -16, 10, 0, 0, Math.PI / 2)
  addPane(group, 6.4, 7.4, 0xfff4e6, 16, 10, 0, 0, -Math.PI / 2)
  // Hard strips. A facet catches these as a line of light.
  addPane(group, 0.28, 6.4, 0xffffff, -10.4, 11, 15.6, 0, Math.PI)
  addPane(group, 0.28, 6.4, 0xffffff, 10.4, 11, 15.6, 0, Math.PI)
  addPane(group, 0.28, 6.4, 0xffffff, -10.4, 11, -15.6, 0, 0)
  addPane(group, 0.28, 6.4, 0xffffff, 10.4, 11, -15.6, 0, 0)
  addPane(group, 0.22, 5.6, 0xffffff, -15.6, 8, 6.2, 0, Math.PI / 2)
  addPane(group, 0.22, 5.6, 0xfff8f2, 15.6, 8, -6.2, 0, -Math.PI / 2)
  // Dark cards beside the windows. A facet turning off a window falls dark.
  addPane(group, 4.6, 7.6, 0x030405, -14.5, 9, 15.7, 0, Math.PI)
  addPane(group, 4.6, 7.6, 0x040506, 14.5, 9, -15.7, 0, 0)
  addPane(group, 4.6, 7.6, 0x030405, -15.7, 8, -8, 0, Math.PI / 2)
  addPane(group, 4.6, 7.6, 0x040506, 15.7, 8, 8, 0, -Math.PI / 2)
  // A dim ceiling, not a white wash. Clear glass stays grey and open.
  addPane(group, 22, 22, 0x161c20, 0, 16, 0, Math.PI / 2, 0)
}
