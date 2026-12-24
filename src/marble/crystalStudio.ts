import * as THREE from 'three'
import type { CrystalStudio } from './studio'

/**
 * A dark studio with bright windows and a lighter ceiling. Clear glass needs
 * that contrast: facets flash against the windows, and a low camera still
 * sees light through the pieces.
 *
 * Cards that a low camera can fly through stay on the room walls, outside the
 * orbit. The ceiling and the far walls stay where the board mirror needs them,
 * so the squares keep their tone.
 */
export function createCrystalStudio(renderer: THREE.WebGLRenderer): CrystalStudio {
  const group = new THREE.Group()
  const room = new THREE.Mesh(
    new THREE.BoxGeometry(64, 80, 64),
    new THREE.MeshBasicMaterial({ color: 0x1c242a, side: THREE.BackSide }),
  )
  room.position.y = 18
  group.add(room)

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(64, 64),
    new THREE.MeshBasicMaterial({ color: 0x1c2022 }),
  )
  floor.rotation.x = -Math.PI / 2
  floor.position.y = -1.55
  group.add(floor)

  const addPane = (w: number, h: number, color: number, x: number, y: number, z: number, rx: number, ry: number) => {
    const pane = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }),
    )
    pane.position.set(x, y, z)
    pane.rotation.set(rx, ry, 0)
    group.add(pane)
  }

  // Large bright windows, dark mullions, and dark cards. Facets flash against these.
  // Windows sit high and behind the board so the default view stays dark, while
  // facets and the glass edge still catch the bright panes.
  addPane(7.2, 4.6, 0xffffff, -6.4, 26, 30, 0, Math.PI)
  addPane(7.2, 4.6, 0xf7f4ee, 6.4, 26, 30, 0, Math.PI)
  addPane(7.2, 4.6, 0xffffff, -6.4, 26, -30, 0, 0)
  addPane(7.2, 4.6, 0xfff6ea, 6.4, 26, -30, 0, 0)
  // Narrow bright strips so a facet can catch a hard highlight instead of a soft wash.
  addPane(0.22, 4.4, 0xffffff, -8.8, 26, 29.6, 0, Math.PI)
  addPane(0.22, 4.4, 0xffffff, 8.8, 26, 29.6, 0, Math.PI)
  addPane(0.22, 4.4, 0xffffff, -8.8, 26, -29.6, 0, 0)
  addPane(0.22, 4.4, 0xffffff, 8.8, 26, -29.6, 0, 0)
  addPane(0.14, 3.8, 0xffffff, -3.2, 25, 29.5, 0, Math.PI)
  addPane(0.14, 3.8, 0xffffff, 3.2, 25, -29.5, 0, 0)
  // Dark frames so the bright panes read as windows, not blank walls.
  addPane(7.6, 0.18, 0x070809, -6.4, 28.4, 29.9, 0, Math.PI)
  addPane(7.6, 0.18, 0x070809, 6.4, 28.4, 29.9, 0, Math.PI)
  addPane(7.6, 0.18, 0x070809, -6.4, 23.6, 29.9, 0, Math.PI)
  addPane(7.6, 0.18, 0x070809, 6.4, 23.6, 29.9, 0, Math.PI)
  // A wide mid ceiling. The playing surface reflects this, not the black room,
  // so the glass stays one slab. A small card left most squares reflecting black,
  // and the square paint then read as a checker.
  // High enough that a zoomed-out top camera stays below it. Wide enough that
  // the board mirror still sees the pale slab instead of the black room.
  addPane(62, 62, 0xa8b2b6, 0, 26, 0, Math.PI / 2, 0)
  // The far ranks reflect behind the board, not the overhead card. A dim wall
  // there keeps those squares from falling back to the black room. The walls
  // sit outside the zoomed orbit so a low camera does not pass through them.
  addPane(36, 18, 0x4a5054, 0, 8, 28, 0, Math.PI)
  addPane(36, 18, 0x484e52, 0, 8, -28, 0, 0)
  addPane(7.2, 8.2, 0xffffff, -28, 14, 0, 0, Math.PI / 2)
  addPane(7.2, 8.2, 0xfff4e6, 28, 14, 0, 0, -Math.PI / 2)
  // No centre mullion on the far wall. A low camera sees that strip as a black post.
  // Side cards stay on the walls. A low camera used to fly through the nearer ones
  // and the white window filled the frame.
  addPane(6.2, 10, 0x08090a, -28, 2.4, 9, 0, Math.PI / 2)
  addPane(6.2, 10, 0x090a0b, 28, 2.4, -9, 0, -Math.PI / 2)
  addPane(14, 3.2, 0x1a1816, 0, 1.1, -28, 0, 0)
  // A card behind the far rank. Clear glass needs a tone to transmit. It stays
  // behind the board from the playing view, outside the zoomed orbit, and dark
  // enough that it is not a white bar.
  addPane(24, 10, 0x4c4e50, 0, 3.6, 27, 0, Math.PI)
  addPane(24, 10, 0x444648, 0, 3.6, -27, 0, 0)
  // Mid-height strips on the side walls. Facets catch these, and a low camera
  // no longer passes through them.
  addPane(0.16, 2.8, 0xffffff, -28, 3.2, 8.6, 0, Math.PI / 2)
  addPane(0.16, 2.8, 0xffffff, 28, 3.2, 8.6, 0, -Math.PI / 2)
  addPane(0.16, 2.8, 0xfff8f2, -28, 3.2, -8.6, 0, Math.PI / 2)
  addPane(0.16, 2.8, 0xfff8f2, 28, 3.2, -8.6, 0, -Math.PI / 2)
  // Bright cards on the side walls so clear glass has a hard highlight to catch.
  addPane(2.4, 3.6, 0xffffff, -28, 3.4, 6.2, 0, Math.PI / 2)
  addPane(2.4, 3.6, 0xfff8f0, 28, 3.4, -6.2, 0, -Math.PI / 2)
  addPane(1.1, 2.2, 0xffffff, -28, 2.6, -3.4, 0, Math.PI / 2)
  addPane(1.1, 2.2, 0xfffaf4, 28, 2.6, 3.4, 0, -Math.PI / 2)
  // A dark table under the board. The glass edge needs a dark ground, and a
  // bright card beside it, so the polished side catches a hard highlight.
  const table = new THREE.Mesh(
    new THREE.CircleGeometry(11, 48),
    new THREE.MeshBasicMaterial({ color: 0x0c0d0f }),
  )
  table.rotation.x = -Math.PI / 2
  table.position.y = -1.28
  group.add(table)
  // Side windows sit on the walls, outside the orbit. Cards nearer the board
  // filled a low side view.
  addPane(4.2, 6.2, 0xffffff, -28, 2.6, 1.2, 0, Math.PI / 2)
  addPane(4.2, 6.2, 0xfff6ea, 28, 2.6, -1.2, 0, -Math.PI / 2)
  addPane(0.18, 5.4, 0xffffff, -28, 2.4, 3.4, 0, Math.PI / 2)
  addPane(0.18, 5.4, 0xffffff, 28, 2.4, -3.4, 0, -Math.PI / 2)
  // Low side strips light the glass foot without entering the playing view.
  addPane(3.4, 0.55, 0xf4f1ea, -28, -0.42, 0, 0, Math.PI / 2)
  addPane(3.4, 0.55, 0xe7e2d8, 28, -0.42, 0, 0, -Math.PI / 2)

  const pmrem = new THREE.PMREMGenerator(renderer)
  const envScene = new THREE.Scene()
  envScene.add(group.clone(true))
  const environment = pmrem.fromScene(envScene, 0.02).texture
  pmrem.dispose()
  envScene.traverse((obj) => {
    if (obj instanceof THREE.Mesh) obj.geometry.dispose()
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
