import { useMemo } from 'react'
import { CylinderCollider, RigidBody } from '@react-three/rapier'
import { ExtrudeGeometry, Shape } from 'three'
import { glossy } from './materials'
import { marble, tiled, tuftedVinyl } from './textures'
import { PALETTE } from './palette'
import { collisionGroups } from '../config'

/** Flat annulus sector extruded upward (y) — the building block of the curved booth. */
function arcBlock(innerR: number, outerR: number, start: number, end: number, height: number) {
  const s = new Shape()
  s.absarc(0, 0, outerR, start, end, false)
  s.absarc(0, 0, innerR, end, start, true)
  s.closePath()
  const g = new ExtrudeGeometry(s, { depth: height, bevelEnabled: false, curveSegments: 28 })
  g.rotateX(-Math.PI / 2) // shape plane -> floor plane, extrusion -> up
  return g
}

/**
 * Half-round tufted vinyl booth (opening toward +X in local space) with a
 * marble pedestal table in the middle. Its seat surface sits at 0.45 m.
 */
export function Booth({ position, rotationY = 0 }: { position: [number, number, number]; rotationY?: number }) {
  const a0 = (80 * Math.PI) / 180
  const a1 = (280 * Math.PI) / 180
  const geo = useMemo(
    () => ({
      base: arcBlock(0.78, 1.38, a0, a1, 0.32),
      cushion: arcBlock(0.74, 1.38, a0, a1, 0.13),
      back: arcBlock(1.38, 1.58, a0, a1, 1.1),
      cap: arcBlock(1.34, 1.62, a0, a1, 0.05),
    }),
    [a0, a1],
  )
  const mats = useMemo(
    () => ({
      base: glossy('boothBase', { color: PALETTE.deepTeal, shininess: 60 }),
      cushion: glossy('boothSeat', { color: '#ff6fae', shininess: 45, specular: '#6a4a5a' }),
      back: glossy('boothBack', { map: tiled(tuftedVinyl('#ff6fae'), 6, 1.2), shininess: 45, specular: '#6a4a5a' }),
      chrome: glossy('chrome', { color: PALETTE.chrome, shininess: 120, specular: '#ffffff', emissive: '#1a1d22' }),
      top: glossy('tableTop', { map: tiled(marble(), 1, 1), shininess: 110 }),
      edge: glossy('tableEdge', { color: PALETTE.teal, shininess: 80 }),
    }),
    [],
  )
  return (
    <group position={position} rotation-y={rotationY}>
      <RigidBody type="fixed" colliders="hull">
        <mesh geometry={geo.base} material={mats.base} />
        <mesh geometry={geo.back} material={mats.back} />
      </RigidBody>
      <mesh geometry={geo.cushion} position-y={0.32} material={mats.cushion} />
      <mesh geometry={geo.cap} position-y={1.1} material={mats.chrome} />
      {/* pedestal table */}
      <mesh position-y={0.36} material={mats.chrome}>
        <cylinderGeometry args={[0.05, 0.05, 0.72, 8]} />
      </mesh>
      <mesh position-y={0.02} material={mats.chrome}>
        <cylinderGeometry args={[0.28, 0.32, 0.04, 14]} />
      </mesh>
      <mesh position-y={0.735} material={mats.edge}>
        <cylinderGeometry args={[0.56, 0.56, 0.05, 24]} />
      </mesh>
      <mesh position-y={0.765} material={mats.top}>
        <cylinderGeometry args={[0.53, 0.53, 0.02, 24]} />
      </mesh>
      <RigidBody type="fixed" colliders={false}>
        <CylinderCollider args={[0.4, 0.56]} position-y={0.4} />
      </RigidBody>
    </group>
  )
}

/** Free-standing deco bistro table with two chrome-and-vinyl chairs. */
export function BistroSet({ position, rotationY = 0 }: { position: [number, number, number]; rotationY?: number }) {
  const mats = useMemo(
    () => ({
      chrome: glossy('chrome', { color: PALETTE.chrome, shininess: 120, specular: '#ffffff', emissive: '#1a1d22' }),
      top: glossy('tableTop', { map: tiled(marble(), 1, 1), shininess: 110 }),
      edge: glossy('tableEdge', { color: PALETTE.teal, shininess: 80 }),
      seat: glossy('boothSeat', { color: '#ff6fae', shininess: 45, specular: '#6a4a5a' }),
    }),
    [],
  )
  return (
    <group position={position} rotation-y={rotationY}>
      <mesh position-y={0.37} material={mats.chrome}>
        <cylinderGeometry args={[0.045, 0.045, 0.74, 8]} />
      </mesh>
      <mesh position-y={0.02} material={mats.chrome}>
        <cylinderGeometry args={[0.26, 0.3, 0.04, 14]} />
      </mesh>
      <mesh position-y={0.75} material={mats.edge}>
        <cylinderGeometry args={[0.5, 0.5, 0.045, 22]} />
      </mesh>
      <mesh position-y={0.78} material={mats.top}>
        <cylinderGeometry args={[0.47, 0.47, 0.02, 22]} />
      </mesh>
      {[-1, 1].map((side) => (
        <group key={side} position={[0, 0, side * 0.78]} rotation-y={side > 0 ? Math.PI : 0}>
          {/* legs */}
          {[
            [-0.17, -0.17],
            [0.17, -0.17],
            [-0.17, 0.17],
            [0.17, 0.17],
          ].map(([x, z]) => (
            <mesh key={`${x}${z}`} position={[x, 0.22, z]} material={mats.chrome}>
              <cylinderGeometry args={[0.015, 0.015, 0.44, 5]} />
            </mesh>
          ))}
          <mesh position-y={0.47} material={mats.seat}>
            <boxGeometry args={[0.42, 0.08, 0.42]} />
          </mesh>
          <mesh position={[0, 0.78, -0.2]} rotation-x={-0.12} material={mats.seat}>
            <boxGeometry args={[0.42, 0.5, 0.06]} />
          </mesh>
          <mesh position={[0, 0.78, -0.235]} rotation-x={-0.12} material={mats.chrome}>
            <boxGeometry args={[0.44, 0.04, 0.02]} />
          </mesh>
        </group>
      ))}
      <RigidBody type="fixed" colliders={false}>
        <CylinderCollider args={[0.4, 0.5]} position-y={0.4} />
        {/* chairs block the player but not the camera */}
        <CylinderCollider args={[0.45, 0.24]} position={[0, 0.45, 0.78]} collisionGroups={collisionGroups.smallProp} />
        <CylinderCollider args={[0.45, 0.24]} position={[0, 0.45, -0.78]} collisionGroups={collisionGroups.smallProp} />
      </RigidBody>
    </group>
  )
}
