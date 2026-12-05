import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { useRapier } from '@react-three/rapier'
import { MathUtils, PerspectiveCamera, Vector3 } from 'three'
import { CAMERA, collisionGroups, FRAME } from '../config'
import { cameraRuntime, playerRuntime } from '../runtime'
import { pointerLock } from '../input/pointerLock'
import { useGameStore } from '../../state/gameStore'

const _pivot = new Vector3()
const _dir = new Vector3()
const _right = new Vector3()
const _up = new Vector3()
const _origin = new Vector3()
const WORLD_UP = new Vector3(0, 1, 0)

function angleDelta(from: number, to: number) {
  return MathUtils.euclideanModulo(to - from + Math.PI, Math.PI * 2) - Math.PI
}

/**
 * GTA-style third-person orbit camera.
 * - Mouse (pointer lock, or drag as a fallback) orbits around the player.
 * - A bundle of rays approximates a sphere cast so walls never get between
 *   the camera and the player; it snaps in instantly and eases back out.
 * - After a short time without mouse input it swings back behind a moving player.
 */
export function ThirdPersonCamera() {
  const camera = useThree((s) => s.camera) as PerspectiveCamera
  const gl = useThree((s) => s.gl)
  const { world, rapier } = useRapier()
  const smoothedPivot = useRef<Vector3 | null>(null)
  const dragging = useRef(false)
  /** 0 = walking/idle, 1 = running; eased so the zoom-out breathes. */
  const runBlend = useRef(0)

  useEffect(() => {
    camera.fov = CAMERA.fov
    camera.near = 0.05
    camera.far = 60
    camera.updateProjectionMatrix()
  }, [camera])

  // Mouse look: pointer-locked movement, or click-and-drag when lock is unavailable.
  useEffect(() => {
    const canvas = gl.domElement
    const onDown = (e: MouseEvent) => {
      if (e.button === 0 || e.button === 2) dragging.current = true
      // Re-capture the mouse if it was released (e.g. after closing a dialogue with Esc).
      if (useGameStore.getState().phase === 'playing' && !pointerLock.isLocked()) void pointerLock.request()
    }
    const onUp = () => {
      dragging.current = false
    }
    // Browsers emit a bogus jump in movementX/Y right after pointer lock engages
    // (and occasional spikes on some platforms); ignore those so the view never snaps.
    let lockChangedAt = 0
    const onLockChange = () => {
      lockChangedAt = performance.now()
    }
    const onMove = (e: MouseEvent) => {
      if (useGameStore.getState().phase !== 'playing') return
      if (!pointerLock.isLocked() && !dragging.current) return
      if (performance.now() - lockChangedAt < 120) return
      if (Math.abs(e.movementX) > CAMERA.maxMouseDelta || Math.abs(e.movementY) > CAMERA.maxMouseDelta) return
      cameraRuntime.yaw -= e.movementX * CAMERA.mouseSensitivity
      cameraRuntime.pitch = MathUtils.clamp(
        cameraRuntime.pitch + e.movementY * CAMERA.mouseSensitivity,
        CAMERA.pitchMin,
        CAMERA.pitchMax,
      )
      cameraRuntime.lastManualInput = performance.now()
    }
    const onContext = (e: Event) => e.preventDefault()
    document.addEventListener('pointerlockchange', onLockChange)
    canvas.addEventListener('mousedown', onDown)
    canvas.addEventListener('contextmenu', onContext)
    window.addEventListener('mouseup', onUp)
    window.addEventListener('mousemove', onMove)
    return () => {
      document.removeEventListener('pointerlockchange', onLockChange)
      canvas.removeEventListener('mousedown', onDown)
      canvas.removeEventListener('contextmenu', onContext)
      window.removeEventListener('mouseup', onUp)
      window.removeEventListener('mousemove', onMove)
    }
  }, [gl])

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1)
    const phase = useGameStore.getState().phase

    // While talking, frame the conversation from behind the player.
    if (phase === 'dialogue') {
      const want = playerRuntime.facing + Math.PI + 0.35
      cameraRuntime.yaw += angleDelta(cameraRuntime.yaw, want) * (1 - Math.exp(-3 * dt))
      cameraRuntime.pitch += (0.12 - cameraRuntime.pitch) * (1 - Math.exp(-3 * dt))
    } else if (phase === 'playing') {
      // Auto-recenter behind a player who is moving roughly away from the camera.
      // Strafing or walking toward the camera never swings it (that would make the
      // camera-relative input walk in circles).
      const idleFor = (performance.now() - cameraRuntime.lastManualInput) / 1000
      if (idleFor > CAMERA.autoRecenterDelay && playerRuntime.speed > 0.5) {
        const behind = playerRuntime.facing + Math.PI
        const d = angleDelta(cameraRuntime.yaw, behind)
        if (Math.abs(d) < CAMERA.autoRecenterMaxAngle) cameraRuntime.yaw += d * (1 - Math.exp(-CAMERA.autoRecenterRate * dt))
      }
    }

    // Pivot follows the player with light smoothing (absorbs physics step jitter).
    const target = _pivot.copy(playerRuntime.position).addScaledVector(WORLD_UP, CAMERA.pivotHeight)
    if (!smoothedPivot.current) smoothedPivot.current = target.clone()
    const pivot = smoothedPivot.current
    pivot.lerp(target, 1 - Math.exp(-CAMERA.followSmoothing * dt))

    // Running: pull back and widen the lens slightly.
    const running = phase === 'playing' && playerRuntime.locomotion === 'run' ? 1 : 0
    runBlend.current += (running - runBlend.current) * (1 - Math.exp(-(running ? 2.5 : 1.5) * dt))
    const wantDistance = CAMERA.distance + CAMERA.runExtraDistance * runBlend.current
    const fov = CAMERA.fov + CAMERA.runFovBoost * runBlend.current
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov
      camera.updateProjectionMatrix()
    }

    // Desired direction from pivot to camera.
    const { yaw, pitch } = cameraRuntime
    _dir.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).normalize()

    // Collision: shortest hit among a centre ray and four offset rays.
    _right.crossVectors(WORLD_UP, _dir).normalize()
    _up.crossVectors(_dir, _right).normalize()
    let allowed: number = wantDistance
    const offsets = [
      [0, 0],
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]
    for (const [ox, oy] of offsets) {
      _origin
        .copy(pivot)
        .addScaledVector(_right, ox * CAMERA.probeRadius)
        .addScaledVector(_up, oy * CAMERA.probeRadius)
      const ray = new rapier.Ray(_origin, _dir)
      const hit = world.castRay(ray, wantDistance + CAMERA.collisionMargin, true, undefined, collisionGroups.cameraProbe)
      if (hit) allowed = Math.min(allowed, hit.timeOfImpact - CAMERA.collisionMargin)
    }
    allowed = Math.max(allowed, CAMERA.minDistance * 0.5)

    // Snap in immediately, ease back out.
    if (allowed < cameraRuntime.distance) cameraRuntime.distance = allowed
    else cameraRuntime.distance += (allowed - cameraRuntime.distance) * (1 - Math.exp(-CAMERA.recoverRate * dt))

    camera.position.copy(pivot).addScaledVector(_dir, cameraRuntime.distance)
    camera.lookAt(pivot.x, pivot.y + CAMERA.lookAboveHeight, pivot.z)
  }, FRAME.camera)

  return null
}
