import { useMemo } from 'react'
import { useGLTF } from '@react-three/drei'
import { RigidBody } from '@react-three/rapier'
import { KAYKIT_SCALE } from './layout'

export type PropCollider = 'cuboid' | 'hull' | 'none'

interface PropProps {
  url: string
  position: [number, number, number]
  rotationY?: number
  scale?: number | [number, number, number]
  collider?: PropCollider
}

/**
 * A static GLTF prop with an optional auto-generated Rapier collider.
 * Instances share geometry and materials with the cached GLTF.
 */
export function Prop({ url, position, rotationY = 0, scale = KAYKIT_SCALE, collider = 'cuboid' }: PropProps) {
  const { scene } = useGLTF(url)
  const object = useMemo(() => scene.clone(true), [scene])
  const scaleVec: [number, number, number] = typeof scale === 'number' ? [scale, scale, scale] : scale

  if (collider === 'none') {
    return <primitive object={object} position={position} rotation-y={rotationY} scale={scaleVec} />
  }
  return (
    <RigidBody type="fixed" colliders={collider} position={position} rotation-y={rotationY}>
      <primitive object={object} scale={scaleVec} />
    </RigidBody>
  )
}

const FURNITURE = '/assets/models/kaykit/furniture'
const RESTAURANT = '/assets/models/kaykit/restaurant'

/** Asset catalogue: one place to see (and preload) every model the bar uses. */
export const MODELS = {
  tableSmall: `${FURNITURE}/table_small.gltf`,
  lampStanding: `${FURNITURE}/lamp_standing.gltf`,
  plantLarge: `${FURNITURE}/cactus_medium_A.gltf`,
  frameA: `${FURNITURE}/pictureframe_large_A.gltf`,
  frameB: `${FURNITURE}/pictureframe_large_B.gltf`,
  rug: `${FURNITURE}/rug_rectangle_stripes_A.gltf`,
  chair: `${RESTAURANT}/chair_A.gltf`,
  roundTable: `${RESTAURANT}/table_round_A_small.gltf`,
  crate: `${RESTAURANT}/crate.gltf`,
  door: `${RESTAURANT}/door_A.gltf`,
  menu: `${RESTAURANT}/menu.gltf`,
  jarA: `${RESTAURANT}/jar_A_medium.gltf`,
  jarB: `${RESTAURANT}/jar_B_small.gltf`,
} as const

export function preloadProps() {
  Object.values(MODELS).forEach((url) => useGLTF.preload(url))
}
