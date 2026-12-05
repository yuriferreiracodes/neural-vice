import { useEffect } from 'react'
import { useFrame } from '@react-three/fiber'
import { INTERACT_KEYS } from '../input/controls'
import { playerRuntime } from '../runtime'
import { talkTo } from '../session'
import { useGameStore } from '../../state/gameStore'
import { NPCS } from './registry'

/**
 * Finds the closest NPC within its interaction radius each frame and opens
 * dialogue on E.
 */
export function InteractionSystem() {
  useFrame(() => {
    const store = useGameStore.getState()
    let best: string | null = null
    let bestDist = Infinity
    if (store.phase === 'playing') {
      for (const npc of NPCS) {
        const dx = playerRuntime.position.x - npc.position[0]
        const dz = playerRuntime.position.z - npc.position[2]
        const dist = Math.hypot(dx, dz)
        if (dist <= npc.interactRadius && dist < bestDist) {
          best = npc.id
          bestDist = dist
        }
      }
    }
    if (best !== store.nearbyNpcId) store.setNearbyNpc(best)
  })

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || !INTERACT_KEYS.includes(e.code)) return
      const { phase, nearbyNpcId } = useGameStore.getState()
      if (phase === 'playing' && nearbyNpcId) talkTo(nearbyNpcId)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return null
}
