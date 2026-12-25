import * as THREE from 'three'
import type { BoardOrientation } from '../types'
import { tapSurvivesMovement } from '../lib/boardView'

export type FitInset = { top: number; right: number; bottom: number; left: number }

export interface CameraRig {
  camera: THREE.PerspectiveCamera
  update: (dt: number) => boolean
  resize: (width: number, height: number) => void
  setFitInset: (inset: FitInset | null, frameBottom?: number) => void
  reset: () => void
  top: () => void
  setSide: (side: BoardOrientation) => void
  beginPointer: (id: number, x: number, y: number) => void
  movePointer: (id: number, x: number, y: number) => void
  endPointer: (id: number) => void
  wasGesture: () => boolean
  movedFar: () => boolean
}

const DEFAULT_PHI = 0.7
const MIN_PHI = 0.08
const BOARD_TOP = 0.02
const TAP_SLOP = 14
const FRAME_HALF = 4.42
const FIT_MARGIN = 0.99
const NEAR_HALF = 4
const NEAR_SPAN = 1.9
const PIECE_TOP = 1.55
const FRAME_BOTTOM = -0.28
/** Crystal's glass foot sits below the wooden frame. Laptop fit has to keep it on screen. */
export const CRYSTAL_FRAME_BOTTOM = -1.24

export function createCameraRig(camera: THREE.PerspectiveCamera): CameraRig {
  const target = new THREE.Vector3(0, 0.28, -1.15)
  let side: BoardOrientation = 'white'
  let theta = Math.PI
  let phi = DEFAULT_PHI
  let radius = 14
  let thetaGoal = theta
  let phiGoal = phi
  let radiusGoal = radius
  let minRadius = 7
  let maxRadius = 22
  let fitRadius = 14
  let fitInset: FitInset | null = null
  let frameBottom = FRAME_BOTTOM
  let viewWidth = 1
  let viewHeight = 1
  let gesture = false
  let moved = 0
  const pointers = new Map<number, { x: number; y: number }>()
  let pinchStart = 0
  let radiusStart = radius

  const sideTheta = () => (side === 'white' ? Math.PI : 0)
  const aimAtSide = () => {
    target.z = side === 'white' ? -1.15 : 1.15
  }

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
    if (camera.position.y < BOARD_TOP + 0.18) camera.position.y = BOARD_TOP + 0.18
    camera.lookAt(target)
    camera.updateMatrixWorld()
  }

  const fitCorners = (): Array<[number, number, number]> => {
    const nearZ = side === 'white' ? -4 : 4
    const farZ = side === 'white' ? 4 : -4
    // Phone fit keeps the original frame bottom. The laptop stage can pass a lower one.
    const bottom = fitInset ? frameBottom : FRAME_BOTTOM
    return [
      [-FRAME_HALF, bottom, -FRAME_HALF],
      [FRAME_HALF, bottom, -FRAME_HALF],
      [-FRAME_HALF, bottom, FRAME_HALF],
      [FRAME_HALF, bottom, FRAME_HALF],
      [-FRAME_HALF, 0.12, -FRAME_HALF],
      [FRAME_HALF, 0.12, -FRAME_HALF],
      [-FRAME_HALF, 0.12, FRAME_HALF],
      [FRAME_HALF, 0.12, FRAME_HALF],
      [-3.5, PIECE_TOP, nearZ],
      [3.5, PIECE_TOP, nearZ],
      [-3.5, PIECE_TOP, farZ],
      [3.5, PIECE_TOP, farZ],
    ]
  }

  const frameFits = () => {
    const nearZ = side === 'white' ? -4 : 4
    const left = new THREE.Vector3(-NEAR_HALF, 0.02, nearZ).project(camera)
    const right = new THREE.Vector3(NEAR_HALF, 0.02, nearZ).project(camera)
    const nearSpan = Math.abs(right.x - left.x)
    const frameVisible = fitCorners().every(([x, y, z]) => {
      const projected = new THREE.Vector3(x, y, z).project(camera)
      if (projected.z >= 1) return false
      if (!fitInset) {
        return Math.abs(projected.x) <= FIT_MARGIN && Math.abs(projected.y) <= FIT_MARGIN
      }
      const xMin = -1 + (2 * fitInset.left) / Math.max(viewWidth, 1)
      const xMax = 1 - (2 * fitInset.right) / Math.max(viewWidth, 1)
      const yMax = 1 - (2 * fitInset.top) / Math.max(viewHeight, 1)
      const yMin = -1 + (2 * fitInset.bottom) / Math.max(viewHeight, 1)
      return projected.x >= xMin && projected.x <= xMax && projected.y >= yMin && projected.y <= yMax
    })
    return frameVisible && nearSpan <= NEAR_SPAN
  }

  const projectedSpan = () => {
    let minY = viewHeight
    let maxY = 0
    for (const [x, y, z] of fitCorners()) {
      const projected = new THREE.Vector3(x, y, z).project(camera)
      const py = ((1 - projected.y) / 2) * viewHeight
      minY = Math.min(minY, py)
      maxY = Math.max(maxY, py)
    }
    return { minY, maxY }
  }

  const searchFit = () => {
    minRadius = 4
    maxRadius = 40
    let low = 4
    let high = 36
    for (let step = 0; step < 18; step += 1) {
      const mid = (low + high) / 2
      radius = mid
      radiusGoal = mid
      apply()
      if (frameFits()) high = mid
      else low = mid
    }
    return high
  }

  const fit = (width: number, height: number) => {
    viewWidth = width
    viewHeight = height
    const aspect = width / Math.max(height, 1)
    camera.aspect = aspect
    camera.fov = 34
    camera.updateProjectionMatrix()
    const zoom = fitRadius > 0 ? radius / fitRadius : 1
    aimAtSide()
    target.y = 0.28
    // Search past the previous zoom limits so the frame can fill the slot.
    let fitDist = searchFit()
    if (fitInset && viewHeight > 2) {
      for (let pass = 0; pass < 5; pass += 1) {
        radius = fitDist
        radiusGoal = fitDist
        apply()
        const span = projectedSpan()
        const topGap = span.minY - fitInset.top
        const bottomGap = viewHeight - fitInset.bottom - span.maxY
        const shiftPx = (bottomGap - topGap) / 2
        if (Math.abs(shiftPx) < 3) break
        const before = (span.minY + span.maxY) / 2
        target.y += 0.08
        apply()
        const moved = projectedSpan()
        const after = (moved.minY + moved.maxY) / 2
        target.y -= 0.08
        const pxPerUnit = (after - before) / 0.08
        if (Math.abs(pxPerUnit) < 1) break
        target.y += shiftPx / pxPerUnit
        fitDist = searchFit()
      }
    }
    minRadius = fitDist * 0.46
    maxRadius = fitDist * 1.45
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
    setFitInset(inset, bottom = FRAME_BOTTOM) {
      fitInset = inset
      frameBottom = inset ? bottom : FRAME_BOTTOM
      fit(viewWidth, viewHeight)
    },
    reset() {
      aimAtSide()
      if (fitInset && viewWidth > 2) fit(viewWidth, viewHeight)
      theta = thetaGoal = sideTheta()
      phi = phiGoal = DEFAULT_PHI
      radius = radiusGoal = fitRadius
      apply()
    },
    top() {
      aimAtSide()
      if (fitInset && viewWidth > 2) fit(viewWidth, viewHeight)
      theta = thetaGoal = sideTheta()
      phi = phiGoal = MIN_PHI
      radius = radiusGoal = fitRadius
      apply()
    },
    setSide(next) {
      if (side === next) return
      side = next
      aimAtSide()
      theta = thetaGoal = sideTheta()
      phi = phiGoal = DEFAULT_PHI
      if (fitInset && viewWidth > 2) {
        fit(viewWidth, viewHeight)
        return
      }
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
      if (!tapSurvivesMovement(moved, TAP_SLOP)) gesture = true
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
    movedFar() {
      return !tapSurvivesMovement(moved, TAP_SLOP)
    },
  }
}

function maxPhiFor(radius: number): number {
  const minY = BOARD_TOP + 0.22
  const targetY = 0.28
  const cosPhi = THREE.MathUtils.clamp((minY - targetY) / Math.max(radius, 0.001), -0.2, 0.98)
  const phi = Math.acos(cosPhi)
  return Math.min(phi, 1.54)
}
