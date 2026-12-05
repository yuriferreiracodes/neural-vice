/**
 * Maps the game's animation vocabulary to clip names of a given rig. Adding a
 * character pack with different clip names only requires a new profile here.
 */
export type AnimationName = 'idle' | 'walk' | 'run' | 'sit' | 'wave' | 'point' | 'cheer'

export interface RigProfile {
  clips: Record<AnimationName, string>
  /** Ground speed (m/s) at timeScale 1 for locomotion clips, used to sync feet. */
  clipSpeed: Partial<Record<AnimationName, number>>
  headBone: string
  /** Morph target that opens the mouth, if the model has one. */
  mouthMorph?: string
}

/**
 * Characters built by tools/blender/rig_character.py (AI-generated mesh,
 * procedural skeleton and animations). Only locomotion clips exist; the rest
 * fall back to idle.
 */
export const NEURAL_RIG: RigProfile = {
  clips: {
    idle: 'idle',
    walk: 'walk',
    run: 'run',
    sit: 'idle',
    wave: 'idle',
    point: 'idle',
    cheer: 'idle',
  },
  clipSpeed: { walk: 1.4, run: 3.3 },
  headBone: 'Head',
}
