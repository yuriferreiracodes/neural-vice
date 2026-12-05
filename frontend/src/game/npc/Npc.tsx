import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { CapsuleCollider, RigidBody } from '@react-three/rapier'
import { Vector3, type Group } from 'three'
import { collisionGroups, FRAME, PLAYER } from '../config'
import { CharacterModel, type CharacterHandle } from '../characters/CharacterModel'
import { BlobShadow } from '../characters/BlobShadow'
import { useHeadLook } from '../characters/useHeadLook'
import { playerRuntime } from '../runtime'
import { lastMessage, useDialogueStore } from '../../dialogue/dialogueStore'
import { InteractCue } from './InteractCue'
import type { NpcDefinition } from './registry'

const _playerHead = new Vector3()

export function Npc({ def }: { def: NpcDefinition }) {
  const root = useRef<Group>(null)
  const handle = useRef<CharacterHandle | null>(null)
  const mouth = useRef(0)

  // Look at the player when close, or while talking to them.
  useHeadLook(handle, root, {
    getTarget: () => {
      const dx = playerRuntime.position.x - def.position[0]
      const dz = playerRuntime.position.z - def.position[2]
      const talking = useDialogueStore.getState().npcId === def.id
      if (!talking && dx * dx + dz * dz > (def.interactRadius + 1.5) ** 2) return null
      return _playerHead.copy(playerRuntime.position).setY(playerRuntime.position.y + 1.55)
    },
  })

  // Lip flap while this NPC's line is being typed out.
  useFrame((state, dt) => {
    const face = handle.current?.faceMesh
    const rig = handle.current?.rig
    if (!face || !rig?.mouthMorph || !face.morphTargetDictionary || !face.morphTargetInfluences) return
    const d = useDialogueStore.getState()
    const speaking = d.npcId === def.id && d.typing && lastMessage(d)?.speaker === 'npc'
    const want = speaking ? 0.35 + 0.35 * Math.sin(state.clock.elapsedTime * 22) : 0
    mouth.current += (want - mouth.current) * (1 - Math.exp(-25 * dt))
    face.morphTargetInfluences[face.morphTargetDictionary[rig.mouthMorph]] = Math.max(0, mouth.current)
  }, FRAME.afterAnimation)

  const [x, y, z] = def.position
  return (
    <group>
      {def.solid && (
        <RigidBody type="fixed" colliders={false} position={[x, y, z]}>
          <CapsuleCollider
            args={[PLAYER.halfHeight, PLAYER.radius]}
            position={[0, PLAYER.halfHeight + PLAYER.radius, 0]}
            collisionGroups={collisionGroups.npc}
          />
        </RigidBody>
      )}
      <group ref={root} position={[x, y, z]} rotation-y={def.yaw}>
        <CharacterModel url={def.modelUrl} animation={def.animation} randomPhase onReady={(h) => (handle.current = h)} />
        {def.solid && <BlobShadow radius={0.42} />}
      </group>
      <InteractCue npc={def} />
    </group>
  )
}
