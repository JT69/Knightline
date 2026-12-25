import * as THREE from 'three'

export type CrystalStudio = {
  group: THREE.Group
  environment: THREE.Texture
  /** White Crystal pieces use this map. Black pieces keep `environment`. */
  whiteEnvironment?: THREE.Texture
  backdrop?: THREE.Texture
  dispose: () => void
}

/** Warm indoor light for walnut. Daylight sky is what turned the frame mauve. */
export function createWalnutStudio(renderer: THREE.WebGLRenderer): CrystalStudio {
  const group = new THREE.Group()
  const room = new THREE.Mesh(
    new THREE.BoxGeometry(48, 36, 48),
    new THREE.MeshBasicMaterial({ color: 0x3c2e24, side: THREE.BackSide }),
  )
  room.position.y = 8
  group.add(room)

  const addPane = (w: number, h: number, color: number, x: number, y: number, z: number, rx: number, ry: number) => {
    const pane = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }),
    )
    pane.position.set(x, y, z)
    pane.rotation.set(rx, ry, 0)
    group.add(pane)
  }
  addPane(10, 6, 0xfff4ea, -8, 7, 14, 0, Math.PI)
  addPane(10, 6, 0xfff0e4, 8, 7, 14, 0, Math.PI)
  addPane(8, 5, 0xfff6ee, 0, 8, -14, 0, 0)
  addPane(6, 8, 0xf7efe6, -14, 6, 0, 0, Math.PI / 2)
  addPane(6, 8, 0xf8f1e8, 14, 6, 0, 0, -Math.PI / 2)
  addPane(12, 8, 0x5a4638, 0, 16, 0, Math.PI / 2, 0)

  const pmrem = new THREE.PMREMGenerator(renderer)
  const envScene = new THREE.Scene()
  envScene.add(group.clone(true))
  const environment = pmrem.fromScene(envScene, 0.04).texture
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
