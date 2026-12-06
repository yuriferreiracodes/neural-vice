import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import { INTERACTION } from '../config'
import { playerRuntime } from '../runtime'
import { useGameStore } from '../../state/gameStore'
import type { NpcDefinition } from './registry'
import { useT } from '../../i18n'

type CueState = 'hidden' | 'aware' | 'ready'

/**
 * Floating cue above an NPC, in two steps so it informs without cluttering:
 *  - aware: within a few metres, a small speech bubble says "this person can be talked to";
 *  - ready: in talk range, it grows and shows the key to press ([E] Talk).
 * It sits on the character (no need to scan the HUD), animates between states so the
 * change is noticed, and disappears while a conversation is open.
 * State changes are written straight to the DOM, so walking around never re-renders React.
 */
export function InteractCue({ npc }: { npc: NpcDefinition }) {
  const t = useT()
  const el = useRef<HTMLDivElement>(null)
  const current = useRef<CueState>('hidden')

  useFrame(() => {
    const { phase, nearbyNpcId } = useGameStore.getState()
    let next: CueState = 'hidden'
    if (phase === 'playing') {
      if (nearbyNpcId === npc.id) next = 'ready'
      else {
        const dx = playerRuntime.position.x - npc.position[0]
        const dz = playerRuntime.position.z - npc.position[2]
        if (dx * dx + dz * dz <= INTERACTION.awareRadius ** 2) next = 'aware'
      }
    }
    if (next !== current.current && el.current) {
      current.current = next
      el.current.dataset.state = next
    }
  })

  const [x, y, z] = npc.position
  return (
    <Html position={[x, y + npc.markerHeight, z]} center zIndexRange={[5, 0]} pointerEvents="none">
      <div ref={el} className="interact-cue" data-state="hidden" data-testid={`cue-${npc.id}`} aria-hidden="true">
        <div className="cue-bubble">
          <span />
          <span />
          <span />
        </div>
        <div className="cue-action">
          <kbd>E</kbd>
          <span className="cue-label">{t.cue.talk}</span>
        </div>
      </div>
    </Html>
  )
}
