import { PALETTE } from './palette'

/**
 * Global mood lighting: a lavender/pink night that never goes black (Miami at
 * night), plus warm sodium fill. Fixture lights live next to their fixtures.
 */
export function Lighting() {
  return (
    <>
      <ambientLight color="#8a6ab0" intensity={0.55} />
      <hemisphereLight color="#ffb0d8" groundColor="#3a2a5a" intensity={0.5} />
      {/* night sky through the windows */}
      <pointLight position={[-5.4, 2.0, 6.0]} color="#9a8cff" intensity={4} distance={6} decay={2} />
      <pointLight position={[5.2, 2.0, 6.0]} color="#9a8cff" intensity={4} distance={6} decay={2} />
      {/* pink and aqua washes from the room's neon, warm sodium in the middle */}
      <pointLight position={[0, 3.3, 1.5]} color={PALETTE.hotPink} intensity={4} distance={9} decay={2} />
      <pointLight position={[-6, 3.3, 2]} color="#ff7ab8" intensity={3} distance={7} decay={2} />
      <pointLight position={[6, 3.3, 2]} color="#3fe8e0" intensity={3} distance={7} decay={2} />
      <pointLight position={[0, 2.6, 5.4]} color={PALETTE.sodium} intensity={3} distance={6} decay={2} />
    </>
  )
}
