/**
 * 80s diner swing doors in an art-deco frame: two lacquered leaves with porthole
 * windows, chrome kick and push plates, a stepped crown and a pink neon inlay.
 * Closed for now; the room behind comes later. Local +Z faces into the bar.
 * Parts that share a material are merged: the door takes six draw calls.
 */
import { useMemo } from 'react'
import { CuboidCollider, RigidBody } from '@react-three/rapier'
import { type BufferGeometry, BoxGeometry, CircleGeometry, PlaneGeometry, TorusGeometry } from 'three'
import { merge, place } from './geometry'
import { chrome, glossy, lambert, neon } from './materials'
import { PALETTE } from './palette'

const CASING = 0.14
const LEAF_GAP = 0.01
const PORTHOLE_Y = 1.55

const PARTS = ['doorway', 'casing', 'tube', 'leaf', 'porthole', 'metal'] as const
type Part = (typeof PARTS)[number]

function doorGeometry(width: number, height: number): Record<Part, BufferGeometry> {
  const outer = width + 2 * CASING
  const leafW = width / 2 - LEAF_GAP
  const leafH = height - 0.03
  const jambX = width / 2 + CASING / 2
  const parts: Record<Part, BufferGeometry[]> = {
    // dark doorway, seen through the gap between the leaves
    doorway: [place(new PlaneGeometry(width, height), [0, height / 2, 0.005])],
    // jambs, head and a stepped deco crown
    casing: [
      place(new BoxGeometry(CASING, height + CASING, 0.1), [-jambX, (height + CASING) / 2, 0.05]),
      place(new BoxGeometry(CASING, height + CASING, 0.1), [jambX, (height + CASING) / 2, 0.05]),
      place(new BoxGeometry(outer, CASING, 0.1), [0, height + CASING / 2, 0.05]),
      place(new BoxGeometry(outer - 0.18, 0.1, 0.08), [0, height + CASING + 0.05, 0.04]),
      place(new BoxGeometry(width * 0.6, 0.1, 0.08), [0, height + CASING + 0.15, 0.04]),
      place(new BoxGeometry(width * 0.25, 0.08, 0.08), [0, height + CASING + 0.24, 0.04]),
    ],
    // pink neon inlay along the casing
    tube: [
      place(new BoxGeometry(0.025, height, 0.02), [-jambX, height / 2, 0.105]),
      place(new BoxGeometry(0.025, height, 0.02), [jambX, height / 2, 0.105]),
      place(new BoxGeometry(width + CASING, 0.025, 0.02), [0, height + CASING / 2, 0.105]),
    ],
    leaf: [],
    porthole: [],
    // streamline strips across both leaves, then each leaf's plates and porthole ring
    metal: [0.62, 0.7, 0.78].map((y) => place(new BoxGeometry(width - 0.16, 0.02, 0.01), [0, y, 0.065])),
  }
  for (const side of [-1, 1]) {
    const x = side * (LEAF_GAP + leafW / 2)
    parts.leaf.push(place(new BoxGeometry(leafW, leafH, 0.05), [x, 0.02 + leafH / 2, 0.035]))
    parts.porthole.push(place(new CircleGeometry(0.16, 16), [x, PORTHOLE_Y, 0.062]))
    parts.metal.push(
      place(new TorusGeometry(0.17, 0.025, 6, 16), [x, PORTHOLE_Y, 0.062]),
      place(new BoxGeometry(leafW - 0.08, 0.28, 0.01), [x, 0.18, 0.065]), // kick plate
      place(new BoxGeometry(0.1, 0.35, 0.01), [side * (LEAF_GAP + 0.12), 1.05, 0.065]), // push plate, by the meeting edge
    )
  }
  return Object.fromEntries(PARTS.map((part) => [part, merge(parts[part])])) as Record<Part, BufferGeometry>
}

interface DoubleDoorProps {
  /** Centre of the doorway at floor level, on the wall's inner face. */
  position: [number, number, number]
  rotationY?: number
  /** Clear opening, in metres. */
  width: number
  height: number
}

export function DoubleDoor({ position, rotationY = 0, width, height }: DoubleDoorProps) {
  const geo = useMemo(() => doorGeometry(width, height), [width, height])
  const mats = useMemo(
    () => ({
      doorway: lambert('doorway', { color: '#140a1c' }),
      casing: lambert('creamTrim', { color: PALETTE.cream }),
      tube: neon(PALETTE.hotPink, 2.4),
      leaf: glossy('doorLeaf', { color: PALETTE.deepTeal, shininess: 80, specular: '#6a8a8a' }),
      porthole: neon('#ff9ad0', 0.85),
      metal: chrome(),
    }),
    [],
  )
  const outer = width + 2 * CASING
  return (
    <group position={position} rotation-y={rotationY}>
      {PARTS.map((part) => (
        <mesh key={part} geometry={geo[part]} material={mats[part]} />
      ))}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[outer / 2, (height + CASING) / 2, 0.06]} position={[0, (height + CASING) / 2, 0.06]} />
      </RigidBody>
    </group>
  )
}
