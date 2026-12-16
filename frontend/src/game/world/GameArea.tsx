import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { CuboidCollider, RigidBody } from '@react-three/rapier'
import { Color, type MeshBasicMaterial, type PointLight } from 'three'
import { decoPanel, feltTexture, neonPalm, tiled } from './textures'
import { glossy, lambert, neon } from './materials'
import { PALETTE } from './palette'
import { Booth } from './Booth'
import { BistroSet } from './BistroSet'
import { PottedPalm } from './Palm'
import { BACK_DOOR, POOL, ROOM } from './layout'
import { Pendant } from './Decor'
import { Column } from './Column'
import { DoubleDoor } from './DoubleDoor'
import { Corona } from './Corona'

function PoolTable({ position, rotationY = 0 }: { position: [number, number, number]; rotationY?: number }) {
  const L = 2.5
  const W = 1.4
  const H = 0.82
  const wood = glossy('poolBody', { map: tiled(decoPanel('#e86aa6'), 3, 1), shininess: 80 })
  const felt = useMemo(() => lambert('felt', { map: tiled(feltTexture(), 4, 2) }), [])
  const black = lambert('pocket', { color: '#050505' })
  const ballColors = ['#ffd23f', '#1d4ed8', '#e11d48', '#7c3aed', '#f97316', '#16a34a', '#7f1d1d', '#111111', '#ffd23f', '#1d4ed8']
  const rack: [number, number][] = []
  for (let row = 0; row < 4; row++) for (let i = 0; i <= row; i++) rack.push([0.55 + row * 0.055, (i - row / 2) * 0.062])
  return (
    <group position={position} rotation-y={rotationY}>
      {[
        [-L / 2 + 0.15, -W / 2 + 0.15],
        [L / 2 - 0.15, -W / 2 + 0.15],
        [-L / 2 + 0.15, W / 2 - 0.15],
        [L / 2 - 0.15, W / 2 - 0.15],
      ].map(([x, z]) => (
        <mesh key={`${x}${z}`} position={[x, 0.3, z]} material={wood}>
          <boxGeometry args={[0.16, 0.6, 0.16]} />
        </mesh>
      ))}
      <mesh position-y={0.62} material={wood}>
        <boxGeometry args={[L - 0.1, 0.22, W - 0.1]} />
      </mesh>
      <mesh position-y={H - 0.04} material={felt}>
        <boxGeometry args={[L - 0.2, 0.06, W - 0.2]} />
      </mesh>
      {/* rails */}
      <mesh position={[0, H, -W / 2 + 0.05]} material={wood}>
        <boxGeometry args={[L, 0.1, 0.1]} />
      </mesh>
      <mesh position={[0, H, W / 2 - 0.05]} material={wood}>
        <boxGeometry args={[L, 0.1, 0.1]} />
      </mesh>
      <mesh position={[-L / 2 + 0.05, H, 0]} material={wood}>
        <boxGeometry args={[0.1, 0.1, W]} />
      </mesh>
      <mesh position={[L / 2 - 0.05, H, 0]} material={wood}>
        <boxGeometry args={[0.1, 0.1, W]} />
      </mesh>
      {[-1, 0, 1].flatMap((ix) =>
        [-1, 1].map((iz) => (
          <mesh key={`${ix}${iz}`} position={[ix * (L / 2 - 0.12), H - 0.005, iz * (W / 2 - 0.12)]} material={black}>
            <cylinderGeometry args={[0.055, 0.055, 0.02, 8]} />
          </mesh>
        )),
      )}
      {rack.map(([x, z], i) => (
        <mesh key={i} position={[x, H + 0.03, z]} material={lambert(`ball:${ballColors[i % ballColors.length]}`, { color: ballColors[i % ballColors.length] })}>
          <icosahedronGeometry args={[0.03, 0]} />
        </mesh>
      ))}
      <mesh position={[-0.6, H + 0.03, 0.1]} material={lambert('cueBall', { color: '#f5f5f0' })}>
        <icosahedronGeometry args={[0.03, 0]} />
      </mesh>
      <mesh position={[-0.2, H + 0.04, -0.3]} rotation={[0, 0.4, Math.PI / 2]} material={lambert('cue', { color: '#c9a36b' })}>
        <cylinderGeometry args={[0.008, 0.014, 1.45, 5]} />
      </mesh>
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[L / 2, H / 2, W / 2]} position-y={H / 2} />
      </RigidBody>
    </group>
  )
}

function Jukebox({ position, rotationY }: { position: [number, number, number]; rotationY: number }) {
  const light = useRef<PointLight>(null)
  const glow = useMemo(() => neon('#ff3fb4', 2.2).clone() as MeshBasicMaterial, [])
  const body = glossy('jukeBody', { color: PALETTE.cream, shininess: 90 })
  const chrome = glossy('chrome', { color: PALETTE.chrome, shininess: 120, specular: '#ffffff', emissive: '#1a1d22' })
  const color = useMemo(() => new Color(), [])
  useFrame((state) => {
    const hue = (state.clock.elapsedTime * 0.08) % 1
    color.setHSL(hue, 1, 0.55)
    glow.color.copy(color).multiplyScalar(2.2)
    light.current?.color.copy(color)
  })
  return (
    <group position={position} rotation-y={rotationY}>
      <mesh position-y={0.7} material={body}>
        <boxGeometry args={[0.95, 1.4, 0.6]} />
      </mesh>
      <mesh position={[0, 1.4, 0]} rotation-x={Math.PI / 2} material={body}>
        <cylinderGeometry args={[0.475, 0.475, 0.6, 10, 1, false, Math.PI / 2, Math.PI]} />
      </mesh>
      <mesh position={[0, 1.35, 0.31]} material={glow}>
        <circleGeometry args={[0.4, 10, 0, Math.PI]} />
      </mesh>
      <mesh position={[0, 0.95, 0.305]} material={lambert('jukeWindow', { color: '#ffe8b0', emissive: '#806020' })}>
        <planeGeometry args={[0.6, 0.35]} />
      </mesh>
      {[-0.4, 0.4].map((x) => (
        <mesh key={x} position={[x, 0.8, 0.31]} material={glow}>
          <boxGeometry args={[0.05, 1.1, 0.02]} />
        </mesh>
      ))}
      <mesh position={[0, 0.4, 0.305]} material={chrome}>
        <planeGeometry args={[0.6, 0.35]} />
      </mesh>
      <pointLight ref={light} position={[0, 1.1, 0.8]} intensity={4} distance={5} decay={2} />
      <Corona position={[0, 1.55, 0.4]} color="#ff7fd0" size={1.1} intensity={0.6} />
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[0.48, 0.95, 0.3]} position-y={0.95} />
      </RigidBody>
    </group>
  )
}

/** Neon palm-and-sunset sign mounted on a wall. */
function NeonPalmSign({ position, rotationY, size = 1.3 }: { position: [number, number, number]; rotationY: number; size?: number }) {
  const mat = useMemo(() => neon('#ffffff', 2.0, { map: neonPalm(), transparent: true }), [])
  return (
    <group position={position} rotation-y={rotationY}>
      <mesh material={mat}>
        <planeGeometry args={[size, size]} />
      </mesh>
      <pointLight position={[0, 0, 0.5]} color={PALETTE.hotPink} intensity={2.5} distance={4} decay={2} />
    </group>
  )
}

/** East side: back door, pool table, café tables, jukebox, pillars. */
export function GameArea() {
  return (
    <group>
      {/* back corner: the double door, flanked by palms; the pool table runs along the east wall */}
      <DoubleDoor position={[BACK_DOOR.x, 0, ROOM.minZ]} width={BACK_DOOR.width} height={BACK_DOOR.height} />
      <PottedPalm position={[3.65, 0, -6.55]} scale={0.75} seed={5} />
      <PottedPalm position={[6.45, 0, -6.55]} scale={0.85} seed={3} />
      <PoolTable position={[POOL.x, 0, POOL.z]} rotationY={Math.PI / 2} />
      <Pendant position={[POOL.x, 0, POOL.z]} color="#ffd9a0" shadeColor={PALETTE.hotPink} lightColor="#fff0d8" bulbHeight={2.35} />
      {/* cue rack */}
      <mesh position={[8.95, 1.6, POOL.z]} material={lambert('creamTrim', { color: PALETTE.cream })}>
        <boxGeometry args={[0.05, 0.12, 1.0]} />
      </mesh>
      {[-0.35, -0.12, 0.12, 0.35].map((dz) => (
        <mesh key={dz} position={[8.9, 1.05, POOL.z + dz]} rotation-z={0.03} material={lambert('cue', { color: '#c9a36b' })}>
          <cylinderGeometry args={[0.008, 0.014, 1.45, 5]} />
        </mesh>
      ))}

      {/* curved booth against the east wall, under the neon palm */}
      <Booth position={[7.3, 0, 1.5]} rotationY={Math.PI} />
      <NeonPalmSign position={[ROOM.maxX - 0.03, 2.55, 1.5]} rotationY={-Math.PI / 2} />
      <BistroSet position={[5.0, 0, -0.2]} />
      <BistroSet position={[5.0, 0, 4.3]} rotationY={0.3} />

      <Jukebox position={[ROOM.maxX - 0.32, 0, -1.0]} rotationY={-Math.PI / 2} />

      <Column position={[-3.7, 0, 1.4]} accent={PALETTE.hotPink} />
      <Column position={[3.7, 0, 1.4]} />
    </group>
  )
}
