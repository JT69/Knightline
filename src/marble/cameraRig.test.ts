import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { createCameraRig } from './cameraRig.ts'

test('a short finger movement does not become a camera drag', () => {
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 80)
  const rig = createCameraRig(camera)
  rig.resize(390, 390)
  rig.beginPointer(1, 100, 100)
  rig.movePointer(1, 106, 104)
  rig.endPointer(1)
  assert.equal(rig.wasGesture(), false)
  assert.equal(rig.movedFar(), false)
})

test('a real drag rotates the camera and is not treated as a tap', () => {
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 80)
  const rig = createCameraRig(camera)
  rig.resize(390, 390)
  const before = camera.position.clone()
  rig.beginPointer(1, 120, 160)
  rig.movePointer(1, 180, 160)
  assert.equal(rig.wasGesture(), true)
  assert.notEqual(camera.position.x, before.x)
})

test('the camera stays above the board', () => {
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 80)
  const rig = createCameraRig(camera)
  rig.resize(390, 390)
  rig.beginPointer(1, 180, 80)
  rig.movePointer(1, 180, 520)
  rig.endPointer(1)
  assert.ok(camera.position.y >= 0.18)
})
