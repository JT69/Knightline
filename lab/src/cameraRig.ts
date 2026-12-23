import * as THREE from 'three'

export interface CameraRig {
  camera: THREE.PerspectiveCamera
  update: (dt: number) => boolean
  resize: (width: number, height: number) => void
  reset: () => void
  top: () => void
  blackSide: () => void
  beginPointer: (id: number, x: number, y: number) => void
  movePointer: (id: number, x: number, y: number) => void
  endPointer: (id: number) => void
  wasGesture: () => boolean
  phi: () => number
  radius: () => number
  theta: () => number
}

const DEFAULT_PHI = 0.94
const DEFAULT_THETA = Math.PI
const MIN_PHI = 0.08
const BOARD_TOP = 0.02

export function createCameraRig(camera: THREE.PerspectiveCamera): CameraRig {
  const target = new THREE.Vector3(0, 0.35, 0)
  let theta = DEFAULT_THETA
  let phi = DEFAULT_PHI
  let radius = 14
  let thetaGoal = theta
  let phiGoal = phi
  let radiusGoal = radius
  let minRadius = 7
  let maxRadius = 22
  let fitRadius = 14
  let gesture = false
  const pointers = new Map<number, { x: number; y: number }>()
  let pinchStart = 0
  let radiusStart = radius
  let moved = 0

  const apply = () => {
    const maxPhi = maxPhiFor(radius)
    phi = THREE.MathUtils.clamp(phi, MIN_PHI, maxPhi)
    phiGoal = THREE.MathUtils.clamp(phiGoal, MIN_PHI, maxPhi)
    radius = THREE.MathUtils.clamp(radius, minRadius, maxRadius)
    const sinPhi = Math.sin(phi)
    camera.position.set(
      target.x + radius * sinPhi * Math.sin(theta),
      target.y + radius * Math.cos(phi),
      target.z + radius * sinPhi * Math.cos(theta),
    )
    if (camera.position.y < BOARD_TOP + 0.18) {
      camera.position.y = BOARD_TOP + 0.18
    }
    camera.lookAt(target)
    camera.updateMatrixWorld()
  }

  const fit = (width: number, height: number) => {
    const aspect = width / Math.max(height, 1)
    camera.aspect = aspect
    camera.fov = aspect < 0.8 ? 42 : 36
    camera.updateProjectionMatrix()
    const board = 10.4
    const vFov = THREE.MathUtils.degToRad(camera.fov)
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * aspect)
    const distV = board / 2 / Math.tan(vFov / 2)
    const distH = board / 2 / Math.tan(hFov / 2)
    const fitDist = Math.max(distV, distH) * 1.06
    const zoom = fitRadius > 0 ? radius / fitRadius : 1
    minRadius = fitDist * 0.42
    maxRadius = fitDist * 1.55
    fitRadius = fitDist
    radius = THREE.MathUtils.clamp(fitDist * zoom, minRadius, maxRadius)
    radiusGoal = radius
    apply()
  }

  apply()

  return {
    camera,
    update(dt: number) {
      const k = 1 - Math.exp(-dt * 10)
      const dTheta = thetaGoal - theta
      const dPhi = phiGoal - phi
      const dRadius = radiusGoal - radius
      if (Math.abs(dTheta) < 0.0004 && Math.abs(dPhi) < 0.0004 && Math.abs(dRadius) < 0.002) {
        theta = thetaGoal
        phi = phiGoal
        radius = radiusGoal
        apply()
        return false
      }
      theta += dTheta * k
      phi += dPhi * k
      radius += dRadius * k
      apply()
      return true
    },
    resize: fit,
    reset() {
      theta = thetaGoal = DEFAULT_THETA
      phi = phiGoal = DEFAULT_PHI
      radius = radiusGoal = fitRadius
      apply()
    },
    top() {
      const side = Math.cos(theta) >= 0 ? 0 : Math.PI
      theta = thetaGoal = side
      phi = phiGoal = MIN_PHI
      radius = radiusGoal = fitRadius
      apply()
    },
    blackSide() {
      theta = thetaGoal = 0
      phi = phiGoal = DEFAULT_PHI
      radius = radiusGoal = fitRadius
      apply()
    },
    beginPointer(id, x, y) {
      pointers.set(id, { x, y })
      if (pointers.size === 1) {
        moved = 0
        gesture = false
      }
      if (pointers.size === 2) {
        gesture = true
        const pts = [...pointers.values()]
        pinchStart = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y)
        radiusStart = radiusGoal
      }
    },
    movePointer(id, x, y) {
      const prev = pointers.get(id)
      if (!prev) return
      const dx = x - prev.x
      const dy = y - prev.y
      pointers.set(id, { x, y })
      moved += Math.hypot(dx, dy)
      if (moved > 8) gesture = true
      if (pointers.size >= 2) {
        gesture = true
        const pts = [...pointers.values()]
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y)
        if (pinchStart > 0) {
          radiusGoal = THREE.MathUtils.clamp(radiusStart * (pinchStart / Math.max(dist, 1)), minRadius, maxRadius)
          radius = radiusGoal
          apply()
        }
        return
      }
      if (!gesture) return
      thetaGoal -= dx * 0.0055
      phiGoal -= dy * 0.0055
      theta = thetaGoal
      phi = phiGoal
      apply()
    },
    endPointer(id) {
      pointers.delete(id)
      if (pointers.size < 2) pinchStart = 0
    },
    wasGesture() {
      return gesture
    },
    phi: () => phi,
    radius: () => radius,
    theta: () => theta,
  }
}

function maxPhiFor(radius: number): number {
  const minY = BOARD_TOP + 0.22
  const targetY = 0.35
  const cosPhi = THREE.MathUtils.clamp((minY - targetY) / Math.max(radius, 0.001), -0.2, 0.98)
  const phi = Math.acos(cosPhi)
  return Math.min(phi, 1.54)
}
