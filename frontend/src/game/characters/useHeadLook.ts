import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { MathUtils, Quaternion, Vector3, type Object3D } from 'three'
import { FRAME } from '../config'
import type { CharacterHandle } from './CharacterModel'

const _headPos = new Vector3()
const _parentQ = new Quaternion()
const _parentQInv = new Quaternion()
const _delta = new Quaternion()
const _yawQ = new Quaternion()
const _pitchQ = new Quaternion()
const _right = new Vector3()
const UP = new Vector3(0, 1, 0)

interface Options {
  /** Where to look, in world space; null returns the head to the animated pose. */
  getTarget: () => Vector3 | null
  maxYaw?: number
  maxPitch?: number
  rate?: number
}

/**
 * Turns the head bone toward a world-space target, layered on top of the
 * animation clip (runs after the mixer each frame).
 */
export function useHeadLook(handle: React.RefObject<CharacterHandle | null>, body: React.RefObject<Object3D | null>, options: Options) {
  const state = useRef({ yaw: 0, pitch: 0 })
  // three.js only rewrites a bone when its animated value changes, so a bone with a
  // constant track keeps whatever we wrote last frame. Remember the animated pose and
  // what we wrote, and start from the animated pose every frame (otherwise the turn
  // accumulates and the head spins).
  const animated = useRef(new Quaternion())
  const written = useRef(new Quaternion())
  const hasWritten = useRef(false)
  const { maxYaw = 1.0, maxPitch = 0.45, rate = 6 } = options

  useFrame((_, dt) => {
    const h = handle.current
    const b = body.current
    if (!h?.headBone || !b) return
    const head = h.headBone
    if (hasWritten.current && head.quaternion.equals(written.current)) head.quaternion.copy(animated.current)
    else animated.current.copy(head.quaternion)
    hasWritten.current = false
    const target = options.getTarget()

    let wantYaw = 0
    let wantPitch = 0
    if (target) {
      head.getWorldPosition(_headPos)
      const dx = target.x - _headPos.x
      const dz = target.z - _headPos.z
      const yaw = MathUtils.euclideanModulo(Math.atan2(dx, dz) - worldYaw(b) + Math.PI, Math.PI * 2) - Math.PI
      if (Math.abs(yaw) < maxYaw * 1.6) {
        wantYaw = MathUtils.clamp(yaw, -maxYaw, maxYaw)
        const flat = Math.hypot(dx, dz)
        wantPitch = MathUtils.clamp(Math.atan2(target.y - _headPos.y, flat), -maxPitch, maxPitch)
      }
    }
    const k = 1 - Math.exp(-rate * dt)
    state.current.yaw += (wantYaw - state.current.yaw) * k
    state.current.pitch += (wantPitch - state.current.pitch) * k
    if (Math.abs(state.current.yaw) < 1e-4 && Math.abs(state.current.pitch) < 1e-4) return

    // World-space rotation: yaw about world up, pitch about the body's right axis.
    const bodyYaw = worldYaw(b) + state.current.yaw
    _right.set(Math.cos(bodyYaw), 0, -Math.sin(bodyYaw))
    _yawQ.setFromAxisAngle(UP, state.current.yaw)
    _pitchQ.setFromAxisAngle(_right, -state.current.pitch)
    _delta.multiplyQuaternions(_pitchQ, _yawQ)

    // newLocal = parentWorld^-1 * delta * parentWorld * local
    head.parent!.updateWorldMatrix(true, false)
    head.parent!.getWorldQuaternion(_parentQ)
    _parentQInv.copy(_parentQ).invert()
    head.quaternion.premultiply(_parentQ).premultiply(_delta).premultiply(_parentQInv)
    written.current.copy(head.quaternion)
    hasWritten.current = true
  }, FRAME.afterAnimation)
}

const _q = new Quaternion()
const _fwd = new Vector3()
function worldYaw(obj: Object3D) {
  obj.getWorldQuaternion(_q)
  _fwd.set(0, 0, 1).applyQuaternion(_q)
  return Math.atan2(_fwd.x, _fwd.z)
}
