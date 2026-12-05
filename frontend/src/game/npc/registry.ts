/**
 * NPC placement and presentation. Who they are and how they answer lives in the
 * backend under the same id (backend/app/data/npcs.json).
 */
import type { AnimationName } from '../characters/rig'
import { INTERACTION } from '../config'

export interface NpcDefinition {
  id: string
  /** Shown in the prompt before the backend responds. */
  name: string
  /** How hints call them ("Talk to Daisy"); defaults to the last word of the name. */
  shortName?: string
  modelUrl: string
  /** Square head-and-shoulders picture for dialogue (rendered by tools/blender/rig_character.py). */
  portraitUrl: string
  /** Feet position in world space. */
  position: [number, number, number]
  /** Facing angle around Y (0 faces +Z). */
  yaw: number
  animation: AnimationName
  interactRadius: number
  /** Standing NPCs block the player; seated ones rely on their furniture's collider. */
  solid: boolean
  /** Height of the interaction cue above the feet. */
  markerHeight: number
}

export const NPCS: NpcDefinition[] = [
  {
    id: 'hale',
    name: 'Det. Marcus Hale',
    modelUrl: '/assets/models/characters/detective.glb',
    portraitUrl: '/assets/portraits/detective.png',
    // By the pink pillar, arms crossed, watching the entrance.
    position: [-2.95, 0, 2.0],
    yaw: 1.14,
    animation: 'idle',
    interactRadius: INTERACTION.defaultRadius,
    solid: true,
    markerHeight: 2.1,
  },
  {
    id: 'daisy',
    name: 'Daisy Moreno',
    shortName: 'Daisy',
    modelUrl: '/assets/models/characters/daisy.glb',
    portraitUrl: '/assets/portraits/daisy.png',
    // By the aqua pillar, mirroring the detective across the room and facing him.
    position: [2.95, 0, 2.0],
    yaw: -1.14,
    animation: 'idle',
    interactRadius: INTERACTION.defaultRadius,
    solid: true,
    markerHeight: 1.95,
  },
]

export function npcById(id: string) {
  return NPCS.find((n) => n.id === id)
}
