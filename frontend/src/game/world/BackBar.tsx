import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { CuboidCollider, RigidBody } from '@react-three/rapier'
import {
  BufferAttribute,
  Color,
  CylinderGeometry,
  Group,
  InstancedMesh,
  LatheGeometry,
  Matrix4,
  MeshLambertMaterial,
  MeshPhongMaterial,
  Quaternion,
  Vector2,
  Vector3,
  type PointLight,
} from 'three'
import { bottleLabel, decoPanel, marble, neonText, sunsetGlow, tiled } from './textures'
import { PALETTE } from './palette'
import { glossy, lambert, neon } from './materials'
import { MODELS, Prop } from './Prop'
import { BACKBAR, COUNTER, ROOM } from './layout'

const BOTTLE_COLORS = ['#c77d1a', '#2f7d3a', '#cfe8f0', '#3b1a12', '#2052c8', '#a3122a', '#e0b030', '#7a2a6a']

function mulberry(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

type BottleShape = { profile: number[][]; segments: number; cap: number; label: [number, number]; width: number; square?: boolean }

/** Four silhouettes (profile = [radius, height]); `cap` is where the foil/cork starts, `label` the band. */
const BOTTLE_SHAPES: BottleShape[] = [
  // wine
  { profile: [[0, 0], [0.034, 0], [0.037, 0.008], [0.037, 0.18], [0.033, 0.205], [0.022, 0.226], [0.014, 0.246], [0.0135, 0.298], [0.016, 0.3], [0.016, 0.315], [0, 0.315]], segments: 16, cap: 0.262, label: [0.06, 0.135], width: 0.085 },
  // whiskey (square)
  { profile: [[0, 0], [0.05, 0], [0.053, 0.008], [0.053, 0.16], [0.046, 0.18], [0.02, 0.195], [0.017, 0.22], [0.021, 0.222], [0.021, 0.248], [0, 0.248]], segments: 4, cap: 0.22, label: [0.05, 0.13], width: 0.1, square: true },
  // liqueur, long neck
  { profile: [[0, 0], [0.032, 0], [0.035, 0.012], [0.035, 0.13], [0.03, 0.16], [0.012, 0.2], [0.0095, 0.288], [0.013, 0.29], [0.013, 0.31], [0, 0.31]], segments: 14, cap: 0.288, label: [0.04, 0.11], width: 0.08 },
  // gin, round shoulder
  { profile: [[0, 0], [0.04, 0], [0.043, 0.012], [0.044, 0.15], [0.04, 0.175], [0.028, 0.19], [0.016, 0.2], [0.015, 0.236], [0.019, 0.238], [0.019, 0.262], [0, 0.262]], segments: 16, cap: 0.236, label: [0.045, 0.12], width: 0.095 },
]
const LABEL_COLORS = ['#f5ead6', '#fff8f0', '#e6c878', '#24222a', '#c8202a', '#f0d8a0', '#1d3a6a']

function bottleGeometry(shape: BottleShape) {
  const g = new LatheGeometry(shape.profile.map(([x, y]) => new Vector2(x, y)), shape.segments)
  const p = g.attributes.position
  const colors = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) {
    // glass is tinted by the instance colour; the cap reads as a darker foil
    const v = p.getY(i) >= shape.cap ? 0.28 : 1
    colors.set([v, v, v], i * 3)
  }
  g.setAttribute('color', new BufferAttribute(colors, 3))
  return g
}

function labelGeometry(shape: BottleShape) {
  const r = shape.profile[3][0] * 1.035
  const [y0, y1] = shape.label
  const g = new CylinderGeometry(r, r, y1 - y0, shape.segments, 1, true)
  g.translate(0, (y0 + y1) / 2, 0)
  return g
}

/** Hundreds of bottles in four silhouettes, with labels and caps: two draw calls per shape. */
function Bottles({ minX, maxX, z, heights }: { minX: number; maxX: number; z: number; heights: number[] }) {
  const group = useMemo(() => {
    const glass = new MeshPhongMaterial({ color: '#ffffff', vertexColors: true, emissive: '#1a0d04', shininess: 110, specular: '#ffffff' })
    const labelMat = new MeshLambertMaterial({ map: bottleLabel(), emissive: '#140c06' })
    const rnd = mulberry(42)
    const placements: { shape: number; x: number; y: number; z: number; s: number; sy: number; rot: number; c: string; l: string }[] = []
    for (const y of heights) {
      let x = minX + 0.08
      let shape = Math.floor(rnd() * BOTTLE_SHAPES.length)
      let color = BOTTLE_COLORS[Math.floor(rnd() * BOTTLE_COLORS.length)]
      let label = LABEL_COLORS[Math.floor(rnd() * LABEL_COLORS.length)]
      while (x < maxX - 0.08) {
        // bars group bottles in short runs of the same brand
        if (rnd() < 0.3) {
          shape = Math.floor(rnd() * BOTTLE_SHAPES.length)
          color = BOTTLE_COLORS[Math.floor(rnd() * BOTTLE_COLORS.length)]
          label = LABEL_COLORS[Math.floor(rnd() * LABEL_COLORS.length)]
        }
        const def = BOTTLE_SHAPES[shape]
        const s = 0.92 + rnd() * 0.18
        if (rnd() > 0.1) {
          placements.push({
            shape,
            x,
            y,
            z: z + (rnd() - 0.5) * 0.08,
            s,
            sy: 0.85 + rnd() * 0.35,
            rot: (def.square ? Math.PI / 4 : 0) + (rnd() - 0.5) * 0.5,
            c: color,
            l: label,
          })
        }
        x += def.width * s + 0.012 + rnd() * 0.03
      }
    }
    const root = new Group()
    const m = new Matrix4()
    const q = new Quaternion()
    const color = new Color()
    const up = new Vector3(0, 1, 0)
    BOTTLE_SHAPES.forEach((shape, si) => {
      const list = placements.filter((p) => p.shape === si)
      if (!list.length) return
      const bottles = new InstancedMesh(bottleGeometry(shape), glass, list.length)
      const labels = new InstancedMesh(labelGeometry(shape), labelMat, list.length)
      list.forEach((p, i) => {
        m.compose(new Vector3(p.x, p.y, p.z), q.setFromAxisAngle(up, p.rot), new Vector3(p.s, p.sy, p.s))
        bottles.setMatrixAt(i, m)
        labels.setMatrixAt(i, m)
        bottles.setColorAt(i, color.set(p.c))
        labels.setColorAt(i, color.set(p.l))
      })
      for (const inst of [bottles, labels]) {
        inst.instanceMatrix.needsUpdate = true
        if (inst.instanceColor) inst.instanceColor.needsUpdate = true
        inst.computeBoundingSphere()
        root.add(inst)
      }
    })
    return root
  }, [minX, maxX, z, heights])
  return <primitive object={group} />
}

function NeonSign() {
  const light = useRef<PointLight>(null)
  const tex = useMemo(() => neonText('neural-vice', 'Neural Vice', PALETTE.hotPink, { w: 256, h: 64 }), [])
  const frame = neon(PALETTE.aqua, 2.4)
  const mat = useMemo(() => neon('#ffffff', 2.0, { map: tex, transparent: true }), [tex])
  useFrame((state) => {
    // Occasional neon stutter.
    const t = state.clock.elapsedTime
    const flicker = Math.sin(t * 37) > 0.97 || (t % 7.3 > 7.1 && Math.sin(t * 90) > 0) ? 0.35 : 1
    mat.color.setScalar(2.0 * flicker)
    if (light.current) light.current.intensity = 7 * flicker
  })
  const x = -3.2
  return (
    <group position={[x, 3.42, ROOM.minZ + 0.06]}>
      {/* board sits well behind the text plane to avoid z-fighting */}
      <mesh position-z={-0.05} material={lambert('signBoard', { color: '#2a1440' })}>
        <boxGeometry args={[3.5, 0.95, 0.04]} />
      </mesh>
      {/* neon tube frame */}
      {[
        [0, 0.5, 3.6, 0.035],
        [0, -0.5, 3.6, 0.035],
        [-1.8, 0, 0.035, 1.0],
        [1.8, 0, 0.035, 1.0],
      ].map(([x, y, w, h]) => (
        <mesh key={`${x}:${y}`} position={[x, y, 0.01]} material={frame}>
          <boxGeometry args={[w, h, 0.03]} />
        </mesh>
      ))}
      <mesh material={mat}>
        <planeGeometry args={[3.4, 0.85]} />
      </mesh>
      <pointLight ref={light} position={[0, -0.2, 0.6]} color={PALETTE.hotPink} intensity={7} distance={7} decay={2} />
    </group>
  )
}

/** Back cabinet, back-lit bottle shelves, neon sign and stock. */
export function BackBar() {
  const minX = ROOM.minX + 0.2
  const maxX = COUNTER.returnMinX - 0.2
  const len = maxX - minX
  const cx = (minX + maxX) / 2
  const cabinetDepth = BACKBAR.frontZ - ROOM.minZ
  const mats = useMemo(
    () => ({
      cabinet: glossy('backCabinet', { map: tiled(decoPanel(PALETTE.teal), len * 1.6, 1), shininess: 70 }),
      top: glossy('backTop', { map: tiled(marble(), len / 1.5, 1), shininess: 110 }),
      glow: neon('#ffffff', 1.3, { map: tiled(sunsetGlow(), len / 1.4, 1) }),
      shelf: glossy('shelfGlass', { color: PALETTE.mint, emissive: '#2a4a48', shininess: 120, specular: '#ffffff' }),
      chrome: glossy('chrome', { color: PALETTE.chrome, shininess: 120, specular: '#ffffff', emissive: '#1a1d22' }),
    }),
    [len],
  )
  const shelfZ = ROOM.minZ + BACKBAR.shelfDepth / 2 + 0.02
  const heights = useMemo(() => [BACKBAR.cabinetHeight + 0.02, ...BACKBAR.shelfHeights.map((h) => h + 0.02)], [])

  return (
    <group>
      <mesh position={[cx, BACKBAR.cabinetHeight / 2, ROOM.minZ + cabinetDepth / 2]} material={mats.cabinet}>
        <boxGeometry args={[len, BACKBAR.cabinetHeight, cabinetDepth]} />
      </mesh>
      <mesh position={[cx, BACKBAR.cabinetHeight + 0.02, ROOM.minZ + cabinetDepth / 2 + 0.03]} material={mats.top}>
        <boxGeometry args={[len + 0.05, 0.04, cabinetDepth + 0.06]} />
      </mesh>
      {/* glowing panel behind the bottles */}
      <mesh position={[cx, 2.05, ROOM.minZ + 0.015]} material={mats.glow}>
        <planeGeometry args={[len, 1.95]} />
      </mesh>
      {BACKBAR.shelfHeights.map((h) => (
        <mesh key={h} position={[cx, h, shelfZ]} material={mats.shelf}>
          <boxGeometry args={[len, 0.035, BACKBAR.shelfDepth]} />
        </mesh>
      ))}
      {/* warm LED strip under each shelf lip */}
      {BACKBAR.shelfHeights.map((h) => (
        <mesh key={`led${h}`} position={[cx, h - 0.024, shelfZ + BACKBAR.shelfDepth / 2 - 0.012]} material={neon('#ffd2a8', 1.5)}>
          <boxGeometry args={[len - 0.1, 0.01, 0.01]} />
        </mesh>
      ))}
      {/* shelf uprights */}
      {[minX, cx - len / 4, cx, cx + len / 4, maxX].map((x) => (
        <mesh key={x} position={[x, 2.05, shelfZ]} material={mats.chrome}>
          <boxGeometry args={[0.06, 2.0, BACKBAR.shelfDepth]} />
        </mesh>
      ))}
      <Bottles minX={minX} maxX={maxX} z={shelfZ} heights={heights.slice(1)} />
      <Bottles minX={minX + 0.3} maxX={maxX - 1.8} z={ROOM.minZ + cabinetDepth - 0.22} heights={heights.slice(0, 1)} />

      <NeonSign />
      <pointLight position={[-6.2, 2.0, -5.7]} color="#ff9a8a" intensity={5} distance={6.5} decay={2} />
      <pointLight position={[-0.6, 2.0, -5.7]} color="#ff9a8a" intensity={5} distance={6.5} decay={2} />

      {/* stock behind the bar */}
      <Prop url={MODELS.crate} position={[1.85, 0, -5.35]} scale={0.38} rotationY={0.2} />
      <Prop url={MODELS.crate} position={[1.85, 0.3, -5.35]} scale={0.3} rotationY={-0.3} collider="none" />
      <Prop url={MODELS.jarA} position={[-8.3, BACKBAR.cabinetHeight + 0.04, -6.55]} scale={0.45} collider="none" />
      <Prop url={MODELS.jarB} position={[1.2, BACKBAR.cabinetHeight + 0.04, -6.6]} scale={0.45} collider="none" />

      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[len / 2, BACKBAR.cabinetHeight / 2, cabinetDepth / 2]} position={[cx, BACKBAR.cabinetHeight / 2, ROOM.minZ + cabinetDepth / 2]} />
      </RigidBody>
    </group>
  )
}
