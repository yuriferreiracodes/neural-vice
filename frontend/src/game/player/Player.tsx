import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { useKeyboardControls } from '@react-three/drei'
import {
  CapsuleCollider,
  RigidBody,
  useBeforePhysicsStep,
  useRapier,
  type RapierCollider,
  type RapierRigidBody,
} from '@react-three/rapier'
import { MathUtils, type Group } from 'three'
import type { KinematicCharacterController } from '@dimforge/rapier3d-compat'
import { CAMERA, collisionGroups, PLAYER } from '../config'
import { Controls } from '../input/controls'
import { cameraRuntime, playerCommands, playerRuntime, type Locomotion } from '../runtime'
import { useGameStore } from '../../state/gameStore'
import { CharacterModel, type CharacterControls } from '../characters/CharacterModel'
import { BlobShadow } from '../characters/BlobShadow'
import { NEURAL_RIG } from '../characters/rig'

const CAPSULE_CENTER = PLAYER.halfHeight + PLAYER.radius
/** Walk and run share the step phase (left foot planted in front at t = 0). */
const PHASE_SYNC = ['walk', 'run'] as const

/** Next locomotion state from the smoothed ground speed, with hysteresis. */
function nextLocomotion(current: Locomotion, speed: number): Locomotion {
  const t = PLAYER.locomotion
  const moving = current === 'idle' ? speed > t.walkEnter : speed > t.walkExit
  if (!moving) return 'idle'
  const running = current === 'run' ? speed > t.runExit : speed > t.runEnter
  return running ? 'run' : 'walk'
}

/** Shortest signed difference between two angles. */
function angleDelta(from: number, to: number) {
  return MathUtils.euclideanModulo(to - from + Math.PI, Math.PI * 2) - Math.PI
}

/**
 * Player character: a kinematic capsule moved by Rapier's character
 * controller (slides along walls, steps over small ledges, snaps to the floor).
 * Input is relative to the camera yaw, GTA style; the model turns to face
 * its direction of travel.
 */
export function Player() {
  const body = useRef<RapierRigidBody>(null)
  const collider = useRef<RapierCollider>(null)
  const visual = useRef<Group>(null)
  const verticalSpeed = useRef(0)
  const smoothedSpeed = useRef(0)
  /** Normalized input direction (world space) from the last physics step; zero when no key is held. */
  const inputDir = useRef({ x: 0, z: 0 })
  const { world } = useRapier()
  const [, getKeys] = useKeyboardControls<Controls>()
  const animControls = useMemo<CharacterControls>(() => ({ timeScale: 1 }), [])
  const [locomotion, setLocomotion] = useState<Locomotion>('idle')

  // Created in an effect (not useMemo) so StrictMode's mount/unmount/mount cycle never reuses a freed controller.
  const controllerRef = useRef<KinematicCharacterController | null>(null)
  useEffect(() => {
    const c = world.createCharacterController(0.02)
    c.setUp({ x: 0, y: 1, z: 0 })
    c.setSlideEnabled(true)
    c.enableAutostep(0.3, 0.15, false)
    c.enableSnapToGround(0.3)
    c.setMaxSlopeClimbAngle(MathUtils.degToRad(50))
    c.setMinSlopeSlideAngle(MathUtils.degToRad(60))
    c.setApplyImpulsesToDynamicBodies(true)
    controllerRef.current = c
    return () => {
      controllerRef.current = null
      world.removeCharacterController(c)
    }
  }, [world])

  useEffect(() => {
    playerRuntime.body = body.current
    playerRuntime.facing = PLAYER.spawn.yaw
    playerRuntime.position.set(PLAYER.spawn.x, 0, PLAYER.spawn.z)
    cameraRuntime.yaw = PLAYER.spawn.yaw + Math.PI
    cameraRuntime.pitch = CAMERA.defaultPitch
    cameraRuntime.distance = CAMERA.distance
    return () => {
      playerRuntime.body = null
    }
  }, [])

  useBeforePhysicsStep((physicsWorld) => {
    const rb = body.current
    const col = collider.current
    const controller = controllerRef.current
    if (!rb || !col || !controller) return
    const dt = Math.min(physicsWorld.timestep, 1 / 20)

    const teleport = playerCommands.teleport
    if (teleport) {
      playerCommands.teleport = null
      const pos = { x: teleport.x, y: CAPSULE_CENTER + 0.02, z: teleport.z }
      rb.setTranslation(pos, true)
      rb.setNextKinematicTranslation(pos)
      playerRuntime.velocity.set(0, 0, 0)
      if (teleport.yaw !== undefined) {
        playerRuntime.facing = teleport.yaw
        cameraRuntime.yaw = teleport.yaw + Math.PI
      }
      return
    }

    // --- Input, relative to the camera ---
    const canMove = useGameStore.getState().phase === 'playing'
    const keys = canMove ? getKeys() : null
    const inputZ = keys ? Number(keys.forward) - Number(keys.backward) : 0
    const inputX = keys ? Number(keys.right) - Number(keys.left) : 0
    const yaw = cameraRuntime.yaw
    let dirX = -Math.sin(yaw) * inputZ + Math.cos(yaw) * inputX
    let dirZ = -Math.cos(yaw) * inputZ - Math.sin(yaw) * inputX
    const len = Math.hypot(dirX, dirZ)
    if (len > 0) {
      dirX /= len
      dirZ /= len
    }
    inputDir.current.x = dirX
    inputDir.current.z = dirZ
    const targetSpeed = len > 0 ? (keys?.run ? PLAYER.runSpeed : PLAYER.walkSpeed) : 0

    // --- Smoothed horizontal velocity ---
    const v = playerRuntime.velocity
    const currentSpeed = Math.hypot(v.x, v.z)
    const rate = targetSpeed >= currentSpeed ? PLAYER.acceleration : PLAYER.deceleration
    const k = 1 - Math.exp(-rate * dt)
    v.x += (dirX * targetSpeed - v.x) * k
    v.z += (dirZ * targetSpeed - v.z) * k

    // --- Gravity ---
    verticalSpeed.current = playerRuntime.grounded ? -1 : verticalSpeed.current - PLAYER.gravity * dt

    // --- Collide & slide ---
    controller.computeColliderMovement(col, { x: v.x * dt, y: verticalSpeed.current * dt, z: v.z * dt })
    const move = controller.computedMovement()
    playerRuntime.grounded = controller.computedGrounded()

    const p = rb.translation()
    const next = { x: p.x + move.x, y: p.y + move.y, z: p.z + move.z }
    // Safety net: never fall through the floor.
    if (next.y < CAPSULE_CENTER - 0.5) next.y = CAPSULE_CENTER + 0.02
    rb.setNextKinematicTranslation(next)

    // Real ground speed (after collisions) drives the animation, so pushing
    // against a wall does not play a running cycle.
    playerRuntime.speed = Math.hypot(move.x, move.z) / Math.max(dt, 1e-4)
    playerRuntime.position.set(next.x, next.y - CAPSULE_CENTER, next.z)
  })

  useFrame((_, dt) => {
    const g = visual.current
    if (!g) return

    // Facing: toward an interaction target, otherwise toward the input direction
    // (arcade style: the body answers the stick at once, not the smoothed velocity).
    const v = playerRuntime.velocity
    const input = inputDir.current
    let targetFacing: number | null = null
    if (playerRuntime.lookAtTarget) {
      const t = playerRuntime.lookAtTarget
      targetFacing = Math.atan2(t.x - playerRuntime.position.x, t.z - playerRuntime.position.z)
    } else if (input.x !== 0 || input.z !== 0) {
      targetFacing = Math.atan2(input.x, input.z)
    } else if (Math.hypot(v.x, v.z) > 0.15) {
      targetFacing = Math.atan2(v.x, v.z)
    }
    if (targetFacing !== null) {
      const d = angleDelta(playerRuntime.facing, targetFacing)
      const rate = Math.abs(d) > PLAYER.quickTurnAngle ? PLAYER.quickTurnRate : PLAYER.turnRate
      playerRuntime.facing += d * (1 - Math.exp(-rate * dt))
    }
    g.rotation.y = playerRuntime.facing

    // Locomotion state from the smoothed real speed.
    smoothedSpeed.current += (playerRuntime.speed - smoothedSpeed.current) * (1 - Math.exp(-16 * dt))
    const s = smoothedSpeed.current
    const next = nextLocomotion(playerRuntime.locomotion, s)
    if (next !== playerRuntime.locomotion) {
      playerRuntime.locomotion = next
      setLocomotion(next)
    }
    const clipSpeed = NEURAL_RIG.clipSpeed
    animControls.timeScale =
      next === 'walk'
        ? MathUtils.clamp(s / clipSpeed.walk!, ...PLAYER.walkTimeScale)
        : next === 'run'
          ? MathUtils.clamp(s / clipSpeed.run!, ...PLAYER.runTimeScale)
          : 1

    // Hide the model when the camera is squeezed into it.
    g.visible = cameraRuntime.distance > 0.5
  })

  return (
    <RigidBody
      ref={body}
      type="kinematicPosition"
      colliders={false}
      position={[PLAYER.spawn.x, CAPSULE_CENTER + 0.02, PLAYER.spawn.z]}
      enabledRotations={[false, false, false]}
      collisionGroups={collisionGroups.player}
    >
      <CapsuleCollider ref={collider} args={[PLAYER.halfHeight, PLAYER.radius]} collisionGroups={collisionGroups.player} />
      <group ref={visual} position-y={-CAPSULE_CENTER}>
        <CharacterModel
          url={PLAYER.modelUrl}
          rig={NEURAL_RIG}
          animation={locomotion}
          controls={animControls}
          fadeSeconds={PLAYER.animationFade}
          phaseSync={PHASE_SYNC}
          selfLight={0.12}
        />
        <BlobShadow radius={0.42} />
      </group>
    </RigidBody>
  )
}
