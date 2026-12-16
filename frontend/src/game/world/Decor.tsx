import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { AdditiveBlending, MeshBasicMaterial, type Group } from 'three'
import { lambert, neon } from './materials'
import { neonText, poster, verticalFade } from './textures'
import { BACK_DOOR, PENDANT_XS, ROOM } from './layout'
import { Corona } from './Corona'
import { NeonWave } from './NeonWave'
import { PottedPalm } from './Palm'
import { PALETTE } from './palette'

const coneMaterial = new MeshBasicMaterial({
  color: '#ffcf8a',
  alphaMap: verticalFade(),
  transparent: true,
  opacity: 0.16,
  blending: AdditiveBlending,
  depthWrite: false,
})

interface PendantProps {
  position: [number, number, number]
  color?: string
  shadeColor?: string
  lightColor?: string
  bulbHeight?: number
  intensity?: number
}

/** Hanging lamp with a warm point light and a fake volumetric light cone. */
export function Pendant({ position, color = '#ffb56b', shadeColor = PALETTE.teal, lightColor = '#ffb56b', bulbHeight = 2.6, intensity = 6 }: PendantProps) {
  const [x, , z] = position
  const cord = ROOM.height - bulbHeight
  return (
    <group position={[x, 0, z]}>
      <mesh position-y={bulbHeight + cord / 2} material={lambert('cord', { color: '#111' })}>
        <cylinderGeometry args={[0.008, 0.008, cord, 4]} />
      </mesh>
      <mesh position-y={bulbHeight + 0.08} material={lambert(`shade:${shadeColor}`, { color: shadeColor })}>
        <coneGeometry args={[0.24, 0.2, 8, 1, true]} />
      </mesh>
      <mesh position-y={bulbHeight - 0.01} rotation-x={Math.PI / 2} material={neon(color, 2.4)}>
        <circleGeometry args={[0.2, 8]} />
      </mesh>
      <mesh position-y={bulbHeight / 2} material={coneMaterial} renderOrder={2}>
        <cylinderGeometry args={[0.2, 0.9, bulbHeight - 0.02, 10, 1, true]} />
      </mesh>
      <pointLight position-y={bulbHeight - 0.15} color={lightColor} intensity={intensity} distance={5.5} decay={2} />
      <Corona position={[0, bulbHeight - 0.06, 0]} color={color} size={0.75} />
    </group>
  )
}

function CeilingFan({ position, speed = 2.2 }: { position: [number, number, number]; speed?: number }) {
  const blades = useRef<Group>(null)
  useFrame((_, dt) => {
    if (blades.current) blades.current.rotation.y += speed * dt
  })
  const metal = lambert('fanMetal', { color: PALETTE.cream })
  const wood = lambert('fanBlade', { color: '#d8b27a' })
  return (
    <group position={position}>
      <mesh position-y={0.2} material={metal}>
        <cylinderGeometry args={[0.02, 0.02, 0.4, 4]} />
      </mesh>
      <mesh material={metal}>
        <cylinderGeometry args={[0.12, 0.1, 0.14, 8]} />
      </mesh>
      <group ref={blades}>
        {[0, 1, 2, 3].map((i) => (
          <group key={i} rotation-y={(i * Math.PI) / 2} position-y={-0.03}>
            <mesh position-x={0.5} rotation-x={0.12} material={wood}>
              <boxGeometry args={[0.8, 0.015, 0.14]} />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  )
}

function Poster({ kind, position, rotationY }: { kind: 'sunset' | 'synth' | 'cocktail'; position: [number, number, number]; rotationY: number }) {
  const mat = useMemo(() => lambert(`poster3:${kind}`, { map: poster(kind), emissiveMap: poster(kind), emissive: '#ffffff', emissiveIntensity: 0.35 }), [kind])
  return (
    <group position={position} rotation-y={rotationY}>
      <mesh position-z={0.005} material={lambert('posterFrame', { color: PALETTE.white })}>
        <boxGeometry args={[0.72, 1.04, 0.02]} />
      </mesh>
      <mesh position-z={0.02} material={mat}>
        <planeGeometry args={[0.64, 0.96]} />
      </mesh>
    </group>
  )
}

function WallNeon({ text, color, position, rotationY, width = 2.4 }: { text: string; color: string; position: [number, number, number]; rotationY: number; width?: number }) {
  const mat = useMemo(() => neon('#ffffff', 1.9, { map: neonText(text, text, color, { w: 192, h: 48 }), transparent: true }), [text, color])
  return (
    <mesh position={position} rotation-y={rotationY} material={mat}>
      <planeGeometry args={[width, width / 4]} />
    </mesh>
  )
}

/** Lamps, fans, posters and wall neons. */
export function Decor() {
  return (
    <group>
      {PENDANT_XS.map((x) => (
        <Pendant key={x} position={[x, 0, -3.95]} />
      ))}
      <CeilingFan position={[-6.7, ROOM.height - 0.55, 3.2]} />
      <CeilingFan position={[0.5, ROOM.height - 0.55, 2.4]} speed={1.8} />
      <CeilingFan position={[6.2, ROOM.height - 0.55, 2.6]} speed={2.6} />

      <Poster kind="sunset" position={[-3.4, 1.9, ROOM.maxZ - 0.02]} rotationY={Math.PI} />
      <Poster kind="synth" position={[3.7, 1.9, ROOM.maxZ - 0.02]} rotationY={Math.PI} />
      <Poster kind="cocktail" position={[ROOM.maxX - 0.02, 1.9, -2.9]} rotationY={-Math.PI / 2} />
      <Poster kind="synth" position={[ROOM.minX + 0.02, 1.9, -1.2]} rotationY={Math.PI / 2} />

      <WallNeon text="Cocktails" color={PALETTE.aqua} position={[BACK_DOOR.x, 3.05, ROOM.minZ + 0.03]} rotationY={0} />
      <WallNeon text="Port Neon" color="#ffd23f" position={[ROOM.maxX - 0.03, 2.9, -1.0]} rotationY={-Math.PI / 2} width={2.0} />
      <pointLight position={[BACK_DOOR.x, 2.7, -6.2]} color={PALETTE.aqua} intensity={4} distance={6} decay={2} />

      {/* beach-deco squiggles above the windows */}
      <NeonWave position={[-5.4, 3.2, ROOM.maxZ - 0.06]} length={3.2} color={PALETTE.hotPink} />
      <NeonWave position={[5.2, 3.2, ROOM.maxZ - 0.06]} length={3.2} color={PALETTE.aqua} />
      {/* palms flanking the entrance */}
      <PottedPalm position={[-2.3, 0, 6.45]} seed={4} />
      <PottedPalm position={[2.9, 0, 6.45]} seed={6} />
    </group>
  )
}
