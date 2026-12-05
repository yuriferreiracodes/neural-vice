import { useMemo } from 'react'
import { CuboidCollider, CylinderCollider, RigidBody } from '@react-three/rapier'
import { DoubleSide, LatheGeometry, MeshPhongMaterial, Vector2 } from 'three'
import { collisionGroups } from '../config'
import { glossy, lambert, neon } from './materials'
import { decoPanel, marble, tiled } from './textures'
import { PALETTE } from './palette'
import { COUNTER, STOOL_XS, STOOL_Z } from './layout'

const chrome = () => glossy('chrome', { color: PALETTE.chrome, shininess: 120, specular: '#ffffff', emissive: '#1a1d22' })

function Stool({ x, z }: { x: number; z: number }) {
  const vinyl = glossy('vinylTeal', { color: PALETTE.teal, shininess: 50, specular: '#5a7a7a' })
  const metal = chrome()
  return (
    <group position={[x, 0, z]}>
      <mesh position-y={0.015} material={metal}>
        <cylinderGeometry args={[0.2, 0.22, 0.03, 10]} />
      </mesh>
      <mesh position-y={0.36} material={metal}>
        <cylinderGeometry args={[0.035, 0.035, 0.68, 6]} />
      </mesh>
      <mesh position-y={0.3} rotation-x={Math.PI / 2} material={metal}>
        <torusGeometry args={[0.17, 0.012, 4, 10]} />
      </mesh>
      <mesh position-y={0.73} material={metal}>
        <cylinderGeometry args={[0.2, 0.2, 0.03, 10]} />
      </mesh>
      <mesh position-y={0.785} material={vinyl}>
        <cylinderGeometry args={[0.21, 0.2, 0.09, 10]} />
      </mesh>
      <RigidBody type="fixed" colliders={false}>
        <CylinderCollider args={[0.42, 0.2]} position-y={0.42} collisionGroups={collisionGroups.smallProp} />
      </RigidBody>
    </group>
  )
}

function BeerTaps({ x, z }: { x: number; z: number }) {
  const metal = chrome()
  const handles = ['#e63946', '#f4a261', '#2a9d8f', '#ffd23f']
  return (
    <group position={[x, COUNTER.height + 0.06, z]}>
      <mesh position-y={0.2} material={metal}>
        <boxGeometry args={[0.7, 0.4, 0.08]} />
      </mesh>
      {handles.map((c, i) => (
        <group key={c} position={[-0.26 + i * 0.17, 0, 0]}>
          <mesh position={[0, 0.3, 0.08]} rotation-x={Math.PI / 2} material={metal}>
            <cylinderGeometry args={[0.015, 0.015, 0.12, 5]} />
          </mesh>
          <mesh position={[0, 0.44, 0.12]} material={lambert(`tap:${c}`, { color: c })}>
            <boxGeometry args={[0.035, 0.16, 0.035]} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 0.005, 0.12]} material={lambert('drip', { color: '#222' })}>
        <boxGeometry args={[0.75, 0.02, 0.16]} />
      </mesh>
    </group>
  )
}

let glassMaterial: MeshPhongMaterial | null = null
/** Clear glass: see-through with a hot specular glint from the bar lights. */
function glassMat() {
  glassMaterial ??= new MeshPhongMaterial({
    color: '#cfeeff',
    emissive: '#0c2030',
    specular: '#ffffff',
    shininess: 140,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
    side: DoubleSide,
  })
  return glassMaterial
}

const lathe = (pts: number[][], segments = 18) => new LatheGeometry(pts.map(([x, y]) => new Vector2(x, y)), segments)

/** Highball tumbler with a heavy base and a lip. */
const TUMBLER = lathe([
  [0, 0],
  [0.034, 0],
  [0.036, 0.004],
  [0.036, 0.018],
  [0.04, 0.14],
  [0.0415, 0.142],
  [0.038, 0.142],
  [0.034, 0.02],
  [0, 0.02],
])
/** Liquid inside the tumbler (top at 0.11). */
const TUMBLER_FILL = lathe(
  [
    [0, 0.02],
    [0.033, 0.02],
    [0.0365, 0.11],
    [0, 0.11],
  ],
  16,
)
/** Martini glass: foot, stem, cone bowl. */
const MARTINI = lathe([
  [0, 0],
  [0.035, 0],
  [0.035, 0.004],
  [0.008, 0.008],
  [0.005, 0.016],
  [0.005, 0.1],
  [0.012, 0.106],
  [0.07, 0.165],
  [0.072, 0.168],
  [0.068, 0.168],
  [0.006, 0.108],
  [0, 0.108],
])
const MARTINI_FILL = lathe(
  [
    [0, 0.109],
    [0.006, 0.109],
    [0.06, 0.154],
    [0, 0.154],
  ],
  16,
)

function Glass({ position, fill }: { position: [number, number, number]; fill?: string }) {
  return (
    <group position={position}>
      {fill && (
        <>
          <mesh geometry={TUMBLER_FILL} material={lambert(`fill:${fill}`, { color: fill, emissive: fill, emissiveIntensity: 0.25 })} />
          <mesh position-y={0.11} material={lambert('foam', { color: '#fff6e0' })}>
            <cylinderGeometry args={[0.037, 0.0365, 0.022, 16]} />
          </mesh>
        </>
      )}
      <mesh geometry={TUMBLER} material={glassMat()} renderOrder={2} />
    </group>
  )
}

function Cocktail({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh geometry={MARTINI_FILL} material={lambert('blueDrink', { color: '#1e90ff', emissive: '#0050ff', emissiveIntensity: 0.4 })} />
      <mesh geometry={MARTINI} material={glassMat()} renderOrder={2} />
      <mesh position={[0.012, 0.155, 0.01]} material={lambert('olive', { color: '#7aa83a' })}>
        <sphereGeometry args={[0.011, 10, 8]} />
      </mesh>
      <group position={[0.035, 0.2, 0]} rotation-z={-0.5}>
        <mesh material={lambert('umbrella', { color: '#ff4fa0' })}>
          <coneGeometry args={[0.05, 0.025, 12, 1, true]} />
        </mesh>
        <mesh position-y={-0.04} material={lambert('umbrellaStick', { color: '#f5ead6' })}>
          <cylinderGeometry args={[0.0025, 0.0025, 0.09, 4]} />
        </mesh>
      </group>
    </group>
  )
}

function CashRegister({ position }: { position: [number, number, number] }) {
  const body = lambert('register', { color: '#3a3f47' })
  return (
    <group position={position}>
      <mesh position-y={0.09} material={body}>
        <boxGeometry args={[0.42, 0.18, 0.36]} />
      </mesh>
      <mesh position={[0, 0.22, -0.06]} rotation-x={-0.5} material={body}>
        <boxGeometry args={[0.38, 0.14, 0.2]} />
      </mesh>
      <mesh position={[0, 0.3, -0.15]} material={neon('#39ff88', 1.4)}>
        <boxGeometry args={[0.2, 0.05, 0.02]} />
      </mesh>
    </group>
  )
}

/** The long bar counter with its return, foot rail, under-glow, stools and clutter. */
export function BarCounter() {
  const len = COUNTER.maxX - COUNTER.minX
  const depth = COUNTER.backZ - COUNTER.frontZ
  const cx = (COUNTER.minX + COUNTER.maxX) / 2
  const cz = (COUNTER.frontZ + COUNTER.backZ) / 2
  const retLen = -7 - COUNTER.frontZ // negative: extends north
  const retCz = (COUNTER.frontZ + -7) / 2
  const retCx = (COUNTER.returnMinX + COUNTER.returnMaxX) / 2
  const retW = COUNTER.returnMaxX - COUNTER.returnMinX

  const mats = useMemo(
    () => ({
      front: glossy('counterFront', { map: tiled(decoPanel('#f27ab2'), len * 1.6, 1.1), shininess: 80, specular: '#6a4a5a' }),
      ret: glossy('counterReturn', { map: tiled(decoPanel('#f27ab2'), Math.abs(retLen) * 1.6, 1.1), shininess: 80, specular: '#6a4a5a' }),
      top: glossy('counterTop', { map: tiled(marble(), len / 1.5, 1), shininess: 110, specular: '#8a7a80' }),
      topRet: glossy('counterTopRet', { map: tiled(marble(), Math.abs(retLen) / 1.5, 1), shininess: 110, specular: '#8a7a80' }),
      kick: glossy('kick', { color: PALETTE.deepTeal, shininess: 60 }),
    }),
    [len, retLen],
  )
  const brass = chrome()
  const glow = neon(PALETTE.aqua, 2.6)

  return (
    <group>
      {/* main run */}
      <mesh position={[cx, (COUNTER.height - 0.06) / 2, cz]} material={mats.front}>
        <boxGeometry args={[len, COUNTER.height - 0.06, Math.abs(depth)]} />
      </mesh>
      <mesh position={[cx + 0.05, COUNTER.height - 0.03, cz + 0.05]} material={mats.top}>
        <boxGeometry args={[len + 0.1, 0.06, Math.abs(depth) + 0.2]} />
      </mesh>
      <mesh position={[cx, 0.06, COUNTER.frontZ + 0.03]} material={mats.kick}>
        <boxGeometry args={[len, 0.12, 0.06]} />
      </mesh>
      {/* chrome streamline strips */}
      {[0.42, 0.52, 0.62].map((y) => (
        <mesh key={y} position={[cx, y, COUNTER.frontZ + 0.012]} material={chrome()}>
          <boxGeometry args={[len, 0.025, 0.025]} />
        </mesh>
      ))}
      <mesh position={[cx, COUNTER.height - 0.1, COUNTER.frontZ + 0.12]} material={glow}>
        <boxGeometry args={[len, 0.025, 0.025]} />
      </mesh>
      <mesh position={[cx, 0.22, COUNTER.frontZ + 0.2]} rotation-z={Math.PI / 2} material={brass}>
        <cylinderGeometry args={[0.025, 0.025, len, 6]} />
      </mesh>
      {Array.from({ length: Math.floor(len / 1.5) }, (_, i) => (
        <mesh key={i} position={[COUNTER.minX + 0.75 + i * 1.5, 0.15, COUNTER.frontZ + 0.1]} material={brass}>
          <boxGeometry args={[0.03, 0.15, 0.2]} />
        </mesh>
      ))}

      {/* return segment */}
      <mesh position={[retCx, (COUNTER.height - 0.06) / 2, retCz]} material={mats.ret}>
        <boxGeometry args={[retW, COUNTER.height - 0.06, Math.abs(retLen)]} />
      </mesh>
      <mesh position={[retCx + 0.05, COUNTER.height - 0.03, retCz + 0.05]} material={mats.topRet}>
        <boxGeometry args={[retW + 0.2, 0.06, Math.abs(retLen) + 0.1]} />
      </mesh>
      <mesh position={[COUNTER.returnMaxX + 0.12, COUNTER.height - 0.1, retCz]} material={glow}>
        <boxGeometry args={[0.025, 0.025, Math.abs(retLen)]} />
      </mesh>

      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[len / 2 + 0.05, COUNTER.height / 2, Math.abs(depth) / 2 + 0.1]} position={[cx, COUNTER.height / 2, cz + 0.05]} />
        <CuboidCollider args={[retW / 2 + 0.1, COUNTER.height / 2, Math.abs(retLen) / 2]} position={[retCx + 0.05, COUNTER.height / 2, retCz]} />
      </RigidBody>

      {STOOL_XS.map((x) => (
        <Stool key={x} x={x} z={STOOL_Z} />
      ))}

      {/* clutter on the bar top */}
      <BeerTaps x={-0.7} z={-4.05} />
      <CashRegister position={[1.75, COUNTER.height, -4.0]} />
      <Cocktail position={[-2.75, COUNTER.height, -3.78]} />
      <Glass position={[-6.4, COUNTER.height, -3.75]} fill="#d98a1c" />
      <Glass position={[-5.15, COUNTER.height, -3.8]} />
      <Glass position={[-1.25, COUNTER.height, -3.75]} fill="#d98a1c" />
      <Glass position={[0.1, COUNTER.height, -3.85]} fill="#5a1d0e" />
      {[-7.9, -4.2, -0.3].map((x) => (
        <mesh key={x} position={[x, COUNTER.height + 0.015, -3.8]} material={lambert('ashtray', { color: '#2b2f36' })}>
          <cylinderGeometry args={[0.06, 0.05, 0.03, 8]} />
        </mesh>
      ))}
      {/* row of clean glasses on the bartender side */}
      {Array.from({ length: 8 }, (_, i) => (
        <Glass key={i} position={[-8.6 + i * 0.12, COUNTER.height, -4.15]} />
      ))}
    </group>
  )
}
