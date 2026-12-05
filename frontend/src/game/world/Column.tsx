import { useMemo } from 'react'
import { CuboidCollider, RigidBody } from '@react-three/rapier'
import { decoPanel, stucco, tiled } from './textures'
import { glossy, lambert, neon } from './materials'
import { PALETTE } from './palette'
import { ROOM } from './layout'

/** Art-deco column: cream stucco shaft, teal lacquered base, stepped capital, neon accents. */
export function Column({ position, accent = PALETTE.aqua, size = 0.5 }: { position: [number, number, number]; accent?: string; size?: number }) {
  const shaft = useMemo(() => lambert(`columnStucco:${size}`, { map: tiled(stucco(PALETTE.cream), size * 2, ROOM.height) }), [size])
  const base = useMemo(() => glossy(`columnBase:${size}`, { map: tiled(decoPanel(PALETTE.teal), size * 2, 1), shininess: 70 }), [size])
  const trim = lambert('columnTrim', { color: PALETTE.pink })
  const glow = neon(accent, 1.6)
  const h = ROOM.height
  return (
    <group position={position}>
      <mesh position-y={h / 2} material={shaft}>
        <boxGeometry args={[size, h, size]} />
      </mesh>
      <mesh position-y={0.55} material={base}>
        <boxGeometry args={[size + 0.08, 1.1, size + 0.08]} />
      </mesh>
      <mesh position-y={1.13} material={trim}>
        <boxGeometry args={[size + 0.12, 0.06, size + 0.12]} />
      </mesh>
      {/* stepped capital */}
      {[0, 1, 2].map((i) => (
        <mesh key={i} position-y={h - 0.36 + i * 0.1} material={i === 1 ? trim : lambert('creamTrim', { color: PALETTE.cream })}>
          <boxGeometry args={[size + 0.08 + i * 0.07, 0.1, size + 0.08 + i * 0.07]} />
        </mesh>
      ))}
      {[0, Math.PI / 2, Math.PI, -Math.PI / 2].map((r) => (
        <group key={r} rotation-y={r}>
          {[-0.1, 0.1].map((dx) => (
            <mesh key={dx} position={[dx, 2.35, size / 2 + 0.012]} material={glow}>
              <boxGeometry args={[0.025, 2.2, 0.02]} />
            </mesh>
          ))}
        </group>
      ))}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[size / 2 + 0.04, h / 2, size / 2 + 0.04]} position-y={h / 2} />
      </RigidBody>
    </group>
  )
}
