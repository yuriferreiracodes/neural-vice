import { useMemo } from 'react'
import { CuboidCollider, RigidBody } from '@react-three/rapier'
import { ceilingTiles, checkerFloor, decoPanel, nightWindow, signTexture, stucco, tiled } from './textures'
import { PALETTE } from './palette'
import { glossy, lambert, neon } from './materials'
import { MODELS, Prop } from './Prop'
import { Corona } from './Corona'
import { ROOM } from './layout'

const W = ROOM.maxX - ROOM.minX
const D = ROOM.maxZ - ROOM.minZ
const H = ROOM.height

interface WallProps {
  id: string
  /** Centre of the wall's inner face at floor level. */
  position: [number, number, number]
  rotationY: number
  length: number
  /** Pastel stucco colour of the upper wall. */
  color: string
  coveColor?: string
}

/**
 * One interior wall face, Miami deco style: lacquered teal wainscot, pastel
 * stucco, three "streamline" bands, cream cornice and an optional neon cove.
 */
function Wall({ id, position, rotationY, length, color, coveColor }: WallProps) {
  const mats = useMemo(
    () => ({
      stucco: lambert(`stucco:${id}`, { map: tiled(stucco(color), length, H - ROOM.wainscot) }),
      wainscot: glossy(`wainscot:${id}`, { map: tiled(decoPanel(PALETTE.teal), length * 1.5, 1), shininess: 70, specular: '#3a5a5a' }),
      cream: lambert('creamTrim', { color: PALETTE.cream }),
      band: lambert('bandWhite', { color: PALETTE.white }),
      bandTeal: lambert('bandTeal', { color: PALETTE.deepTeal }),
    }),
    [id, length, color],
  )
  const upper = H - ROOM.wainscot
  return (
    <group position={position} rotation-y={rotationY}>
      <mesh position={[0, ROOM.wainscot + upper / 2, 0]} material={mats.stucco}>
        <planeGeometry args={[length, upper]} />
      </mesh>
      <mesh position={[0, ROOM.wainscot / 2, 0.01]} material={mats.wainscot}>
        <planeGeometry args={[length, ROOM.wainscot]} />
      </mesh>
      {/* chair rail, baseboard, streamline bands, cornice */}
      <mesh position={[0, ROOM.wainscot, 0.04]} material={mats.cream}>
        <boxGeometry args={[length, 0.08, 0.08]} />
      </mesh>
      <mesh position={[0, 0.07, 0.03]} material={mats.cream}>
        <boxGeometry args={[length, 0.14, 0.06]} />
      </mesh>
      {[2.55, 2.68, 2.81].map((y, i) => (
        <mesh key={y} position={[0, y, 0.02]} material={i === 1 ? mats.bandTeal : mats.band}>
          <boxGeometry args={[length, 0.05, 0.03]} />
        </mesh>
      ))}
      <mesh position={[0, H - 0.12, 0.08]} material={mats.cream}>
        <boxGeometry args={[length, 0.24, 0.16]} />
      </mesh>
      {coveColor && (
        <mesh position={[0, H - 0.3, 0.17]} material={neon(coveColor, 2.4)}>
          <boxGeometry args={[length - 0.2, 0.035, 0.035]} />
        </mesh>
      )}
    </group>
  )
}

/** Night-time window with blinds; the glow plane sits just in front of the wall. */
function Window({ position, rotationY = 0 }: { position: [number, number, number]; rotationY?: number }) {
  const frame = lambert('windowFrame', { color: PALETTE.white })
  const slat = lambert('blind', { color: PALETTE.blush })
  const view = useMemo(() => neon('#ffffff', 1.15, { map: nightWindow() }), [])
  const w = 2.2
  const h = 1.5
  return (
    <group position={position} rotation-y={rotationY}>
      <mesh position={[0, 0, 0.01]} material={view}>
        <planeGeometry args={[w, h]} />
      </mesh>
      {/* frame */}
      <mesh position={[0, h / 2 + 0.05, 0.05]} material={frame}>
        <boxGeometry args={[w + 0.2, 0.1, 0.1]} />
      </mesh>
      <mesh position={[0, -h / 2 - 0.05, 0.08]} material={frame}>
        <boxGeometry args={[w + 0.3, 0.1, 0.18]} />
      </mesh>
      <mesh position={[-w / 2 - 0.05, 0, 0.05]} material={frame}>
        <boxGeometry args={[0.1, h + 0.2, 0.1]} />
      </mesh>
      <mesh position={[w / 2 + 0.05, 0, 0.05]} material={frame}>
        <boxGeometry args={[0.1, h + 0.2, 0.1]} />
      </mesh>
      <mesh position={[0, 0, 0.05]} material={frame}>
        <boxGeometry args={[0.05, h, 0.05]} />
      </mesh>
      {/* half-open venetian blinds on the upper part */}
      {Array.from({ length: 6 }, (_, i) => (
        <mesh key={i} position={[0, h / 2 - 0.08 - i * 0.11, 0.09]} rotation-x={0.9} material={slat}>
          <boxGeometry args={[w, 0.07, 0.008]} />
        </mesh>
      ))}
    </group>
  )
}

function Sign({ position, rotationY = 0, text, id, color }: { position: [number, number, number]; rotationY?: number; text: string; id: string; color: string }) {
  const mat = useMemo(() => neon('#ffffff', 1.6, { map: signTexture(id, text, '#120006', color, 128, 24) }), [id, text, color])
  return (
    <mesh position={position} rotation-y={rotationY} material={mat}>
      <boxGeometry args={[1.1, 0.22, 0.05]} />
    </mesh>
  )
}

/** Floor, ceiling, walls and their colliders. */
export function Room() {
  const floorMat = useMemo(() => glossy('floor', { map: tiled(checkerFloor(), W, D), shininess: 70, specular: '#5a4a5a' }), [])
  const ceilingMat = useMemo(() => lambert('ceiling', { map: tiled(ceilingTiles(), W * 2, D * 2) }), [])
  const beamMat = lambert('beam', { color: PALETTE.cream })
  const t = ROOM.wall

  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} material={floorMat}>
        <planeGeometry args={[W, D]} />
      </mesh>
      <mesh rotation-x={Math.PI / 2} position-y={H} material={ceilingMat}>
        <planeGeometry args={[W, D]} />
      </mesh>
      {[-6, -3, 0, 3, 6].map((x) => (
        <mesh key={x} position={[x, H - 0.15, 0]} material={beamMat}>
          <boxGeometry args={[0.25, 0.3, D]} />
        </mesh>
      ))}

      <Wall id="north" position={[0, 0, ROOM.minZ]} rotationY={0} length={W} color="#f08cb8" coveColor={PALETTE.aqua} />
      <Wall id="south" position={[0, 0, ROOM.maxZ]} rotationY={Math.PI} length={W} color="#f08cb8" coveColor={PALETTE.hotPink} />
      <Wall id="west" position={[ROOM.minX, 0, 0]} rotationY={Math.PI / 2} length={D} color="#ffad8f" coveColor={PALETTE.hotPink} />
      <Wall id="east" position={[ROOM.maxX, 0, 0]} rotationY={-Math.PI / 2} length={D} color="#93dccb" coveColor={PALETTE.aqua} />

      <Window position={[-5.4, 1.95, ROOM.maxZ - 0.01]} rotationY={Math.PI} />
      <Window position={[5.2, 1.95, ROOM.maxZ - 0.01]} rotationY={Math.PI} />

      {/* Entrance (south) and restrooms (east). The walls behind them stay solid. */}
      <Prop url={MODELS.door} position={[0.6, 0, ROOM.maxZ - 0.3]} rotationY={Math.PI} collider="none" />
      <Sign id="exit" text="EXIT" color="#ff2a2a" position={[0, 2.75, ROOM.maxZ - 0.06]} rotationY={Math.PI} />
      <Corona position={[0, 2.75, ROOM.maxZ - 0.2]} color="#ff3030" size={0.9} intensity={0.5} />
      <Prop url={MODELS.door} position={[ROOM.maxX - 0.3, 0, 4.4]} rotationY={-Math.PI / 2} collider="none" />
      <Sign id="restrooms" text="RESTROOMS" color="#26e8ff" position={[ROOM.maxX - 0.06, 2.65, 5.0]} rotationY={-Math.PI / 2} />

      <RigidBody type="fixed" colliders={false}>
        {/* floor & ceiling */}
        <CuboidCollider args={[W / 2 + t, 0.25, D / 2 + t]} position={[0, -0.25, 0]} />
        <CuboidCollider args={[W / 2 + t, 0.25, D / 2 + t]} position={[0, H + 0.25, 0]} />
        {/* walls (outside the inner faces) */}
        <CuboidCollider args={[W / 2 + t, H / 2, t / 2]} position={[0, H / 2, ROOM.minZ - t / 2]} />
        <CuboidCollider args={[W / 2 + t, H / 2, t / 2]} position={[0, H / 2, ROOM.maxZ + t / 2]} />
        <CuboidCollider args={[t / 2, H / 2, D / 2 + t]} position={[ROOM.minX - t / 2, H / 2, 0]} />
        <CuboidCollider args={[t / 2, H / 2, D / 2 + t]} position={[ROOM.maxX + t / 2, H / 2, 0]} />
        {/* door frames protrude a little */}
        <CuboidCollider args={[0.75, 1.2, 0.2]} position={[0, 1.2, ROOM.maxZ - 0.2]} />
        <CuboidCollider args={[0.2, 1.2, 0.75]} position={[ROOM.maxX - 0.2, 1.2, 5.0]} />
      </RigidBody>

    </group>
  )
}
