import { create } from 'zustand'

/**
 * title    -> start screen, nothing moves
 * playing  -> free roam
 * paused   -> pointer lock lost while playing (Esc)
 * dialogue -> talking to an NPC, movement frozen, cursor free
 */
export type GamePhase = 'title' | 'playing' | 'paused' | 'dialogue'

interface GameState {
  phase: GamePhase
  /** NPC currently in interaction range, if any. */
  nearbyNpcId: string | null
  pointerLocked: boolean
  setPhase: (phase: GamePhase) => void
  setNearbyNpc: (id: string | null) => void
  setPointerLocked: (locked: boolean) => void
}

export const useGameStore = create<GameState>((set) => ({
  phase: 'title',
  nearbyNpcId: null,
  pointerLocked: false,
  setPhase: (phase) => set({ phase }),
  setNearbyNpc: (nearbyNpcId) => set({ nearbyNpcId }),
  setPointerLocked: (pointerLocked) => set({ pointerLocked }),
}))
