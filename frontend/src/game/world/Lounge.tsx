import { useMemo } from 'react'
import { MODELS, Prop } from './Prop'
import { lambert } from './materials'
import { painting } from './textures'
import { Corona } from './Corona'
import { PottedPalm, Succulent } from './Palm'
import { CoffeeTable, Sofa } from './Sofa'
import { NeonWave } from './NeonWave'
import { PALETTE } from './palette'
import { ROOM } from './layout'

/** West lounge: where the Broker holds court. */
export function Lounge() {
  const art = useMemo(() => lambert('painting', { map: painting(), emissiveMap: painting(), emissive: '#ffffff', emissiveIntensity: 0.3 }), [])
  return (
    <group>
      <Prop url={MODELS.rug} position={[-7.1, 0.004, 3.2]} rotationY={Math.PI / 2} scale={0.95} collider="none" />
      <Sofa position={[-8.35, 0, 3.2]} rotationY={Math.PI / 2} width={2.34} seats={3} />
      <CoffeeTable position={[-6.6, 0, 3.2]} rotationY={Math.PI / 2} />
      <Succulent position={[-6.6, 0.36, 3.6]} />
      <Sofa position={[-6.8, 0, 0.95]} rotationY={0} width={1.4} seats={1} />
      <Sofa position={[-6.8, 0, 5.55]} rotationY={Math.PI} width={1.4} seats={1} />
      <Prop url={MODELS.lampStanding} position={[-8.45, 0, 6.35]} scale={0.85} collider="hull" />
      <pointLight position={[-8.3, 2.0, 6.1]} color="#ffb87a" intensity={5} distance={6.5} decay={2} />
      <Corona position={[-8.45, 2.05, 6.35]} color="#ffc27a" size={0.9} intensity={0.8} />
      <PottedPalm position={[-8.4, 0, 0.6]} scale={1.1} seed={1} />
      <PottedPalm position={[-8.4, 0, -2.9]} seed={2} />
      <NeonWave position={[ROOM.minX + 0.06, 3.2, 3.2]} rotationY={Math.PI / 2} length={4.2} color={PALETTE.aqua} />
      <Prop url={MODELS.frameB} position={[ROOM.minX, 2.25, 3.2]} rotationY={Math.PI / 2} scale={0.85} collider="none" />
      <mesh position={[ROOM.minX + 0.19, 2.25, 3.2]} rotation-y={Math.PI / 2} material={art}>
        <planeGeometry args={[1.42, 0.78]} />
      </mesh>
    </group>
  )
}
