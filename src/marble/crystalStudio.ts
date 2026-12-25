import * as THREE from 'three'
import type { CrystalStudio } from './studio'

/**
 * Two studios. The board mirror needs one pale ceiling, or the far ranks
 * reflect the dark room and the squares split. The pieces need the opposite:
 * bright windows and dark cards, so a facet flashes instead of filling with
 * the ceiling. The sparkle studio is baked into the environment map only.
 * Nothing in the live room stands at board height, so a low camera sees the
 * board and the dark surround.
 *
 * The live room stays on its own layer. The playing camera sees the gradient
 * backdrop, and the mirror camera still sees the room.
 */
export function createCrystalStudio(renderer: THREE.WebGLRenderer): CrystalStudio {
  const group = new THREE.Group()
  addMirrorRoom(group)
  group.traverse((obj) => {
    obj.layers.set(2)
  })
  const backdrop = crystalBackdrop()
  group.userData.backdrop = backdrop

  const sparkle = new THREE.Group()
  addSparkleRoom(sparkle)
  const whiteSparkle = new THREE.Group()
  addWhiteRoom(whiteSparkle)

  const pmrem = new THREE.PMREMGenerator(renderer)
  const envScene = new THREE.Scene()
  envScene.add(sparkle)
  const environment = pmrem.fromScene(envScene, 0.008).texture
  const whiteScene = new THREE.Scene()
  whiteScene.add(whiteSparkle)
  // A sharper bake keeps window edges inside a facet, so the white pieces
  // do not collapse to one grey sample.
  const whiteEnvironment = pmrem.fromScene(whiteScene, 0.0015).texture
  pmrem.dispose()
  for (const root of [sparkle, whiteSparkle]) {
    root.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return
      obj.geometry.dispose()
      const material = obj.material
      if (Array.isArray(material)) material.forEach((item) => item.dispose())
      else material.dispose()
    })
  }

  return {
    group,
    environment,
    whiteEnvironment,
    backdrop,
    dispose() {
      backdrop.dispose()
      environment.dispose()
      whiteEnvironment.dispose()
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
    new THREE.BoxGeometry(240, 180, 240),
    new THREE.MeshBasicMaterial({ color: 0x3d4a50, side: THREE.BackSide }),
  )
  room.position.y = 36
  group.add(room)

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(240, 240),
    new THREE.MeshBasicMaterial({ color: 0x2c383c }),
  )
  floor.rotation.x = -Math.PI / 2
  floor.position.y = -1.24
  group.add(floor)

  // A 62-wide card ended at z = 31. Far-rank reflections missed it and hit the
  // dark room, which drew the seam. This slab covers every upward reflection.
  // Dark enough that the mirror does not wash the smoked squares into the pale ones.
  addPane(group, 168, 168, 0x7e888c, 0, 28, 0, Math.PI / 2, 0)

  const table = new THREE.Mesh(
    new THREE.CircleGeometry(48, 64),
    new THREE.MeshBasicMaterial({ color: 0x2c383c }),
  )
  table.rotation.x = -Math.PI / 2
  table.position.y = -1.22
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

/** Soft vertical gradient. Dark enough that white crystal and black crystal both separate from it. */
export function crystalBackdrop(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 4
  canvas.height = 256
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Crystal backdrop needs a canvas')
  const gradient = ctx.createLinearGradient(0, 0, 0, 256)
  gradient.addColorStop(0, '#4e5c62')
  gradient.addColorStop(0.38, '#3a484e')
  gradient.addColorStop(0.72, '#2c383e')
  gradient.addColorStop(1, '#243034')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 4, 256)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.needsUpdate = true
  return texture
}

/** Environment only. Strong bright and dark shapes, so cut glass sparkles. */
function addSparkleRoom(group: THREE.Group) {
  const room = new THREE.Mesh(
    new THREE.BoxGeometry(48, 36, 48),
    new THREE.MeshBasicMaterial({ color: 0x10161a, side: THREE.BackSide }),
  )
  room.position.y = 8
  group.add(room)

  // Bright windows with dark gaps between them, so a facet flashes and the next falls dark.
  addPane(group, 8.4, 5.4, 0xffffff, -7.2, 12.2, 16, 0, Math.PI)
  addPane(group, 8.4, 5.4, 0xfff8f0, 7.2, 12.2, 16, 0, Math.PI)
  addPane(group, 8.4, 5.4, 0xffffff, -7.2, 12.2, -16, 0, 0)
  addPane(group, 8.4, 5.4, 0xfff6ea, 7.2, 12.2, -16, 0, 0)
  addPane(group, 7.2, 8.2, 0xffffff, -16, 10.4, 0, 0, Math.PI / 2)
  addPane(group, 7.2, 8.2, 0xfff4e6, 16, 10.4, 0, 0, -Math.PI / 2)
  addPane(group, 5.2, 3.4, 0xffffff, 0, 13.4, 16, 0, Math.PI)
  addPane(group, 5.2, 3.4, 0xfffaf4, 0, 13.4, -16, 0, 0)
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

/**
 * White-piece studio. Cool windows, dark gaps, and a pale floor, so a facet
 * can hold a bright shape and a dark shape at the same time.
 */
function addWhiteRoom(group: THREE.Group) {
  const room = new THREE.Mesh(
    new THREE.BoxGeometry(48, 36, 48),
    new THREE.MeshBasicMaterial({ color: 0x1a2428, side: THREE.BackSide }),
  )
  room.position.y = 8
  group.add(room)

  addPane(group, 10.5, 6.4, 0xf7fcff, -8.2, 12.4, 16, 0, Math.PI)
  addPane(group, 10.5, 6.4, 0xffffff, 8.2, 12.4, 16, 0, Math.PI)
  addPane(group, 10.5, 6.4, 0xf4fbff, -8.2, 12.4, -16, 0, 0)
  addPane(group, 10.5, 6.4, 0xffffff, 8.2, 12.4, -16, 0, 0)
  addPane(group, 8.4, 9.2, 0xffffff, -16, 10.6, 0, 0, Math.PI / 2)
  addPane(group, 8.4, 9.2, 0xf3faff, 16, 10.6, 0, 0, -Math.PI / 2)
  addPane(group, 6.2, 3.2, 0xffffff, 0, 14.2, 15.6, 0, Math.PI)
  addPane(group, 6.2, 3.2, 0xf8fdff, 0, 14.2, -15.6, 0, 0)
  // Narrow strips. A refracted lookup draws these as bright lines inside a facet.
  addPane(group, 0.22, 7.2, 0xffffff, -11.2, 11.2, 15.5, 0, Math.PI)
  addPane(group, 0.22, 7.2, 0xffffff, 11.2, 11.2, 15.5, 0, Math.PI)
  addPane(group, 0.22, 7.2, 0xffffff, -11.2, 11.2, -15.5, 0, 0)
  addPane(group, 0.22, 7.2, 0xffffff, 11.2, 11.2, -15.5, 0, 0)
  addPane(group, 0.18, 6.4, 0xf7fcff, -15.5, 8.4, 5.4, 0, Math.PI / 2)
  addPane(group, 0.18, 6.4, 0xffffff, 15.5, 8.4, -5.4, 0, -Math.PI / 2)
  addPane(group, 3.8, 8.2, 0x05080a, -14.2, 9.2, 15.6, 0, Math.PI)
  addPane(group, 3.8, 8.2, 0x06090b, 14.2, 9.2, -15.6, 0, 0)
  addPane(group, 3.8, 8.2, 0x05080a, -15.6, 8.2, -7.4, 0, Math.PI / 2)
  addPane(group, 3.8, 8.2, 0x06090b, 15.6, 8.2, 7.4, 0, -Math.PI / 2)
  // A cool ceiling and a pale floor. Refraction that looks down stays light.
  addPane(group, 26, 26, 0xd5e2e6, 0, 16.4, 0, Math.PI / 2, 0)
  addPane(group, 18, 18, 0xc5d2d6, 0, -1.2, 0, -Math.PI / 2, 0)
}
