/**
 * Lounge furniture built in code: 80s velvet sofa / armchair with separate cushions,
 * chrome feet and trim, and a lacquered deco coffee table. Local front is +Z.
 */
import { useMemo } from 'react'
import { CuboidCollider, RigidBody } from '@react-three/rapier'
import type { BufferGeometry } from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { glossy } from './materials'
import { tiled, velvet } from './textures'
import { PALETTE } from './palette'

const geoCache = new Map<string, BufferGeometry>()
function rbox(w: number, h: number, d: number, r: number, seg = 3) {
  const key = `${w.toFixed(3)}:${h.toFixed(3)}:${d.toFixed(3)}:${r}:${seg}`
  let g = geoCache.get(key)
  if (!g) {
    g = new RoundedBoxGeometry(w, h, d, seg, r)
    geoCache.set(key, g)
  }
  return g
}

const SOFA_COLOR = '#f9ae50'
const PILLOW_COLOR = '#5a7ad8'

function useLoungeMaterials() {
  return useMemo(() => {
    const nap = tiled(velvet(), 3, 3)
    return {
      fabric: glossy('velvetOrange', { color: SOFA_COLOR, map: nap, shininess: 14, specular: '#3a2618' }),
      pillow: glossy('velvetBlue', { color: PILLOW_COLOR, map: nap, shininess: 18, specular: '#2a2a40' }),
      chrome: glossy('chrome', { color: PALETTE.chrome, shininess: 120, specular: '#ffffff', emissive: '#1a1d22' }),
      lacquer: glossy('tableLacquer', { color: '#9b4a45', shininess: 110, specular: '#ffffff' }),
      plinth: glossy('tablePlinth', { color: '#5a2430', shininess: 60, specular: '#888888' }),
    }
  }, [])
}

const D = 1.25
const H = 0.95
const LEG = 0.07
const ARM = 0.26

/** Sofa (seats=3) or armchair (seats=1). Width matches the old KayKit models (2.34 / 1.4 m). */
export function Sofa({
  position,
  rotationY = 0,
  width,
  seats,
  pillows = seats > 1 ? 2 : 1,
}: {
  position: [number, number, number]
  rotationY?: number
  width: number
  seats: number
  pillows?: number
}) {
  const m = useLoungeMaterials()
  const inner = width - ARM * 2
  const cw = inner / seats
  const seatY = LEG + 0.22 + 0.09
  const seatX = (i: number) => -inner / 2 + cw * (i + 0.5)
  const pillowSpots =
    pillows === 1
      ? [{ x: inner * 0.18, r: [-0.28, -0.3, 0.12] as [number, number, number] }]
      : [
          { x: -inner / 2 + 0.26, r: [-0.3, 0.35, -0.14] as [number, number, number] },
          { x: inner / 2 - 0.26, r: [-0.3, -0.35, 0.14] as [number, number, number] },
        ]
  return (
    <group position={position} rotation-y={rotationY}>
      {/* plinth and back frame */}
      <mesh position={[0, LEG + 0.11, 0.02]} geometry={rbox(width - 0.08, 0.22, D - 0.08, 0.06)} material={m.fabric} />
      <mesh position={[0, LEG + 0.44, -D / 2 + 0.14]} geometry={rbox(width - 0.02, 0.88, 0.28, 0.11, 4)} material={m.fabric} />
      {/* rolled arms */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * (width / 2 - ARM / 2), LEG + 0.33, 0.01]} geometry={rbox(ARM, 0.66, D - 0.02, 0.11, 4)} material={m.fabric} />
      ))}
      {/* seat and back cushions */}
      {Array.from({ length: seats }, (_, i) => (
        <group key={i}>
          <mesh position={[seatX(i), seatY, 0.14]} geometry={rbox(cw - 0.025, 0.18, D - 0.3, 0.07, 4)} material={m.fabric} />
          <mesh
            position={[seatX(i), seatY + 0.32, -D / 2 + 0.38]}
            rotation-x={-0.14}
            geometry={rbox(cw - 0.03, 0.46, 0.2, 0.08, 4)}
            material={m.fabric}
          />
        </group>
      ))}
      {/* throw pillows */}
      {pillowSpots.map((p) => (
        <mesh key={p.x} position={[p.x, seatY + 0.28, -0.1]} rotation={p.r} geometry={rbox(0.4, 0.4, 0.13, 0.06, 4)} material={m.pillow} />
      ))}
      {/* chrome kick trim and bun feet */}
      <mesh position={[0, LEG + 0.03, D / 2 - 0.02]} geometry={rbox(width - 0.1, 0.025, 0.02, 0.008, 2)} material={m.chrome} />
      {[-1, 1].flatMap((sx) =>
        [-1, 1].map((sz) => (
          <mesh key={`${sx}:${sz}`} position={[sx * (width / 2 - 0.12), LEG / 2, sz * (D / 2 - 0.12)]} material={m.chrome}>
            <cylinderGeometry args={[0.035, 0.025, LEG, 16]} />
          </mesh>
        )),
      )}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[width / 2, H / 2, D / 2]} position={[0, H / 2, 0]} />
      </RigidBody>
    </group>
  )
}

/** Low deco coffee table: lacquered top with a chrome edge over a recessed plinth. Top at 0.36 m. */
export function CoffeeTable({ position, rotationY = 0 }: { position: [number, number, number]; rotationY?: number }) {
  const m = useLoungeMaterials()
  const L = 1.6
  const W = 0.95
  return (
    <group position={position} rotation-y={rotationY}>
      <mesh position-y={0.335} geometry={rbox(L, 0.05, W, 0.02, 3)} material={m.lacquer} />
      <mesh position-y={0.302} geometry={rbox(L + 0.02, 0.02, W + 0.02, 0.008, 2)} material={m.chrome} />
      <mesh position-y={0.17} geometry={rbox(L - 0.3, 0.28, W - 0.3, 0.05, 3)} material={m.plinth} />
      <mesh position-y={0.05} geometry={rbox(L - 0.28, 0.015, W - 0.28, 0.006, 2)} material={m.chrome} />
      <mesh position-y={0.012} geometry={rbox(L - 0.36, 0.024, W - 0.36, 0.01, 2)} material={m.plinth} />
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[L / 2, 0.18, W / 2]} position={[0, 0.18, 0]} />
      </RigidBody>
    </group>
  )
}
