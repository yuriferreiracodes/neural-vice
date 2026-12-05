/**
 * Mutable per-frame state shared between systems (player, camera, NPCs).
 * Kept outside React state on purpose: it changes every frame and must never
 * trigger re-renders.
 */
import { Vector3 } from 'three'
import type { RapierRigidBody } from '@react-three/rapier'

export type Locomotion = 'idle' | 'walk' | 'run'

export const playerRuntime = {
  body: null as RapierRigidBody | null,
  /** Feet position (bottom of the capsule). */
  position: new Vector3(),
  /** Model facing angle around Y; 0 faces +Z. */
  facing: 0,
  /** Horizontal velocity in m/s. */
  velocity: new Vector3(),
  speed: 0,
  grounded: true,
  locomotion: 'idle' as Locomotion,
  /** When set, the player turns to face this point (e.g. while talking). */
  lookAtTarget: null as Vector3 | null,
}

export const cameraRuntime = {
  yaw: 0,
  pitch: 0,
  distance: 0,
  /** Timestamp (performance.now) of the last manual camera input. */
  lastManualInput: 0,
}

/** Requests from UI/debug tools that the player system consumes next physics step. */
export const playerCommands = {
  teleport: null as { x: number; z: number; yaw?: number } | null,
}
